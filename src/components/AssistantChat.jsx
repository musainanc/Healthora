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
const replyErrors = {
  CHAT_UNAVAILABLE: "chat.unavailable",
  AI_RATE_LIMITED: "chat.rateLimited",
  TOO_MANY_REQUESTS: "chat.rateLimited",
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
  PDF_INSIGHTS_UNAVAILABLE: "chat.pdfDisabled",
};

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

function PdfAttachment({ attachment, error, disabled, onFile, onRemove }) {
  const { t } = useTranslation();
  const inputId = useId();
  const hintId = useId();
  return (
    <div className="assistant-pdf">
      {attachment ? (
        <p className="assistant-pdf-chip">
          <span>{t("chat.pdfAttached", { name: attachment.name })}</span>
          <button type="button" onClick={onRemove} disabled={disabled}>{t("chat.pdfRemove")}</button>
        </p>
      ) : (
        <>
          <label htmlFor={inputId}>{t("chat.pdfChoose")}</label>
          <input id={inputId} type="file" accept=".pdf,application/pdf" aria-describedby={hintId} disabled={disabled}
            onChange={(event) => {
              const files = [...(event.target.files ?? [])];
              event.target.value = "";
              if (files.length) onFile(files);
            }} />
          <p id={hintId} className="dashboard-muted">{t("chat.pdfHint")}</p>
        </>
      )}
      {attachment && <p className="dashboard-muted">{t("chat.pdfAsk")}</p>}
      {error && <p role="alert" className="status-alert error">{t(replyErrors[error] ?? "chat.pdfNotPdf")}</p>}
    </div>
  );
}

