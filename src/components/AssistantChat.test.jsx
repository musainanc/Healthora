// @vitest-environment jsdom

import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { apiClient } from "../services/apiClient.js";
import i18n from "../services/i18n.js";
import AssistantChat from "./AssistantChat.jsx";

vi.mock("../services/apiClient.js", () => ({ apiClient: { request: vi.fn() } }));

const conversationsPath = "/ai/conversations";
const messagesPath = conversationsPath + "/7/messages";
const conversation = { id: "7", title: "Meal questions" };
const question = { id: "19", role: "user", requestId: "first-turn", sequenceNumber: 1, status: "completed", content: "Meal ideas?" };
const answer = { id: "20", role: "assistant", requestId: "first-turn", sequenceNumber: 2, status: "completed", content: "Try a balanced meal." };
const page = (messages, nextAfterSequence = null) => ({ messages, nextAfterSequence });
const retryable = Object.assign(new Error("Temporary failure"), { retryable: true });

beforeEach(async () => {
  await i18n.changeLanguage("en");
});

afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.resetAllMocks();
  vi.restoreAllMocks();
});

function sendQuestion(content) {
  fireEvent.change(screen.getByRole("textbox", { name: "Message" }), { target: { value: content } });
  fireEvent.click(screen.getByRole("button", { name: "Send", exact: true }));
}

test.each(["application/pdf", ""])("uploads a PDF with browser MIME type %j and shows only its assistant reply", async (type) => {
  const pending = Promise.withResolvers();
  const explanation = { ...answer, requestId: null, sequenceNumber: 1, content: "Synthetic PDF explanation." };
  apiClient.request
    .mockResolvedValueOnce({ conversations: [conversation] })
    .mockResolvedValueOnce(page([]))
    .mockReturnValueOnce(pending.promise);
  render(<AssistantChat visible />);
  await screen.findByText("Ask your first question.");

  const file = new File(["%PDF-synthetic"], "synthetic.PDF", { type });
  const input = screen.getByLabelText("Blood test PDF");
  fireEvent.change(input, { target: { files: [file] } });
  fireEvent.submit(input.form);
  expect(screen.getByText("Processing PDF…")).toBeTruthy();
  expect(apiClient.request).toHaveBeenLastCalledWith("/conversations/7/pdf-insights",
    expect.objectContaining({ method: "POST", acceptLanguage: "en" }));
  const uploaded = apiClient.request.mock.lastCall[1].body.get("file");
  expect(uploaded).toMatchObject({ name: file.name, type: "application/pdf", size: file.size });

  await act(async () => pending.resolve({ assistantMessage: explanation }));
  expect(await screen.findByText(explanation.content)).toBeTruthy();
  expect(document.querySelectorAll(".assistant-messages > li")).toHaveLength(1);
  expect(screen.queryByText(file.name)).toBeNull();
});

test.each([
  [new File(["plain text"], "sample.pdf", { type: "text/plain" }), "Choose a valid PDF file."],
  [new File(["plain text"], "sample.txt"), "Choose a valid PDF file."],
  [new File([new Uint8Array(5 * 1024 * 1024 + 1)], "large.pdf", { type: "application/pdf" }),
    "Choose a PDF no larger than 5 MiB."],
])("rejects an invalid selected file before contacting the PDF endpoint", async (file, message) => {
  apiClient.request.mockResolvedValueOnce({ conversations: [conversation] }).mockResolvedValueOnce(page([]));
  render(<AssistantChat visible />);
  const input = await screen.findByLabelText("Blood test PDF");
  fireEvent.change(input, { target: { files: [file] } });
  fireEvent.submit(input.form);
  expect(screen.getByRole("alert").textContent).toBe(message);
  expect(apiClient.request).toHaveBeenCalledTimes(2);
});

test.each([
  [413, "Choose a PDF no larger than 5 MiB."],
  [415, "Choose a valid PDF file."],
  [422, "Choose a readable blood test PDF with selectable text and at most 10 pages."],
  [503, "PDF explanations are temporarily unavailable."],
  [null, "The PDF could not be processed. Check the conversation before uploading it again."],
])("shows an actionable PDF error for API status %s", async (status, message) => {
  apiClient.request.mockResolvedValueOnce({ conversations: [conversation] })
    .mockResolvedValueOnce(page([])).mockRejectedValueOnce({ status });
  render(<AssistantChat visible />);
  const input = await screen.findByLabelText("Blood test PDF");
  const file = new File(["%PDF-synthetic"], "synthetic.pdf", { type: "application/pdf" });
  fireEvent.change(input, { target: { files: [file] } });
  fireEvent.submit(input.form);
  expect((await screen.findByRole("alert")).textContent).toBe(message);
  expect(screen.queryByText("Processing PDF…")).toBeNull();
});

