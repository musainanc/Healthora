import { useEffect, useId, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { chatApi } from "../services/chatApi.js";
import { normalizeLanguage } from "../services/i18n.js";
import { preparePdf } from "../services/pdfUpload.js";
import "./assistantChat.css";

const maxMessageLength = 4000;
const uncertainSendErrors = new Set(["NETWORK_ERROR", "INVALID_API_RESPONSE"]);
const recordedReplyErrors = new Set(["AI_UPSTREAM_FAILED", "AI_TIMEOUT"]);
const recoveryDelaysMs = [0, 1000, 2000];
const recoveryTimeoutMs = 5000;
const replyErrors = { CHAT_UNAVAILABLE: "chat.unavailable", AI_RATE_LIMITED: "chat.rateLimited" };
const pdfErrors = {
  PDF_ONE_FILE: "chat.pdfOneFile",
  PDF_NOT_PDF: "chat.pdfNotPdf",
  UNSUPPORTED_MEDIA_TYPE: "chat.pdfNotPdf",
  PDF_TOO_LARGE: "chat.pdfTooLarge",
  PAYLOAD_TOO_LARGE: "chat.pdfTooLarge",
  CONTENT_TOO_LARGE: "chat.pdfTooLarge",
  PDF_ENCRYPTED: "chat.pdfEncrypted",
  PDF_PAGE_LIMIT: "chat.pdfPageLimit",
  PDF_NO_SUPPORTED_TESTS: "chat.pdfNoTests",
  PDF_UNREADABLE: "chat.pdfUnreadable",
  VALIDATION_ERROR: "chat.pdfUnreadable",
  AI_RATE_LIMITED: "chat.rateLimited",
  TOO_MANY_REQUESTS: "chat.rateLimited",
  AI_UPSTREAM_FAILED: "chat.pdfUpstream",
  AI_UPSTREAM_ERROR: "chat.pdfUpstream",
  AI_TIMEOUT: "chat.pdfTimeout",
  PDF_INSIGHTS_UNAVAILABLE: "chat.pdfDisabled",
  CREATE_FAILED: "chat.createError",
};
const uncertainUploadErrors = new Set(["NETWORK_ERROR", "INVALID_API_RESPONSE"]);
// Fetch reports no upload progress, so the switch to "analysing" is estimated at 1 MiB/s.
const uploadBytesPerMs = 1024 * 1024 / 1000;

function mergeMessages(previous, updates) {
  const messages = new Map(previous.map((message) => [message.id, message]));
  updates.forEach((message) => messages.set(message.id, message));
  return [...messages.values()].sort((left, right) => left.sequenceNumber - right.sequenceNumber);
}

function MessageSources({ references }) {
  const { t } = useTranslation();
  const sources = references?.filter(({ url }) => URL.canParse(url) && new URL(url).protocol === "https:");
  if (!sources?.length) return null;
  return (
    <ul className="assistant-sources" aria-label={t("chat.sources")}>
      {sources.map(({ title, url }) => (
        <li key={url}><a href={url} target="_blank" rel="noreferrer">{title}</a></li>
      ))}
    </ul>
  );
}

function PlanChangeAction({ changeRequest, onOpen }) {
  const { t } = useTranslation();
  if (!changeRequest || !onOpen) return null;
  return (
    <div className="assistant-plan-change">
      <p className="dashboard-muted">{t("chat.planChangeHint")}</p>
      <button type="button" onClick={() => onOpen(changeRequest)}>{t("chat.planChangeOpen")}</button>
    </div>
  );
}

function ReplyStatus({ status, retry, sending, code }) {
  const { t } = useTranslation();
  if (status === "pending") return <p role="status">{t("chat.pending")}</p>;
  if (status !== "failed") return null;
  return (
    <>
      <p role="alert">{t(replyErrors[code] ?? "chat.failed")}</p>
      {retry && <button type="button" disabled={sending} onClick={retry}>{t("chat.retryMessage")}</button>}
    </>
  );
}

function waitForRecheck(delay, signal) {
  return new Promise((resolve) => {
    const timer = setTimeout(finish, delay);
    function finish() {
      clearTimeout(timer);
      signal.removeEventListener("abort", finish);
      resolve();
    }
    signal.addEventListener("abort", finish, { once: true });
  });
}

async function readRecoveredTurn(id, requestId, cursor, signal) {
  try {
    const history = await chatApi.history(id, signal, cursor);
    return history.filter((message) => message.requestId === requestId);
  } catch (error) {
    return error.retryable ? [] : null;
  }
}

async function recoverTurn(id, requestId, messages, signal, recheck) {
  const priorReply = messages.find((message) => message.role === "assistant" && message.requestId === requestId);
  const cursor = priorReply ? priorReply.sequenceNumber - 1 : messages.at(-1)?.sequenceNumber ?? 0;
  const controller = new AbortController();
  const cancel = () => controller.abort();
  const deadline = setTimeout(cancel, recoveryTimeoutMs);
  signal.addEventListener("abort", cancel, { once: true });
  try {
    for (const delay of recheck ? recoveryDelaysMs : [0]) {
      if (delay && !controller.signal.aborted) await waitForRecheck(delay, controller.signal);
      if (controller.signal.aborted) break;
      const turn = await readRecoveredTurn(id, requestId, cursor, controller.signal);
      if (controller.signal.aborted || turn === null) break;
      const reply = turn.find(({ role }) => role === "assistant");
      // An unchanged failed row can belong to the attempt that preceded this retry.
      const staleFailure = recheck && reply?.status === "failed" && priorReply?.status === "failed" &&
        reply.updatedAt === priorReply.updatedAt;
      if (reply && !staleFailure) return turn;
    }
    return [];
  } finally {
    clearTimeout(deadline);
    signal.removeEventListener("abort", cancel);
  }
}

function ChatThread({ id, visible, onActivity, onPlanChangeRequest, incoming, uploadNotes, refresh }) {
  const { t, i18n } = useTranslation();
  const composerId = useId();
  const [messages, setMessages] = useState(null);
  const [historyError, setHistoryError] = useState(false);
  const [historyAttempt, setHistoryAttempt] = useState(0);
  const [draft, setDraft] = useState("");
  const [attempts, setAttempts] = useState([]);
  // Plan hand-offs are returned with a fresh reply only, keyed by the assistant message ID.
  const [planChanges, setPlanChanges] = useState({});
  const activeSend = useRef(null);
  const pendingSequence = messages?.find((message) => message.status === "pending")?.sequenceNumber;
  const sending = attempts.some(({ status }) => status === "pending");

  useEffect(() => {
    const controller = new AbortController();
    chatApi.history(id, controller.signal).then((history) => {
      if (!controller.signal.aborted) setMessages(history);
    }).catch(() => {
      if (!controller.signal.aborted) setHistoryError(true);
    });
    return () => controller.abort();
  }, [id, historyAttempt, refresh]);

  useEffect(() => () => activeSend.current?.abort(), []);

  useEffect(() => {
    if (!visible || pendingSequence === undefined || sending || historyError) return;
    const controller = new AbortController();
    let timer;
    async function poll() {
      try {
        const latest = await chatApi.history(id, controller.signal, pendingSequence - 1);
        if (controller.signal.aborted) return;
        setMessages((previous) => mergeMessages(previous, latest));
      } catch (error) {
        if (controller.signal.aborted) return;
        if (!error.retryable) {
          setHistoryError(true);
          return;
        }
      }
      timer = setTimeout(poll, 2000);
    }
    timer = setTimeout(poll, 2000);
    return () => {
      controller.abort();
      clearTimeout(timer);
    };
  }, [id, pendingSequence, sending, visible, historyError]);

  async function send(body) {
    if (activeSend.current) return;
    const controller = new AbortController();
    activeSend.current = controller;
    const isSameTurn = (attempt) => attempt.body.requestId === body.requestId;
    setAttempts((previous) => [...previous.filter((attempt) => !isSameTurn(attempt)), { body, status: "pending" }]);
    try {
      const { userMessage, assistantMessage, planRevision } = await chatApi.send(id, body, controller.signal);
      if (controller.signal.aborted) return;
      setMessages((previous) => mergeMessages(previous, [userMessage, assistantMessage]));
      const changeRequest = planRevision?.changeRequest;
      if (typeof changeRequest === "string" && changeRequest.trim()) {
        setPlanChanges((previous) => ({ ...previous, [assistantMessage.id]: changeRequest.trim() }));
      }
      setAttempts((previous) => previous.filter((attempt) => !isSameTurn(attempt)));
      onActivity(id);
    } catch (error) {
      if (controller.signal.aborted) return;
      const outcomeUnknown = uncertainSendErrors.has(error.code);
      if (outcomeUnknown || recordedReplyErrors.has(error.code)) {
        const recovered = await recoverTurn(id, body.requestId, messages, controller.signal, outcomeUnknown);
        if (controller.signal.aborted) return;
        if (recovered.length) {
          setMessages((previous) => mergeMessages(previous, recovered));
          setAttempts((previous) => previous.filter((attempt) => !isSameTurn(attempt)));
          onActivity(id);
          return;
        }
      }
      setAttempts((previous) => previous.map((attempt) => isSameTurn(attempt)
        ? { body, status: "failed", retryable: outcomeUnknown || error.retryable, code: error.code }
        : attempt));
    } finally {
      activeSend.current = null;
    }
  }

  const locale = normalizeLanguage(i18n.resolvedLanguage) ?? "tr";
  const content = draft.trim();

  function submit(event) {
    event.preventDefault();
    if (!content || content.length > maxMessageLength || sending) return;
    setDraft("");
    void send({ content, requestId: globalThis.crypto.randomUUID(), locale });
  }

  if (historyError) {
    return (
      <div className="status-alert error">
        <p role="alert">{t("chat.historyError")}</p>
        <button type="button" onClick={() => {
          setMessages(null);
          setHistoryError(false);
          setHistoryAttempt((attempt) => attempt + 1);
        }}>
          {t("chat.retryLoad")}
        </button>
      </div>
    );
  }
  if (!messages) return <p role="status">{t("chat.loadMessages")}</p>;
  // PDF explanations come from the parent. A history read that started before the save would
  // miss them, so they are merged into what is shown.
  const shown = incoming?.length ? mergeMessages(messages, incoming) : messages;

  const turnsByRequest = new Map(shown.filter(({ role, requestId }) => role === "user" && requestId)
    .map((message) => [message.requestId, message]));
  const attemptsByRequest = new Map(attempts.map((attempt) => [attempt.body.requestId, attempt]));
  const repliesByRequest = new Set(shown.filter(({ role }) => role === "assistant").map(({ requestId }) => requestId));
  const unsavedAttempts = attempts.filter(({ body }) => !repliesByRequest.has(body.requestId));

  return (
    <>
      {!shown.length && !unsavedAttempts.length && <p className="dashboard-muted">{t("chat.noMessages")}</p>}
      <ol className="assistant-messages" aria-live="polite">
        {shown.map((message) => {
          const original = turnsByRequest.get(message.requestId);
          const pendingRetry = message.role === "assistant" && attemptsByRequest.get(message.requestId)?.status === "pending";
          const status = pendingRetry ? "pending" : message.status;
          const retry = original && (() => send({ content: original.content, requestId: original.requestId, locale }));
          const note = uploadNotes?.has(message.id) && (
            <li key={message.id + ":upload"} className="assistant-upload-note">{t("chat.pdfUploaded")}</li>
          );
          return [note, (
            <li key={message.id} className={"assistant-message " + message.role}>
              <strong>{t(message.role === "user" ? "chat.you" : "chat.title")}</strong>
              {status === "completed" && <p>{message.content}</p>}
              <ReplyStatus status={status} retry={retry} sending={sending} />
              <MessageSources references={message.sourceReferences} />
              {status === "completed" && (
                <PlanChangeAction changeRequest={planChanges[message.id]} onOpen={onPlanChangeRequest} />
              )}
            </li>
          )];
        })}
        {unsavedAttempts.flatMap(({ body, status, retryable, code }) => {
          const userMessage = !turnsByRequest.has(body.requestId) && (
            <li key={body.requestId + ":user"} className="assistant-message user">
              <strong>{t("chat.you")}</strong><p>{body.content}</p>
            </li>
          );
          const reply = (
            <li key={body.requestId + ":assistant"} className="assistant-message assistant">
              <strong>{t("chat.title")}</strong>
              <ReplyStatus status={status} retry={retryable && (() => send(body))} sending={sending} code={code} />
            </li>
          );
          return [userMessage, reply];
        })}
      </ol>
      <form className="assistant-composer" onSubmit={submit}>
        <label htmlFor={composerId}>{t("chat.message")}</label>
        <textarea id={composerId} rows={3} value={draft} maxLength={maxMessageLength}
          onChange={(event) => setDraft(event.target.value)} />
        <button className="auth-submit" type="submit" disabled={sending || !content}>{t("chat.send")}</button>
      </form>
    </>
  );
}

function PdfUploadStatus({ upload }) {
  const { t } = useTranslation();
  if (!upload) return null;
  if (upload.status === "error") return <p role="alert" className="status-alert error">{t(upload.message)}</p>;
  const labels = { uploading: "chat.pdfUploading", analysing: "chat.pdfAnalysing", done: "chat.pdfDone" };
  return <p role="status">{t(labels[upload.status])}</p>;
}

function PdfUpload({ upload, disabled, onFile }) {
  const { t } = useTranslation();
  const inputId = useId();
  const hintId = useId();
  const [dragging, setDragging] = useState(false);
  const busy = upload?.status === "uploading" || upload?.status === "analysing";

  function choose(files) {
    if (!files?.length) return;
    onFile(files.length === 1 ? files[0] : null);
  }

  return (
    <div className={"assistant-pdf" + (dragging ? " dragging" : "")} aria-busy={busy}
      onDragOver={(event) => {
        event.preventDefault();
        if (!disabled && !busy) setDragging(true);
      }}
      onDragLeave={() => setDragging(false)}
      onDrop={(event) => {
        event.preventDefault();
        setDragging(false);
        if (!disabled && !busy) choose(event.dataTransfer?.files);
      }}>
      <p id={hintId} className="dashboard-muted">{t("chat.pdfHint")}</p>
      <label htmlFor={inputId}>{t("chat.pdfChoose")}</label>
      <input id={inputId} type="file" accept=".pdf,application/pdf" aria-describedby={hintId}
        disabled={disabled || busy}
        onChange={(event) => {
          const files = [...(event.target.files ?? [])];
          event.target.value = "";
          choose(files);
        }} />
      <PdfUploadStatus upload={upload} />
    </div>
  );
}

export default function AssistantChat({ visible, onPlanChangeRequest }) {
  const { t, i18n } = useTranslation();
  const [conversations, setConversations] = useState(null);
  const [selectedId, setSelectedId] = useState(null);
  const [openedIds, setOpenedIds] = useState([]);
  const [title, setTitle] = useState("");
  const [error, setError] = useState(null);
  const [listAttempt, setListAttempt] = useState(0);
  const [busy, setBusy] = useState(false);
  const mutation = useRef(null);
  const [upload, setUpload] = useState(null);
  // Explanations returned by uploads, the IDs that get the temporary "PDF uploaded" note, and
  // history refresh counters per conversation. None of this is stored.
  const [incoming, setIncoming] = useState({});
  const [uploadNotes, setUploadNotes] = useState(() => new Set());
  const [refreshes, setRefreshes] = useState({});
  const activeUpload = useRef(null);

  function select(id) {
    setSelectedId(id);
    if (id !== null) setOpenedIds((opened) => opened.includes(id) ? opened : [...opened, id]);
  }

  useEffect(() => {
    const controller = new AbortController();
    chatApi.list(controller.signal).then(({ conversations: items }) => {
      if (controller.signal.aborted) return;
      setConversations(items);
      select(items[0]?.id ?? null);
    }).catch(() => {
      if (!controller.signal.aborted) setError("listError");
    });
    return () => controller.abort();
  }, [listAttempt]);

  useEffect(() => () => {
    mutation.current?.abort();
    activeUpload.current?.abort();
  }, []);

  function promote(id) {
    setConversations((items) => {
      const active = items.find((conversation) => conversation.id === id);
      return active ? [active, ...items.filter((conversation) => conversation.id !== id)] : items;
    });
  }

  async function changeConversations(action) {
    if (mutation.current) return;
    if (action === "delete" && !window.confirm(t("chat.confirmDelete"))) return;
    const controller = new AbortController();
    mutation.current = controller;
    setBusy(true);
    setError(null);
    try {
      if (action === "create") {
        const { conversation } = await chatApi.create(title.trim() || null, controller.signal);
        if (controller.signal.aborted) return;
        setConversations((items) => [conversation, ...items]);
        setTitle("");
        select(conversation.id);
      } else {
        await chatApi.remove(selectedId, controller.signal);
        if (controller.signal.aborted) return;
        const remaining = conversations.filter((conversation) => conversation.id !== selectedId);
        setConversations((items) => items.filter((conversation) => conversation.id !== selectedId));
        setOpenedIds((opened) => opened.filter((id) => id !== selectedId));
        select(remaining[0]?.id ?? null);
      }
    } catch {
      if (!controller.signal.aborted) setError(action === "create" ? "createError" : "deleteError");
    } finally {
      mutation.current = null;
      if (!controller.signal.aborted) setBusy(false);
    }
  }

  async function uploadPdf(file) {
    if (activeUpload.current || mutation.current) return;
    const fail = (code) => setUpload({ status: "error", message: pdfErrors[code] ?? "chat.pdfFailed" });
    if (!file) {
      fail("PDF_ONE_FILE");
      return;
    }
    const controller = new AbortController();
    activeUpload.current = controller;
    const { signal } = controller;
    setUpload({ status: "uploading" });
    let id = selectedId;
    let timer;
    try {
      const pdf = await preparePdf(file);
      if (id === null) {
        // An upload without a selected conversation starts a new one.
        let conversation;
        try {
          ({ conversation } = await chatApi.create(t("chat.pdfTitle"), signal));
        } catch (error) {
          throw signal.aborted ? error : Object.assign(error, { code: "CREATE_FAILED" });
        }
        if (signal.aborted) return;
        id = conversation.id;
        setConversations((items) => [conversation, ...items]);
        select(id);
      }
      timer = setTimeout(() => setUpload((current) => current?.status === "uploading"
        ? { status: "analysing" } : current), Math.max(300, pdf.size / uploadBytesPerMs));
      const locale = normalizeLanguage(i18n.resolvedLanguage) ?? "tr";
      const { assistantMessage } = await chatApi.uploadPdf(id, pdf, locale, signal);
      if (signal.aborted) return;
      setIncoming((previous) => ({ ...previous, [id]: [...(previous[id] ?? []), assistantMessage] }));
      setUploadNotes((previous) => new Set(previous).add(assistantMessage.id));
      setUpload({ status: "done" });
      promote(id);
    } catch (error) {
      if (signal.aborted) return;
      if (uncertainUploadErrors.has(error.code)) {
        // The server saves the explanation before answering. Reload this conversation so the
        // user can see a saved explanation before uploading the same file again.
        setRefreshes((previous) => ({ ...previous, [id]: (previous[id] ?? 0) + 1 }));
        setUpload({ status: "error", message: "chat.pdfOutcomeUnknown" });
        return;
      }
      fail(error.code);
    } finally {
      clearTimeout(timer);
      if (activeUpload.current === controller) activeUpload.current = null;
    }
  }

  const selected = conversations?.find(({ id }) => id === selectedId);
  const uploading = upload?.status === "uploading" || upload?.status === "analysing";

  return (
    <section id="assistant" aria-labelledby="assistant-title" className="dashboard-card assistant-chat">
      <h2 id="assistant-title">{t("chat.title")}</h2>
      {error && <p role="alert" className="status-alert error">{t("chat." + error)}</p>}
      {!conversations && !error && <p role="status">{t("chat.loadConversations")}</p>}
      {error === "listError" && (
        <button type="button" onClick={() => { setError(null); setListAttempt((attempt) => attempt + 1); }}>
          {t("chat.retryLoad")}
        </button>
      )}
      {conversations && (
        <div className="assistant-layout">
          <aside aria-label={t("chat.conversations")}>
            <form className="assistant-create" onSubmit={(event) => {
              event.preventDefault();
              void changeConversations("create");
            }}>
              <label htmlFor="assistant-conversation-title">{t("chat.conversationTitle")}</label>
              <input id="assistant-conversation-title" value={title} maxLength={120} disabled={busy}
                onChange={(event) => setTitle(event.target.value)} />
              <button type="submit" disabled={busy}>{t("chat.new")}</button>
            </form>
            <ul className="assistant-conversations">
              {conversations.map(({ id, title }) => (
                <li key={id}>
                  <button type="button" aria-pressed={id === selectedId} disabled={busy}
                    onClick={() => select(id)}>{title ?? t("chat.untitled")}</button>
                </li>
              ))}
            </ul>
          </aside>
          <div className="assistant-thread">
            {selected ? (
              <>
                <div className="assistant-thread-heading">
                  <h3>{selected.title ?? t("chat.untitled")}</h3>
                  <button type="button" disabled={busy || uploading} onClick={() => changeConversations("delete")}>{t("chat.delete")}</button>
                </div>
              </>
            ) : <p className="dashboard-muted">{t("chat.noConversations")}</p>}
            {openedIds.map((id) => (
              <div key={id} hidden={id !== selectedId}>
                <ChatThread id={id} visible={visible && id === selectedId} onActivity={promote}
                  onPlanChangeRequest={onPlanChangeRequest} incoming={incoming[id]} uploadNotes={uploadNotes}
                  refresh={refreshes[id] ?? 0} />
              </div>
            ))}
            <PdfUpload upload={upload} disabled={busy} onFile={(file) => void uploadPdf(file)} />
          </div>
        </div>
      )}
    </section>
  );
}