function ChatThread({ id, visible, onActivity, onPlanChangeRequest }) {
  const { t, i18n } = useTranslation();
  const composerId = useId();
  const [messages, setMessages] = useState(null);
  const [historyError, setHistoryError] = useState(false);
  const [historyAttempt, setHistoryAttempt] = useState(0);
  const [draft, setDraft] = useState("");
  const [attempts, setAttempts] = useState([]);
  // Plan hand-offs are returned with a fresh reply only, keyed by the assistant message ID.
  const [planChanges, setPlanChanges] = useState({});
  // A PDF is attached to the next message and sent with it. Attached files are kept by request
  // ID only in memory so a retry can send them again. They show a temporary "PDF attached" note.
  const [attachment, setAttachment] = useState(null);
  const [attachmentError, setAttachmentError] = useState(null);
  const [dragging, setDragging] = useState(false);
  const [pdfTurns, setPdfTurns] = useState(() => new Map());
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
  }, [id, historyAttempt]);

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

  async function attach(files) {
    setAttachmentError(null);
    if (files.length !== 1) {
      setAttachmentError("PDF_ONE_FILE");
      return;
    }
    try {
      const pdf = await preparePdf(files[0]);
      setAttachment({ pdf, name: files[0].name });
    } catch (error) {
      setAttachmentError(error.code);
    }
  }

  function submit(event) {
    event.preventDefault();
    if (!content || content.length > maxMessageLength || sending) return;
    const requestId = globalThis.crypto.randomUUID();
    const body = { content, requestId, locale };
    if (attachment) {
      body.pdf = attachment.pdf;
      setPdfTurns((previous) => new Map(previous).set(requestId, attachment.pdf));
      setAttachment(null);
    }
    setDraft("");
    void send(body);
  }

  // Enter sends the message. Shift+Enter starts a new line.
  function sendOnEnter(event) {
    if (event.key !== "Enter" || event.shiftKey || event.nativeEvent.isComposing) return;
    submit(event);
  }

  const withPdf = (body) => pdfTurns.has(body.requestId) ? { ...body, pdf: pdfTurns.get(body.requestId) } : body;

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

  const pdfNote = (requestId) => pdfTurns.has(requestId) && <p className="assistant-upload-note">{t("chat.pdfUploaded")}</p>;

  const turnsByRequest = new Map(messages.filter(({ role, requestId }) => role === "user" && requestId)
    .map((message) => [message.requestId, message]));
  const attemptsByRequest = new Map(attempts.map((attempt) => [attempt.body.requestId, attempt]));
  const repliesByRequest = new Set(messages.filter(({ role }) => role === "assistant").map(({ requestId }) => requestId));
  const unsavedAttempts = attempts.filter(({ body }) => !repliesByRequest.has(body.requestId));

  return (
    <>
      {!messages.length && !unsavedAttempts.length && <p className="dashboard-muted">{t("chat.noMessages")}</p>}
      <ol className="assistant-messages" aria-live="polite">
        {messages.map((message) => {
          const original = turnsByRequest.get(message.requestId);
          const pendingRetry = message.role === "assistant" && attemptsByRequest.get(message.requestId)?.status === "pending";
          const status = pendingRetry ? "pending" : message.status;
          const retry = original && (() => send(withPdf({ content: original.content, requestId: original.requestId, locale })));
          return (
            <li key={message.id} className={"assistant-message " + message.role}>
              <strong>{t(message.role === "user" ? "chat.you" : "chat.title")}</strong>
              {status === "completed" && <p>{message.content}</p>}
              {message.role === "user" && pdfNote(message.requestId)}
              <ReplyStatus status={status} retry={retry} sending={sending} />
              <MessageSources references={message.sourceReferences} />
              {status === "completed" && (
                <PlanChangeAction changeRequest={planChanges[message.id]} onOpen={onPlanChangeRequest} />
              )}
            </li>
          );
        })}
        {unsavedAttempts.flatMap(({ body, status, retryable, code }) => {
          const userMessage = !turnsByRequest.has(body.requestId) && (
            <li key={body.requestId + ":user"} className="assistant-message user">
              <strong>{t("chat.you")}</strong><p>{body.content}</p>{pdfNote(body.requestId)}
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
      <form className={"assistant-composer" + (dragging ? " dragging" : "")} onSubmit={submit}
        onDragOver={(event) => {
          event.preventDefault();
          if (!sending) setDragging(true);
        }}
        onDragLeave={() => setDragging(false)}
        onDrop={(event) => {
          event.preventDefault();
          setDragging(false);
          const files = [...(event.dataTransfer?.files ?? [])];
          if (!sending && files.length) void attach(files);
        }}>
        <label htmlFor={composerId}>{t("chat.message")}</label>
        <textarea id={composerId} rows={3} value={draft} maxLength={maxMessageLength}
          onChange={(event) => setDraft(event.target.value)} onKeyDown={sendOnEnter} />
        <PdfAttachment attachment={attachment} error={attachmentError} disabled={sending}
          onFile={(files) => void attach(files)} onRemove={() => setAttachment(null)} />
        <button className="auth-submit" type="submit" disabled={sending || !content}>{t("chat.send")}</button>
      </form>
    </>
  );
}

export default function AssistantChat({ visible, onPlanChangeRequest }) {
  const { t } = useTranslation();
  const [conversations, setConversations] = useState(null);
  const [selectedId, setSelectedId] = useState(null);
  const [openedIds, setOpenedIds] = useState([]);
  const [title, setTitle] = useState("");
  const [error, setError] = useState(null);
  const [listAttempt, setListAttempt] = useState(0);
  const [busy, setBusy] = useState(false);
  const mutation = useRef(null);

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

  useEffect(() => () => mutation.current?.abort(), []);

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

  const selected = conversations?.find(({ id }) => id === selectedId);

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
                  <button type="button" disabled={busy} onClick={() => changeConversations("delete")}>{t("chat.delete")}</button>
                </div>
              </>
            ) : <p className="dashboard-muted">{t("chat.noConversations")}</p>}
            {openedIds.map((id) => (
              <div key={id} hidden={id !== selectedId}>
                <ChatThread id={id} visible={visible && id === selectedId} onActivity={promote}
                  onPlanChangeRequest={onPlanChangeRequest} />
              </div>
            ))}
          </div>
        </div>
      )}
    </section>
  );
}