test.each(["NETWORK_ERROR", "INVALID_API_RESPONSE"])(
  "refreshes the conversation before reporting an unconfirmed PDF upload (%s)",
  async (code) => {
    const history = Promise.withResolvers();
    const explanation = { ...answer, id: "21", requestId: null, sequenceNumber: 3, content: "Saved PDF explanation." };
    apiClient.request.mockResolvedValueOnce({ conversations: [conversation] })
      .mockResolvedValueOnce(page([question, answer])).mockRejectedValueOnce({ code })
      .mockReturnValueOnce(history.promise);
    render(<AssistantChat visible />);
    const input = await screen.findByLabelText("Blood test PDF");
    const file = new File(["%PDF-synthetic"], "synthetic.pdf", { type: "application/pdf" });
    await act(async () => {
      fireEvent.change(input, { target: { files: [file] } });
      fireEvent.submit(input.form);
    });

    expect(apiClient.request).toHaveBeenLastCalledWith(messagesPath + "?limit=100&afterSequence=0", expect.anything());
    expect(screen.getByText("Processing PDF…")).toBeTruthy();
    expect(screen.queryByRole("alert")).toBeNull();
    await act(async () => history.resolve(page([question, answer, explanation])));
    expect(screen.getAllByText(explanation.content)).toHaveLength(1);
    expect(screen.getByRole("alert").textContent).toBe("The upload could not be confirmed. Check the conversation before uploading again.");
    expect(apiClient.request.mock.calls.filter(([, options]) => options.method === "POST")).toHaveLength(1);
  },
);

test("asks the user to reload if history cannot be refreshed after an unconfirmed PDF upload", async () => {
  apiClient.request.mockResolvedValueOnce({ conversations: [conversation] })
    .mockResolvedValueOnce(page([question, answer]))
    .mockRejectedValueOnce({ code: "NETWORK_ERROR" }).mockRejectedValueOnce(retryable);
  render(<AssistantChat visible />);
  const input = await screen.findByLabelText("Blood test PDF");
  const file = new File(["%PDF-synthetic"], "synthetic.pdf", { type: "application/pdf" });
  fireEvent.change(input, { target: { files: [file] } });
  fireEvent.submit(input.form);
  expect((await screen.findByRole("alert")).textContent).toBe("The upload could not be confirmed. Reload the page to check the conversation before uploading again.");
  expect(screen.getByText(answer.content)).toBeTruthy();
});

test("cancels the PDF request when its chat is unmounted", async () => {
  const pending = Promise.withResolvers();
  apiClient.request.mockResolvedValueOnce({ conversations: [conversation] })
    .mockResolvedValueOnce(page([])).mockReturnValueOnce(pending.promise);
  const view = render(<AssistantChat visible />);
  const input = await screen.findByLabelText("Blood test PDF");
  const file = new File(["%PDF-synthetic"], "synthetic.pdf", { type: "application/pdf" });
  fireEvent.change(input, { target: { files: [file] } });
  fireEvent.submit(input.form);
  const { signal } = apiClient.request.mock.lastCall[1];
  expect(signal.aborted).toBe(false);
  view.unmount();
  expect(signal.aborted).toBe(true);
  await act(async () => pending.reject(new Error("Synthetic cancellation")));
});

