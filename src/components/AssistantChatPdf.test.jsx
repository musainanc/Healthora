// @vitest-environment jsdom

import { takeCoverage } from "node:v8";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterAll, afterEach, beforeEach, expect, test, vi } from "vitest";
import { ApiError, apiClient } from "../services/apiClient.js";
import i18n from "../services/i18n.js";
import { maxPdfBytes } from "../services/pdfUpload.js";
import AssistantChat from "./AssistantChat.jsx";

vi.mock("../services/apiClient.js", async (importOriginal) => ({
  ApiError: (await importOriginal()).ApiError,
  apiClient: { request: vi.fn() },
}));

// Synthetic content only. No real report is used.
const conversation = { id: "7", title: "Lab questions" };
const messagesPath = "/ai/conversations/7/messages";
const question = "Which foods could help with my results?";
const replyText = "Vitamin C is below the lab's range. Oranges and peppers contain it.\n\n" +
  "I'm not a doctor. Please consult a qualified healthcare professional regarding your lab results.";
const turn = (requestId) => ({
  userMessage: { id: "40", role: "user", requestId, sequenceNumber: 1, status: "completed", content: question },
  assistantMessage: { id: "41", role: "assistant", requestId, sequenceNumber: 2, status: "completed", content: replyText },
});
const page = (messages) => ({ messages, nextAfterSequence: null });
const pdfFile = (name = "synthetic.pdf", body = "%PDF-1.4\nsynthetic", type = "") => new File([body], name, { type });

beforeEach(async () => {
  await i18n.changeLanguage("en");
});

afterEach(() => {
  cleanup();
  vi.resetAllMocks();
  vi.restoreAllMocks();
});

afterAll(() => {
  if (process.env.NODE_V8_COVERAGE) takeCoverage();
});

function routeApi({ history = [], send } = {}) {
  const sent = [];
  apiClient.request.mockImplementation(async (path, options = {}) => {
    const method = options.method ?? "GET";
    if (method === "GET" && path === "/ai/conversations") return { conversations: [conversation] };
    if (method === "GET" && path.startsWith(messagesPath)) return page(history);
    if (method === "POST" && path === messagesPath) {
      sent.push(options.body);
      return send(options.body, sent.length);
    }
    throw new Error("Unexpected request " + method + " " + path);
  });
  return sent;
}

async function openThread() {
  render(<AssistantChat visible />);
  expect(await screen.findByText("Ask your first question.")).toBeTruthy();
}

const attach = (...files) => fireEvent.change(screen.getByLabelText("Attach a lab report PDF"), { target: { files } });
const type = (text) => fireEvent.change(screen.getByRole("textbox", { name: "Message" }), { target: { value: text } });
const pressEnter = (options = {}) => fireEvent.keyDown(screen.getByRole("textbox", { name: "Message" }), { key: "Enter", ...options });
const uploads = () => apiClient.request.mock.calls.filter(([path, options]) => path === messagesPath && options?.method === "POST");

