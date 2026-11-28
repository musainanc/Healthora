// @vitest-environment jsdom

import { takeCoverage } from "node:v8";
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterAll, afterEach, beforeEach, expect, test, vi } from "vitest";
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

afterAll(() => {
  // Vitest can terminate its worker before the c8 process-exit snapshot is written.
  if (process.env.NODE_V8_COVERAGE) takeCoverage();
});

function sendQuestion(content) {
  fireEvent.change(screen.getByRole("textbox", { name: "Message" }), { target: { value: content } });
  fireEvent.click(screen.getByRole("button", { name: "Send", exact: true }));
}

test("list failures recover and conversations can be created, renamed and deleted", async () => {
  const untitled = { ...conversation, title: null };
  apiClient.request
    .mockRejectedValueOnce(retryable)
    .mockResolvedValueOnce({ conversations: [] })
    .mockRejectedValueOnce(retryable)
    .mockResolvedValueOnce({ conversation: untitled })
    .mockResolvedValueOnce(page([]))
    .mockRejectedValueOnce(retryable)
    .mockResolvedValueOnce({ conversation })
    .mockRejectedValueOnce(retryable)
    .mockResolvedValueOnce({ id: conversation.id });
  vi.spyOn(window, "confirm").mockReturnValueOnce(false).mockReturnValue(true);
  render(<AssistantChat visible />);
  expect(await screen.findByText("Conversations could not be loaded.")).toBeTruthy();
  fireEvent.click(screen.getByRole("button", { name: "Reload" }));
  expect(await screen.findByText("Start a conversation to ask a nutrition or wellness question.")).toBeTruthy();

  fireEvent.click(screen.getByRole("button", { name: "New conversation" }));
  expect(await screen.findByText("The conversation could not be created.")).toBeTruthy();
  fireEvent.click(screen.getByRole("button", { name: "New conversation" }));
  expect(await screen.findByText("Ask your first question.")).toBeTruthy();
  expect(apiClient.request).toHaveBeenCalledWith(conversationsPath, expect.objectContaining({
    method: "POST", body: { title: null },
  }));
  expect(screen.getByRole("heading", { name: "Untitled conversation" })).toBeTruthy();

  // Renaming happens in place in the conversation list.
  fireEvent.click(screen.getByRole("button", { name: "Rename conversation" }));
  const name = screen.getByRole("textbox", { name: "Conversation name" });
  expect(document.activeElement).toBe(name);
  fireEvent.change(name, { target: { value: " Meal questions " } });
  fireEvent.click(screen.getByRole("button", { name: "Save name" }));
  expect(await screen.findByText("The conversation name could not be saved.")).toBeTruthy();
  fireEvent.click(screen.getByRole("button", { name: "Save name" }));
  expect(await screen.findByRole("heading", { name: "Meal questions" })).toBeTruthy();
  expect(apiClient.request).toHaveBeenLastCalledWith(conversationsPath + "/7", expect.objectContaining({
    method: "PATCH", body: { title: "Meal questions" },
  }));
  expect(screen.queryByRole("textbox", { name: "Conversation name" })).toBeNull();
  expect(screen.getByRole("button", { name: "Meal questions" }).getAttribute("aria-pressed")).toBe("true");

  const remove = screen.getByRole("button", { name: "Delete conversation" });
  fireEvent.click(remove);
  expect(apiClient.request.mock.calls.some(([, options]) => options.method === "DELETE")).toBe(false);
  fireEvent.click(remove);
  expect(await screen.findByText("The conversation could not be deleted.")).toBeTruthy();
  fireEvent.click(remove);
  expect(await screen.findByText("Start a conversation to ask a nutrition or wellness question.")).toBeTruthy();
});