test("list failures recover and named conversations can be created and deleted", async () => {
  apiClient.request
    .mockRejectedValueOnce(retryable)
    .mockResolvedValueOnce({ conversations: [] })
    .mockRejectedValueOnce(retryable)
    .mockResolvedValueOnce({ conversation })
    .mockResolvedValueOnce(page([]))
    .mockRejectedValueOnce(retryable)
    .mockResolvedValueOnce({ id: conversation.id });
  vi.spyOn(window, "confirm").mockReturnValueOnce(false).mockReturnValue(true);
  render(<AssistantChat visible />);
  expect(await screen.findByText("Conversations could not be loaded.")).toBeTruthy();
  fireEvent.click(screen.getByRole("button", { name: "Reload" }));
  expect(await screen.findByText("Start a conversation to ask a nutrition or wellness question.")).toBeTruthy();

  fireEvent.change(screen.getByLabelText("Conversation title (optional)"), { target: { value: " Meal questions " } });
  fireEvent.click(screen.getByRole("button", { name: "New conversation" }));
  expect(await screen.findByText("The conversation could not be created.")).toBeTruthy();
  fireEvent.click(screen.getByRole("button", { name: "New conversation" }));
  expect(await screen.findByText("Ask your first question.")).toBeTruthy();
  expect(apiClient.request).toHaveBeenCalledWith(conversationsPath, expect.objectContaining({
    method: "POST", body: { title: "Meal questions" },
  }));

  const remove = screen.getByRole("button", { name: "Delete conversation" });
  fireEvent.click(remove);
  expect(apiClient.request.mock.calls.some(([, options]) => options.method === "DELETE")).toBe(false);
  fireEvent.click(remove);
  expect(await screen.findByText("The conversation could not be deleted.")).toBeTruthy();
  fireEvent.click(remove);
  expect(await screen.findByText("Start a conversation to ask a nutrition or wellness question.")).toBeTruthy();
});

test("history reloads after an error and follows the sequence cursor", async () => {
  apiClient.request
    .mockResolvedValueOnce({ conversations: [conversation] })
    .mockRejectedValueOnce(retryable)
    .mockResolvedValueOnce(page([question], 1))
    .mockResolvedValueOnce(page([{
      ...answer,
      sourceReferences: [
        { title: "Approved source", url: "https://example.test" },
        { title: "Invalid source", url: "javascript:void(0)" },
      ],
    }]));
  render(<AssistantChat visible />);
  expect(await screen.findByText("Messages could not be loaded.")).toBeTruthy();
  fireEvent.click(screen.getByRole("button", { name: "Reload" }));
  expect(await screen.findByText(question.content)).toBeTruthy();
  expect((await screen.findByRole("link", { name: "Approved source" })).href).toBe("https://example.test/");
  expect(screen.queryByRole("link", { name: "Invalid source" })).toBeNull();
  expect(apiClient.request).toHaveBeenLastCalledWith(messagesPath + "?limit=100&afterSequence=1", expect.anything());
});

test("a transport failure preserves the request ID when the user retries", async () => {
  const pending = Promise.withResolvers();
  apiClient.request
    .mockResolvedValueOnce({ conversations: [conversation] })
    .mockResolvedValueOnce(page([]))
    .mockImplementationOnce(() => pending.promise)
    .mockImplementationOnce(async (_path, { body }) => ({
      userMessage: { ...question, requestId: body.requestId },
      assistantMessage: { ...answer, requestId: body.requestId },
    }));
  render(<AssistantChat visible />);
  await screen.findByText("Ask your first question.");
  sendQuestion("  Meal ideas?  ");
  expect(screen.getByText("Waiting for the assistant…")).toBeTruthy();
  await act(async () => pending.reject(retryable));
  fireEvent.click(screen.getByRole("button", { name: "Retry message" }));
  expect(await screen.findByText(answer.content)).toBeTruthy();
  expect(screen.getAllByText(question.content)).toHaveLength(1);
  expect(apiClient.request.mock.calls[2][1].body).toEqual(apiClient.request.mock.calls[3][1].body);
  expect(apiClient.request.mock.calls[3][1].body).toMatchObject({ content: question.content, locale: "en" });
});

test("a persisted failed reply is retried using the original message pair", async () => {
  apiClient.request
    .mockResolvedValueOnce({ conversations: [conversation] })
    .mockResolvedValueOnce(page([question, { ...answer, status: "failed", content: "" }]))
    .mockResolvedValueOnce({ userMessage: question, assistantMessage: answer });
  render(<AssistantChat visible />);
  fireEvent.click(await screen.findByRole("button", { name: "Retry message" }));
  expect(await screen.findByText(answer.content)).toBeTruthy();
  expect(apiClient.request).toHaveBeenLastCalledWith(messagesPath, expect.objectContaining({
    method: "POST", body: { content: question.content, requestId: question.requestId, locale: "en" },
  }));
});

