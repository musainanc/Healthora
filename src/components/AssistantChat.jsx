import { useEffect, useId, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { chatApi } from "../services/chatApi.js";
import { normalizeLanguage } from "../services/i18n.js";
import "./assistantChat.css";

const maxMessageLength = 4000;
const maxPdfBytes = 5 * 1024 * 1024;
const pdfErrors = { 413: "pdfTooLarge", 415: "pdfWrongFormat", 422: "pdfUnreadable", 503: "pdfUnavailable" };
const uncertainSendErrors = new Set(["NETWORK_ERROR", "INVALID_API_RESPONSE"]);
const recordedReplyErrors = new Set(["AI_UPSTREAM_FAILED", "AI_TIMEOUT"]);
const recoveryDelaysMs = [0, 1000, 2000];
const recoveryTimeoutMs = 5000;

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

function ReplyStatus({ status, retry, sending }) {
  const { t } = useTranslation();
  if (status === "pending") return <p role="status">{t("chat.pending")}</p>;
  if (status !== "failed") return null;
  return (
    <>
      <p role="alert">{t("chat.failed")}</p>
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

function ChatThread({ id, visible, onActivity }) {
  const { t, i18n } = useTranslation();
  const composerId = useId();
  const pdfInputId = useId();
  const [messages, setMessages] = useState(null);
  const [historyError, setHistoryError] = useState(false);
  const [historyAttempt, setHistoryAttempt] = useState(0);
  const [draft, setDraft] = useState("");
  const [attempts, setAttempts] = useState([]);
  const [uploading, setUploading] = useState(false);
  const [pdfError, setPdfError] = useState(null);
  const pdfInput = useRef(null);
  const activeSend = useRef(null);
  const pendingSequence = messages?.find((message) => message.status === "pending")?.sequenceNumber;
  const sending = uploading || attempts.some(({ status }) => status === "pending");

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
      const { userMessage, assistantMessage } = await chatApi.send(id, body, controller.signal);
      if (controller.signal.aborted) return;
      setMessages((previous) => mergeMessages(previous, [userMessage, assistantMessage]));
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
      setAttempts((previous) => previous.map((attempt) =>
        isSameTurn(attempt) ? { body, status: "failed", retryable: outcomeUnknown || error.retryable } : attempt));
    } finally {
      activeSend.current = null;
    }
  }

  const locale = normalizeLanguage(i18n.resolvedLanguage) ?? "tr";
  const content = draft.trim();

  async function uploadPdf(event) {
    event.preventDefault();
    const input = pdfInput.current;
    const file = input.files[0];
    if (activeSend.current || !file) return;
    input.value = "";
    if (file.size > maxPdfBytes) {
      setPdfError("pdfTooLarge");
      return;
    }
    const isPdf = file.type === "" ? file.name.toLowerCase().endsWith(".pdf") : file.type === "application/pdf";
    if (!isPdf) {
      setPdfError("pdfWrongFormat");
      return;
    }

    const controller = new AbortController();
    activeSend.current = controller;
    setPdfError(null);
    setUploading(true);
    try {
      const { assistantMessage } = await chatApi.uploadPdf(id, file, locale, controller.signal);
      if (controller.signal.aborted) return;
      setMessages((previous) => mergeMessages(previous, [assistantMessage]));
      onActivity(id);
    } catch (error) {
      if (controller.signal.aborted) return;
      if (!uncertainSendErrors.has(error.code)) {
        setPdfError(pdfErrors[error.status] ?? "pdfFailed");
        return;
      }

      const signal = AbortSignal.any([controller.signal, AbortSignal.timeout(recoveryTimeoutMs)]);
      const history = await chatApi.history(id, signal).catch(() => null);
      if (controller.signal.aborted) return;
      if (history) setMessages((previous) => mergeMessages(previous, history));
      setPdfError(history ? "pdfOutcomeUnknown" : "pdfHistoryUnavailable");
    } finally {
      activeSend.current = null;
      if (!controller.signal.aborted) setUploading(false);
    }
  }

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
          const retry = original && (() => send({ content: original.content, requestId: original.requestId, locale }));
          return (
            <li key={message.id} className={"assistant-message " + message.role}>
              <strong>{t(message.role === "user" ? "chat.you" : "chat.title")}</strong>
              {status === "completed" && <p>{message.content}</p>}
              <ReplyStatus status={status} retry={retry} sending={sending} />
              <MessageSources references={message.sourceReferences} />
            </li>
          );
        })}
        {unsavedAttempts.flatMap(({ body, status, retryable }) => {
          const userMessage = !turnsByRequest.has(body.requestId) && (
            <li key={body.requestId + ":user"} className="assistant-message user">
              <strong>{t("chat.you")}</strong><p>{body.content}</p>
            </li>
          );
          const reply = (
            <li key={body.requestId + ":assistant"} className="assistant-message assistant">
              <strong>{t("chat.title")}</strong>
              <ReplyStatus status={status} retry={retryable && (() => send(body))} sending={sending} />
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
      {visible && (
        <form className="assistant-pdf-upload" onSubmit={uploadPdf}>
          <label htmlFor={pdfInputId}>{t("chat.pdfFile")}</label>
          <p id={pdfInputId + "-help"} className="dashboard-muted">{t("chat.pdfHelp")}</p>
          <input id={pdfInputId} ref={pdfInput} type="file" accept="application/pdf,.pdf" required
            aria-describedby={pdfInputId + "-help"} disabled={sending} onChange={() => setPdfError(null)} />
          <button type="submit" disabled={sending}>{t("chat.pdfSubmit")}</button>
          {uploading && <p role="status">{t("chat.pdfPending")}</p>}
          {pdfError && <p role="alert">{t("chat." + pdfError)}</p>}
        </form>
      )}
    </>
  );
}

export default function AssistantChat({ visible }) {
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
                <ChatThread id={id} visible={visible && id === selectedId} onActivity={promote} />
              </div>
            ))}
          </div>
        </div>
      )}
    </section>
  );
}