test("renaming can be cancelled with Escape and keeps the saved title", async () => {
  apiClient.request
    .mockResolvedValueOnce({ conversations: [conversation] })
    .mockResolvedValueOnce(page([]));
  render(<AssistantChat visible />);
  await screen.findByText("Ask your first question.");
  fireEvent.click(screen.getByRole("button", { name: "Rename conversation" }));
  const name = screen.getByRole("textbox", { name: "Conversation name" });
  fireEvent.change(name, { target: { value: "Changed" } });
  fireEvent.keyDown(name, { key: "Escape" });
  expect(screen.queryByRole("textbox", { name: "Conversation name" })).toBeNull();
  expect(screen.getByRole("heading", { name: "Meal questions" })).toBeTruthy();
  expect(apiClient.request.mock.calls.some(([, options]) => options?.method === "PATCH")).toBe(false);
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

test("stored chat text is displayed literally when it contains HTML markup", async () => {
  const userText = '<strong data-fixture="user">Meal ideas?</strong>';
  const assistantText = '<strong data-fixture="assistant">Try a balanced meal.</strong>';
  apiClient.request
    .mockResolvedValueOnce({ conversations: [conversation] })
    .mockResolvedValueOnce(page([
      { ...question, content: userText },
      { ...answer, content: assistantText },
    ]));
  const { container } = render(<AssistantChat visible />);
  expect(await screen.findByText(userText)).toBeTruthy();
  expect(await screen.findByText(assistantText)).toBeTruthy();
  expect(container.querySelector("[data-fixture]")).toBeNull();
});

test("assistant replies show bold, italic and bullet Markdown without rendering HTML", async () => {
  const reply = "**Lab summary:**\n* **Blood sugar:** Glucose is high.\n*Follow-up matters.* <b data-fixture>x</b>";
  apiClient.request
    .mockResolvedValueOnce({ conversations: [conversation] })
    .mockResolvedValueOnce(page([
      { ...question, content: "**not markdown** for the user" },
      { ...answer, content: reply },
    ]));
  const { container } = render(<AssistantChat visible />);
  const summary = await screen.findByText("Lab summary:");
  expect(summary.tagName).toBe("STRONG");
  expect(screen.getByText("Blood sugar:").tagName).toBe("STRONG");
  expect(screen.getByText("Follow-up matters.").tagName).toBe("EM");
  const bubble = summary.closest(".assistant-bubble");
  expect(bubble.textContent).toBe("Lab summary:\n• Blood sugar: Glucose is high.\nFollow-up matters. <b data-fixture>x</b>");
  expect(container.querySelector("[data-fixture]")).toBeNull();
  // User messages stay literal.
  expect(screen.getByText("**not markdown** for the user")).toBeTruthy();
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

test("a plan change suggested by the assistant can be opened in nutrition plans", async () => {
  const onPlanChangeRequest = vi.fn();
  apiClient.request
    .mockResolvedValueOnce({ conversations: [conversation] })
    .mockResolvedValueOnce(page([]))
    .mockImplementationOnce(async (_path, { body }) => ({
      userMessage: { ...question, requestId: body.requestId },
      assistantMessage: { ...answer, requestId: body.requestId },
      planRevision: { changeRequest: "Make the plan budget friendly for a student." },
    }));
  render(<AssistantChat visible onPlanChangeRequest={onPlanChangeRequest} />);
  await screen.findByText("Ask your first question.");
  sendQuestion("I'm a student, make my plan budget friendly");
  fireEvent.click(await screen.findByRole("button", { name: "Prepare this plan change" }));
  expect(onPlanChangeRequest).toHaveBeenCalledWith("Make the plan budget friendly for a student.");
});

test("an unconfigured assistant reports that replies are unavailable", async () => {
  apiClient.request
    .mockResolvedValueOnce({ conversations: [conversation] })
    .mockResolvedValueOnce(page([]))
    .mockRejectedValueOnce(Object.assign(new Error("Unavailable"), { code: "CHAT_UNAVAILABLE", status: 503, retryable: true }));
  render(<AssistantChat visible />);
  await screen.findByText("Ask your first question.");
  sendQuestion("Meal ideas?");
  expect(await screen.findByText(/assistant is not available right now/i)).toBeTruthy();
});

test("a reached AI usage limit is explained instead of a generic failure", async () => {
  apiClient.request
    .mockResolvedValueOnce({ conversations: [conversation] })
    .mockResolvedValueOnce(page([]))
    .mockRejectedValueOnce(Object.assign(new Error("Limited"), { code: "AI_RATE_LIMITED", status: 429, retryable: true }));
  render(<AssistantChat visible />);
  await screen.findByText("Ask your first question.");
  sendQuestion("Meal ideas?");
  expect(await screen.findByText(/usage limit was reached/i)).toBeTruthy();
});