test("an attached PDF is sent only with the user's message, and only the text remains after a reload", async () => {
  const sent = routeApi({ send: (body) => turn(body.get("requestId")) });
  await openThread();
  attach(pdfFile());
  expect(await screen.findByText("Attached: synthetic.pdf")).toBeTruthy();
  expect(screen.getByText("Write what you would like to know about your results, then press Enter.")).toBeTruthy();
  expect(uploads()).toHaveLength(0);

  type(question);
  pressEnter();
  expect(await screen.findByText(/Oranges and peppers contain it/)).toBeTruthy();
  expect(screen.getByText(/I'm not a doctor/)).toBeTruthy();
  expect(sent).toHaveLength(1);
  const form = sent[0];
  expect(form).toBeInstanceOf(FormData);
  expect(form.get("content")).toBe(question);
  expect(form.get("locale")).toBe("en");
  expect(form.get("file").type).toBe("application/pdf");
  expect(form.get("file").name).toBe("upload.pdf");
  expect(screen.getByText("PDF attached")).toBeTruthy();
  expect(screen.queryByText("Attached: synthetic.pdf")).toBeNull();

  // The next message is plain JSON again.
  type("Thanks");
  routeApi({
    send: (body) => ({
      userMessage: { ...turn(body.requestId).userMessage, id: "42", sequenceNumber: 3, content: "Thanks" },
      assistantMessage: { ...turn(body.requestId).assistantMessage, id: "43", sequenceNumber: 4, content: "You're welcome." },
    }),
  });
  fireEvent.click(screen.getByRole("button", { name: "Send", exact: true }));
  await waitFor(() => expect(uploads().at(-1)[1].body).toEqual(expect.objectContaining({ content: "Thanks" })));
  expect(uploads().at(-1)[1].body).not.toBeInstanceOf(FormData);

  cleanup();
  const saved = turn("saved-turn");
  routeApi({ history: [saved.userMessage, saved.assistantMessage] });
  render(<AssistantChat visible />);
  expect(await screen.findByText(/Oranges and peppers contain it/)).toBeTruthy();
  expect(screen.queryByText("PDF attached")).toBeNull();
});

test("the client rejects wrong formats, fake signatures, oversized files and multiple files before sending", async () => {
  routeApi({ send: () => { throw new Error("Sent a rejected file"); } });
  await openThread();
  const cases = [
    [[pdfFile("synthetic.txt", "%PDF-1.4", "application/pdf")], "This file is not a PDF. Choose a file ending in .pdf."],
    [[pdfFile("synthetic.pdf", "not a pdf", "application/pdf")], "This file is not a PDF. Choose a file ending in .pdf."],
    [[pdfFile("synthetic.pdf", new Uint8Array(maxPdfBytes + 1))],
      "The PDF is larger than 5 MB. Attach a smaller file, for example only the result pages."],
    [[pdfFile(), pdfFile("second.pdf")], "Attach one PDF at a time."],
  ];
  for (const [files, message] of cases) {
    attach(...files);
    expect(await screen.findByText(message)).toBeTruthy();
  }
  expect(screen.queryByText(/Attached:/)).toBeNull();
  expect(uploads()).toHaveLength(0);
});

test("a dropped PDF can be removed, and Shift+Enter adds a line instead of sending", async () => {
  routeApi({ send: (body) => turn(body.requestId) });
  await openThread();
  const composer = document.querySelector(".assistant-composer");
  fireEvent.dragOver(composer, { dataTransfer: { files: [pdfFile()] } });
  expect(composer.className).toContain("dragging");
  fireEvent.drop(composer, { dataTransfer: { files: [pdfFile("dropped.pdf")] } });
  expect(await screen.findByText("Attached: dropped.pdf")).toBeTruthy();
  fireEvent.click(screen.getByRole("button", { name: "Remove PDF" }));
  expect(screen.queryByText("Attached: dropped.pdf")).toBeNull();

  type(question);
  pressEnter({ shiftKey: true });
  expect(uploads()).toHaveLength(0);
  pressEnter();
  await waitFor(() => expect(uploads()).toHaveLength(1));
  expect(uploads()[0][1].body).not.toBeInstanceOf(FormData);
});

test("each PDF error code has its own message and the message is kept on screen", async () => {
  let failure;
  routeApi({ send: () => { throw failure; } });
  await openThread();
  const cases = [
    [413, "PAYLOAD_TOO_LARGE", "The PDF is larger than 5 MB. Attach a smaller file, for example only the result pages."],
    [415, "UNSUPPORTED_MEDIA_TYPE", "This file is not a PDF. Choose a file ending in .pdf."],
    [422, "PDF_ENCRYPTED", "The PDF is password-protected. Attach a copy without a password."],
    [422, "PDF_PAGE_LIMIT", "The PDF has more than 10 pages. Attach only the pages with your results."],
    [422, "PDF_NO_SUPPORTED_TESTS", /No supported test with a result was found/],
    [422, "PDF_UNREADABLE", /The PDF could not be read/],
    [503, "PDF_INSIGHTS_UNAVAILABLE", "PDF analysis is disabled on this server."],
  ];
  for (const [index, [status, code, message]] of cases.entries()) {
    failure = new ApiError(code, "Synthetic failure", { status });
    attach(pdfFile());
    await screen.findByText("Attached: synthetic.pdf");
    type(question + " " + index);
    pressEnter();
    expect(await screen.findByText(message)).toBeTruthy();
    expect(screen.getByText(question + " " + index)).toBeTruthy();
  }
  expect(uploads()).toHaveLength(cases.length);
});

test("a retry after a temporary failure sends the same PDF again", async () => {
  const sent = routeApi({
    send: (body, count) => {
      if (count === 1) throw new ApiError("AI_RATE_LIMITED", "Synthetic", { status: 429, retryable: true });
      return turn(body.get("requestId"));
    },
  });
  await openThread();
  attach(pdfFile());
  await screen.findByText("Attached: synthetic.pdf");
  type(question);
  pressEnter();
  expect(await screen.findByText("The AI service usage limit was reached. Try again later.")).toBeTruthy();
  fireEvent.click(screen.getByRole("button", { name: "Retry message" }));
  expect(await screen.findByText(/Oranges and peppers contain it/)).toBeTruthy();
  expect(sent).toHaveLength(2);
  expect(sent[1].get("requestId")).toBe(sent[0].get("requestId"));
  expect(sent[1].get("file").type).toBe("application/pdf");
});

test("Turkish labels and the Turkish locale are used", async () => {
  await i18n.changeLanguage("tr");
  const sent = routeApi({ send: () => { throw new ApiError("PDF_NO_SUPPORTED_TESTS", "Synthetic", { status: 422 }); } });
  render(<AssistantChat visible />);
  expect(await screen.findByText("İlk sorunu sor.")).toBeTruthy();
  fireEvent.change(screen.getByLabelText("Tahlil PDF'i ekle"), { target: { files: [pdfFile()] } });
  expect(await screen.findByText("Eklendi: synthetic.pdf")).toBeTruthy();
  fireEvent.change(screen.getByRole("textbox", { name: "Mesaj" }), { target: { value: "Ne yemeliyim?" } });
  fireEvent.keyDown(screen.getByRole("textbox", { name: "Mesaj" }), { key: "Enter" });
  expect(await screen.findByText(/Sonucu olan desteklenen bir test bulunamadı/)).toBeTruthy();
  expect(sent[0].get("locale")).toBe("tr");
});
