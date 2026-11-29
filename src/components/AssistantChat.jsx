import { useEffect, useId, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { chatApi } from "../services/chatApi.js";
import { normalizeLanguage } from "../services/i18n.js";
import { preparePdf } from "../services/pdfUpload.js";
import DashboardIcon from "./DashboardIcon";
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

const inlineEmphasis = /\*\*([^*\n]+)\*\*|\*([^*\n]+)\*/g;
const bulletLine = /^[ \t]*[*-][ \t]+/;

// Assistant replies may use **bold**, *italic* and "* " bullets. They become React elements,
// never HTML, and the bubble keeps its line breaks.
function renderReplyText(text) {
  if (!/\*|^[ \t]*-[ \t]/m.test(text)) return text;
  return text.split("\n").flatMap((rawLine, lineIndex) => {
    const line = rawLine.replace(bulletLine, "• ");
    const nodes = lineIndex ? ["\n"] : [];
    let last = 0;
    for (const match of line.matchAll(inlineEmphasis)) {
      if (match.index > last) nodes.push(line.slice(last, match.index));
      const key = `${lineIndex}:${match.index}`;
      nodes.push(match[1] ? <strong key={key}>{match[1]}</strong> : <em key={key}>{match[2]}</em>);
      last = match.index + match[0].length;
    }
    if (last < line.length) nodes.push(line.slice(last));
    return nodes;
  });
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
  const titleId = useId();
  const [dismissed, setDismissed] = useState(false);
  if (!changeRequest || !onOpen || dismissed) return null;
  return (
    <article className="assistant-proposal" aria-labelledby={titleId}>
      <div className="assistant-proposal-body">
        <div className="assistant-proposal-heading">
          <span className="assistant-proposal-icon" aria-hidden="true"><DashboardIcon name="refresh" /></span>
          <h4 id={titleId}>{t("chat.proposalTitle")}</h4>
        </div>
        <p className="assistant-proposal-request">{changeRequest}</p>
      </div>
      <div className="assistant-proposal-footer">
        <p><DashboardIcon name="shield" />{t("chat.planChangeHint")}</p>
        <span className="assistant-proposal-actions">
          <button type="button" className="hl-btn hl-btn-ghost" onClick={() => setDismissed(true)}>{t("chat.proposalDismiss")}</button>
          <button type="button" className="hl-btn hl-btn-primary" onClick={() => onOpen(changeRequest)}>
            {t("chat.planChangeOpen")} <DashboardIcon name="arrow" />
          </button>
        </span>
      </div>
    </article>
  );
}

function ReplyStatus({ status, retry, sending, code }) {
  const { t } = useTranslation();
  if (status === "pending") return <p role="status" className="assistant-pending"><span aria-hidden="true" />{t("chat.pending")}</p>;
  if (status !== "failed") return null;
  return (
    <>
      <p role="alert" className="assistant-error">{t(replyErrors[code] ?? "chat.failed")}</p>
      {retry && <button type="button" className="hl-btn hl-btn-secondary assistant-retry" disabled={sending} onClick={retry}>{t("chat.retryMessage")}</button>}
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

function ChatThread({ id, visible, onActivity, onPlanChangeRequest }) {
  const { t, i18n } = useTranslation();
  const composerId = useId();
  const pdfInputId = pdfInputFor(id);
  const pdfHintId = useId();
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
        <button type="button" className="hl-btn hl-btn-secondary" onClick={() => {
          setMessages(null);
          setHistoryError(false);
          setHistoryAttempt((attempt) => attempt + 1);
        }}>
          {t("chat.retryLoad")}
        </button>
      </div>
    );
  }
  if (!messages) return <p role="status" className="hl-status assistant-loading">{t("chat.loadMessages")}</p>;

  const pdfNote = (requestId) => pdfTurns.has(requestId) && (
    <p className="assistant-upload-note"><DashboardIcon name="paperclip" />{t("chat.pdfUploaded")}</p>
  );

  const turnsByRequest = new Map(messages.filter(({ role, requestId }) => role === "user" && requestId)
    .map((message) => [message.requestId, message]));
  const attemptsByRequest = new Map(attempts.map((attempt) => [attempt.body.requestId, attempt]));
  const repliesByRequest = new Set(messages.filter(({ role }) => role === "assistant").map(({ requestId }) => requestId));
  const unsavedAttempts = attempts.filter(({ body }) => !repliesByRequest.has(body.requestId));
  const suggestions = ["chat.suggestionDinner", "chat.suggestionVegetarian", "chat.suggestionLabs"];

  return (
    <div className="assistant-thread-body">
      <div className="assistant-scroll">
        {!messages.length && !unsavedAttempts.length && (
          <div className="assistant-empty">
            <span className="assistant-avatar assistant-avatar-lg" aria-hidden="true"><DashboardIcon name="leaf" /></span>
            <p>{t("chat.noMessages")}</p>
          </div>
        )}
        <ol className="assistant-messages" aria-live="polite">
          {messages.map((message) => {
            const original = turnsByRequest.get(message.requestId);
            const pendingRetry = message.role === "assistant" && attemptsByRequest.get(message.requestId)?.status === "pending";
            const status = pendingRetry ? "pending" : message.status;
            const retry = original && (() => send(withPdf({ content: original.content, requestId: original.requestId, locale })));
            return (
              <li key={message.id} className={"assistant-message " + message.role}>
                {message.role === "assistant" && (
                  <span className="assistant-avatar" aria-hidden="true"><DashboardIcon name="leaf" /></span>
                )}
                <div className="assistant-message-content">
                  <strong className="hl-sr-only">{t(message.role === "user" ? "chat.you" : "chat.title")}</strong>
                  {status === "completed" && (
                    <p className="assistant-bubble">
                      {message.role === "assistant" ? renderReplyText(message.content) : message.content}
                    </p>
                  )}
                  {message.role === "user" && pdfNote(message.requestId)}
                  <ReplyStatus status={status} retry={retry} sending={sending} />
                  <MessageSources references={message.sourceReferences} />
                  {status === "completed" && (
                    <PlanChangeAction changeRequest={planChanges[message.id]} onOpen={onPlanChangeRequest} />
                  )}
                </div>
              </li>
            );
          })}
          {unsavedAttempts.flatMap(({ body, status, retryable, code }) => {
            const userMessage = !turnsByRequest.has(body.requestId) && (
              <li key={body.requestId + ":user"} className="assistant-message user">
                <div className="assistant-message-content">
                  <strong className="hl-sr-only">{t("chat.you")}</strong>
                  <p className="assistant-bubble">{body.content}</p>{pdfNote(body.requestId)}
                </div>
              </li>
            );
            const reply = (
              <li key={body.requestId + ":assistant"} className="assistant-message assistant">
                <span className="assistant-avatar" aria-hidden="true"><DashboardIcon name="leaf" /></span>
                <div className="assistant-message-content">
                  <strong className="hl-sr-only">{t("chat.title")}</strong>
                  <ReplyStatus status={status} retry={retryable && (() => send(body))} sending={sending} code={code} />
                </div>
              </li>
            );
            return [userMessage, reply];
          })}
        </ol>
      </div>
      <div className="assistant-compose-area">
        {!messages.length && !unsavedAttempts.length && (
          <ul className="assistant-suggestions" aria-label={t("chat.suggestions")}>
            {suggestions.map((key) => (
              <li key={key}>
                <button type="button" disabled={sending} onClick={() => {
                  setDraft(t(key));
                  document.getElementById(composerId)?.focus();
                }}>{t(key)}</button>
              </li>
            ))}
          </ul>
        )}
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
          {attachment && (
            <div className="assistant-attachment">
              <span className="assistant-attachment-badge" aria-hidden="true">{t("chat.pdfFile")}</span>
              <span className="assistant-attachment-name">{t("chat.pdfAttached", { name: attachment.name })}</span>
              <button type="button" className="hl-icon-btn hl-icon-btn-quiet" onClick={() => setAttachment(null)}
                disabled={sending} aria-label={t("chat.pdfRemove")}>
                <DashboardIcon name="x" />
              </button>
            </div>
          )}
          <label htmlFor={composerId} className="hl-sr-only">{t("chat.message")}</label>
          <textarea id={composerId} rows={2} value={draft} maxLength={maxMessageLength} placeholder={t("chat.placeholder")}
            onChange={(event) => setDraft(event.target.value)} onKeyDown={sendOnEnter} />
          <div className="assistant-composer-bar">
            <span className="assistant-composer-tools">
              <label htmlFor={pdfInputId} className="hl-btn hl-btn-secondary assistant-attach" aria-disabled={sending || undefined}>
                <DashboardIcon name="paperclip" />{t("chat.pdfChoose")}
              </label>
              <input id={pdfInputId} type="file" className="hl-sr-only" accept=".pdf,application/pdf"
                aria-describedby={pdfHintId} disabled={sending}
                onChange={(event) => {
                  const files = [...(event.target.files ?? [])];
                  event.target.value = "";
                  if (files.length) void attach(files);
                }} />
              <span id={pdfHintId} className="hl-sr-only">{t("chat.pdfHint")}</span>
            </span>
            <span className="assistant-composer-send">
              <span className="assistant-enter-hint">{t("chat.enterHint")}</span>
              <button className="assistant-send" type="submit" disabled={sending || !content} aria-label={t("chat.send")}>
                <DashboardIcon name="arrow-up" />
              </button>
            </span>
          </div>
        </form>
        {attachment && <p className="assistant-compose-note">{t("chat.pdfAsk")}</p>}
        {attachmentError && (
          <p role="alert" className="status-alert error">{t(replyErrors[attachmentError] ?? "chat.pdfNotPdf")}</p>
        )}
        <p className="assistant-disclaimer">{t("chat.disclaimer")}</p>
      </div>
    </div>
  );
}

function pdfInputFor(id) {
  return `assistant-pdf-${id}`;
}

function ConversationItem({ conversation, selected, busy, onSelect }) {
  const { t } = useTranslation();
  const title = conversation.title ?? t("chat.untitled");
  return (
    <li>
      <button type="button" className="assistant-conversation" aria-pressed={selected} disabled={busy}
        onClick={() => onSelect(conversation.id)}>
        <DashboardIcon name="message" />
        <span>{title}</span>
      </button>
    </li>
  );
}

function RenameForm({ conversation, busy, onSave, onCancel }) {
  const { t } = useTranslation();
  const inputId = useId();
  const [value, setValue] = useState(conversation.title ?? "");
  const [invalid, setInvalid] = useState(false);
  const input = useRef(null);

  useEffect(() => {
    input.current?.focus();
    input.current?.select();
  }, []);

  return (
    <li>
      <form className="assistant-rename" onSubmit={(event) => {
        event.preventDefault();
        const title = value.trim();
        if (title.length > 120) {
          setInvalid(true);
          return;
        }
        onSave(title || null);
      }} onKeyDown={(event) => {
        if (event.key === "Escape") {
          event.stopPropagation();
          onCancel();
        }
      }}>
        <label htmlFor={inputId} className="hl-sr-only">{t("chat.renameLabel")}</label>
        <input ref={input} id={inputId} value={value} maxLength={120} disabled={busy} aria-invalid={invalid}
          onChange={(event) => {
            setValue(event.target.value);
            setInvalid(false);
          }} />
        <button type="submit" className="assistant-rename-save" disabled={busy} aria-label={t("chat.renameSave")}>
          <DashboardIcon name="check" />
        </button>
        <button type="button" className="assistant-rename-cancel" disabled={busy} aria-label={t("chat.renameCancel")}
          onClick={onCancel}>
          <DashboardIcon name="x" />
        </button>
      </form>
      {invalid && <p className="error-message" role="alert">{t("chat.renameEmpty")}</p>}
    </li>
  );
}

function PdfFeatureCard({ selectedId, busy, onStart }) {
  const { t } = useTranslation();
  return (
    <section className="assistant-pdf-card" aria-labelledby="assistant-pdf-title">
      <svg className="assistant-pdf-rings" viewBox="0 0 200 200" aria-hidden="true">
        <circle cx="100" cy="100" r="90" /><circle cx="100" cy="100" r="60" /><circle cx="100" cy="100" r="30" className="filled" />
      </svg>
      <span className="assistant-pdf-icon" aria-hidden="true"><DashboardIcon name="file" /></span>
      <h2 id="assistant-pdf-title">{t("chat.pdfCardTitle")}</h2>
      <p>{t("chat.pdfCardText")}</p>
      {selectedId ? (
        <label htmlFor={pdfInputFor(selectedId)} className="assistant-pdf-button">
          <DashboardIcon name="upload" />{t("chat.pdfCardButton")}
        </label>
      ) : (
        <button type="button" className="assistant-pdf-button" disabled={busy} onClick={onStart}>
          <DashboardIcon name="plus" />{t("chat.pdfCardStart")}
        </button>
      )}
      <p className="assistant-pdf-meta"><DashboardIcon name="shield" />{t("chat.pdfCardMeta")}</p>
    </section>
  );
}

export default function AssistantChat({ visible, onPlanChangeRequest }) {
  const { t } = useTranslation();
  const [conversations, setConversations] = useState(null);
  const [selectedId, setSelectedId] = useState(null);
  const [openedIds, setOpenedIds] = useState([]);
  const [renamingId, setRenamingId] = useState(null);
  const [error, setError] = useState(null);
  const [listAttempt, setListAttempt] = useState(0);
  const [busy, setBusy] = useState(false);
  const mutation = useRef(null);

  function select(id) {
    setSelectedId(id);
    setRenamingId(null);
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

  async function changeConversations(action, title) {
    if (mutation.current) return;
    if (action === "delete" && !window.confirm(t("chat.confirmDelete"))) return;
    const controller = new AbortController();
    mutation.current = controller;
    setBusy(true);
    setError(null);
    try {
      if (action === "create") {
        const { conversation } = await chatApi.create(null, controller.signal);
        if (controller.signal.aborted) return;
        setConversations((items) => [conversation, ...items]);
        select(conversation.id);
      } else if (action === "rename") {
        const { conversation } = await chatApi.rename(renamingId, title, controller.signal);
        if (controller.signal.aborted) return;
        if (conversation?.id !== renamingId) throw new Error("Unexpected conversation response");
        setConversations((items) => items.map((item) => item.id === conversation.id ? { ...item, title: conversation.title } : item));
        setRenamingId(null);
      } else {
        await chatApi.remove(selectedId, controller.signal);
        if (controller.signal.aborted) return;
        const remaining = conversations.filter((conversation) => conversation.id !== selectedId);
        setConversations((items) => items.filter((conversation) => conversation.id !== selectedId));
        setOpenedIds((opened) => opened.filter((id) => id !== selectedId));
        select(remaining[0]?.id ?? null);
      }
    } catch {
      if (!controller.signal.aborted) setError(`${action}Error`);
    } finally {
      mutation.current = null;
      if (!controller.signal.aborted) setBusy(false);
    }
  }

  const selected = conversations?.find(({ id }) => id === selectedId);

  return (
    <section id="assistant" aria-labelledby="assistant-title" className="assistant-view">
      <h1 id="assistant-title" className="hl-sr-only">{t("chat.title")}</h1>
      {error && <p role="alert" className="status-alert error">{t(`chat.${error}`)}</p>}
      {!conversations && !error && <p role="status" className="hl-status">{t("chat.loadConversations")}</p>}
      {error === "listError" && (
        <button type="button" className="hl-btn hl-btn-secondary" onClick={() => { setError(null); setListAttempt((attempt) => attempt + 1); }}>
          {t("chat.retryLoad")}
        </button>
      )}
      {conversations && (
        <div className="assistant-layout">
          <aside className="assistant-sidebar" aria-label={t("chat.conversations")}>
            <button type="button" className="hl-btn hl-btn-primary hl-btn-lg assistant-new" disabled={busy}
              onClick={() => void changeConversations("create")}>
              <DashboardIcon name="plus" />{t("chat.new")}
            </button>
            {conversations.length > 0 && (
              <nav className="assistant-history" aria-labelledby="assistant-history-title">
                <h2 id="assistant-history-title">{t("chat.recent")}</h2>
                <ul className="assistant-conversations">
                  {conversations.map((conversation) => conversation.id === renamingId ? (
                    <RenameForm key={conversation.id} conversation={conversation} busy={busy}
                      onSave={(title) => void changeConversations("rename", title)} onCancel={() => setRenamingId(null)} />
                  ) : (
                    <ConversationItem key={conversation.id} conversation={conversation} busy={busy}
                      selected={conversation.id === selectedId} onSelect={select} />
                  ))}
                </ul>
              </nav>
            )}
            <PdfFeatureCard selectedId={selectedId} busy={busy} onStart={() => void changeConversations("create")} />
          </aside>
          <div className="assistant-thread">
            {selected ? (
              <header className="assistant-thread-heading">
                <span className="assistant-thread-icon" aria-hidden="true"><DashboardIcon name="sparkles" /></span>
                <div className="assistant-thread-title">
                  <h2>{selected.title ?? t("chat.untitled")}</h2>
                  <p>{t("chat.subtitle")}</p>
                </div>
                <span className="assistant-thread-actions">
                  <button type="button" className="hl-icon-btn" disabled={busy} aria-label={t("chat.rename")}
                    onClick={() => setRenamingId(selected.id)}>
                    <DashboardIcon name="pencil" />
                  </button>
                  <button type="button" className="hl-icon-btn" disabled={busy} aria-label={t("chat.delete")}
                    onClick={() => changeConversations("delete")}>
                    <DashboardIcon name="trash" />
                  </button>
                </span>
              </header>
            ) : (
              <div className="assistant-no-conversation">
                <span className="assistant-avatar assistant-avatar-lg" aria-hidden="true"><DashboardIcon name="sparkles" /></span>
                <p>{t("chat.noConversations")}</p>
              </div>
            )}
            {openedIds.map((id) => (
              <div key={id} className="assistant-thread-pane" hidden={id !== selectedId}>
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