test("an older reply keeps its position while its retry is pending and after it fails", async () => {
  const retry = Promise.withResolvers();
  apiClient.request
    .mockResolvedValueOnce({ conversations: [conversation] })
    .mockResolvedValueOnce(page([
      question, { ...answer, status: "failed", content: "" },
      { ...question, id: "21", requestId: "newer-turn", sequenceNumber: 3, content: "Newer question" },
      { ...answer, id: "22", requestId: "newer-turn", sequenceNumber: 4, content: "Newer answer" },
    ]))
    .mockImplementationOnce(() => retry.promise);
  render(<AssistantChat visible />);
  const newerQuestion = await screen.findByText("Newer question");
  fireEvent.click(screen.getByRole("button", { name: "Retry message" }));
  const pending = screen.getByText("Waiting for the assistant…");
  expect(pending.compareDocumentPosition(newerQuestion) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  await act(async () => retry.reject(retryable));
  const failed = screen.getByText("The assistant could not reply.");
  expect(failed.compareDocumentPosition(newerQuestion) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
});

test("a lost send response recovers the matching stored reply without a second POST", async () => {
  const connectionLost = Object.assign(new Error("Connection lost"), { code: "NETWORK_ERROR", retryable: true });
  let requestId;
  apiClient.request
    .mockResolvedValueOnce({ conversations: [conversation] })
    .mockResolvedValueOnce(page([]))
    .mockImplementationOnce(async (_path, { body }) => {
      requestId = body.requestId;
      throw connectionLost;
    })
    .mockImplementationOnce(async () => page([{ ...question, requestId }, { ...answer, requestId }]));
  render(<AssistantChat visible />);
  await screen.findByText("Ask your first question.");
  sendQuestion(question.content);
  expect(await screen.findByText(answer.content)).toBeTruthy();
  expect(screen.getAllByText(question.content)).toHaveLength(1);
  expect(screen.queryByRole("button", { name: "Retry message" })).toBeNull();
  expect(apiClient.request.mock.calls.filter(([, options]) => options.method === "POST")).toHaveLength(1);
});

test("an empty first history read can recover a reply committed after the disconnect", async () => {
  const connectionLost = Object.assign(new Error("Connection lost"), { code: "NETWORK_ERROR", retryable: true });
  let requestId;
  apiClient.request
    .mockResolvedValueOnce({ conversations: [conversation] })
    .mockResolvedValueOnce(page([]))
    .mockImplementationOnce(async (_path, { body }) => {
      requestId = body.requestId;
      throw connectionLost;
    })
    .mockResolvedValueOnce(page([]))
    .mockImplementationOnce(async () => page([{ ...question, requestId }, { ...answer, requestId }]));
  vi.useFakeTimers();
  render(<AssistantChat visible />);
  await act(async () => {});
  await act(async () => sendQuestion(question.content));
  await act(async () => vi.advanceTimersByTimeAsync(1000));
  expect(screen.getByText(answer.content)).toBeTruthy();
  expect(screen.getAllByText(question.content)).toHaveLength(1);
  expect(screen.queryByRole("button", { name: "Retry message" })).toBeNull();
  expect(apiClient.request.mock.calls.filter(([, options]) => options.method === "POST")).toHaveLength(1);
});

test("an ambiguous turn still absent after bounded history reads offers a manual retry", async () => {
  const connectionLost = Object.assign(new Error("Connection lost"), { code: "NETWORK_ERROR", retryable: true });
  apiClient.request
    .mockResolvedValueOnce({ conversations: [conversation] })
    .mockResolvedValueOnce(page([]))
    .mockRejectedValueOnce(connectionLost)
    .mockResolvedValueOnce(page([]))
    .mockRejectedValueOnce(connectionLost)
    .mockResolvedValueOnce(page([]));
  vi.useFakeTimers();
  render(<AssistantChat visible />);
  await act(async () => {});
  await act(async () => sendQuestion(question.content));
  expect(screen.getByText("Waiting for the assistant…")).toBeTruthy();
  expect(screen.queryByRole("button", { name: "Retry message" })).toBeNull();
  await act(async () => vi.advanceTimersByTimeAsync(3000));
  expect(screen.getByRole("button", { name: "Retry message" })).toBeTruthy();
  expect(apiClient.request).toHaveBeenCalledTimes(6);
  await act(async () => vi.advanceTimersByTimeAsync(10000));
  expect(apiClient.request).toHaveBeenCalledTimes(6);
});

test("a history request that stalls after a lost response is cancelled at the recovery deadline", async () => {
  const connectionLost = Object.assign(new Error("Connection lost"), { code: "NETWORK_ERROR", retryable: true });
  let historySignal;
  apiClient.request
    .mockResolvedValueOnce({ conversations: [conversation] })
    .mockResolvedValueOnce(page([]))
    .mockRejectedValueOnce(connectionLost)
    .mockImplementationOnce((_path, { signal }) => new Promise((_resolve, reject) => {
      historySignal = signal;
      signal.addEventListener("abort", () => reject(signal.reason), { once: true });
    }));
  vi.useFakeTimers();
  render(<AssistantChat visible />);
  await act(async () => {});
  await act(async () => sendQuestion(question.content));
  await act(async () => vi.advanceTimersByTimeAsync(5000));
  expect(historySignal.aborted).toBe(true);
  expect(screen.getByRole("button", { name: "Retry message" })).toBeTruthy();
  expect(apiClient.request).toHaveBeenCalledTimes(4);
});

test("an unchanged failed reply does not end recovery of a later retry", async () => {
  const connectionLost = Object.assign(new Error("Connection lost"), { code: "NETWORK_ERROR", retryable: true });
  const previousFailure = { ...answer, content: "", status: "failed", updatedAt: "2026-11-23T10:00:00Z" };
  apiClient.request
    .mockResolvedValueOnce({ conversations: [conversation] })
    .mockResolvedValueOnce(page([question, previousFailure]))
    .mockRejectedValueOnce(connectionLost)
    .mockResolvedValueOnce(page([previousFailure]))
    .mockResolvedValueOnce(page([answer]));
  vi.useFakeTimers();
  render(<AssistantChat visible />);
  await act(async () => {});
  await act(async () => fireEvent.click(screen.getByRole("button", { name: "Retry message" })));
  expect(screen.getByText("Waiting for the assistant…")).toBeTruthy();
  await act(async () => vi.advanceTimersByTimeAsync(1000));
  expect(screen.getByText(answer.content)).toBeTruthy();
  expect(screen.getAllByText(question.content)).toHaveLength(1);
});

test("pending history is polled from before the pending sequence and stops on a terminal error", async () => {
  const terminalError = Object.assign(new Error("Conversation removed"), { status: 404 });
  apiClient.request
    .mockResolvedValueOnce({ conversations: [conversation] })
    .mockResolvedValueOnce(page([question, { ...answer, status: "pending", content: "" }]))
    .mockRejectedValueOnce(retryable)
    .mockRejectedValueOnce(terminalError);
  vi.useFakeTimers();
  render(<AssistantChat visible />);
  await act(async () => {});
  expect(screen.getByText("Waiting for the assistant…")).toBeTruthy();
  await act(async () => vi.advanceTimersByTimeAsync(4000));
  expect(screen.getByRole("alert").textContent).toBe("Messages could not be loaded.");
  expect(apiClient.request).toHaveBeenCalledTimes(4);
  expect(apiClient.request).toHaveBeenLastCalledWith(messagesPath + "?limit=100&afterSequence=1", expect.anything());
  await act(async () => vi.advanceTimersByTimeAsync(4000));
  expect(apiClient.request).toHaveBeenCalledTimes(4);
});

test("a pending replay is replaced by the completed reply without duplicating history", async () => {
  const pending = { ...answer, status: "pending", content: "" };
  apiClient.request
    .mockResolvedValueOnce({ conversations: [conversation] })
    .mockResolvedValueOnce(page([question, { ...answer, status: "failed", content: "" }]))
    .mockResolvedValueOnce({ userMessage: question, assistantMessage: pending })
    .mockResolvedValueOnce(page([answer]));
  vi.useFakeTimers();
  render(<AssistantChat visible />);
  await act(async () => {});
  await act(async () => fireEvent.click(screen.getByRole("button", { name: "Retry message" })));
  expect(screen.getByText("Waiting for the assistant…")).toBeTruthy();
  await act(async () => vi.advanceTimersByTimeAsync(2000));
  expect(screen.getByText(answer.content)).toBeTruthy();
  expect(screen.getAllByText(question.content)).toHaveLength(1);
  expect(screen.queryByText("Waiting for the assistant…")).toBeNull();
});
