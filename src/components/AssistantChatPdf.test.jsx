// @vitest-environment jsdom

import { takeCoverage } from "node:v8";
import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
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
const conversation = { id: "7", title: "Blood test PDF" };
const uploadPath = "/ai/conversations/7/pdf-insights";
const explanation = {
  id: "31", role: "assistant", requestId: null, sequenceNumber: 1, status: "completed",
  content: "Carrying oxygen is one of the roles of hemoglobin.\n\nThis explanation does not replace professional medical advice.",
};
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

function routeApi(routes) {
  apiClient.request.mockImplementation(async (path, options = {}) => {
    const handler = routes[(options.method ?? "GET") + " " + path.split("?")[0]];
    if (!handler) throw new Error("Unexpected request " + path);
    return handler(options);
  });
}

function choose(...files) {
  chooseWith("Upload a blood test PDF", files);
}

function chooseWith(label, files) {
  fireEvent.change(screen.getByLabelText(label), { target: { files } });
}

test("a PDF without a MIME type starts a conversation, shows the explanation and a temporary note", async () => {
  const upload = Promise.withResolvers();
  let sent;
  routeApi({
    "GET /ai/conversations": () => ({ conversations: [] }),
    "POST /ai/conversations": ({ body }) => {
      expect(body).toEqual({ title: "Blood test PDF" });
      return { conversation };
    },
    "GET /ai/conversations/7/messages": () => page([]),
    ["POST " + uploadPath]: (options) => {
      sent = options;
      return upload.promise;
    },
  });
  render(<AssistantChat visible />);
  expect(await screen.findByText("Start a conversation to ask a nutrition or wellness question.")).toBeTruthy();
  choose(pdfFile());
  expect(await screen.findByText("Uploading the PDF…")).toBeTruthy();
  expect(await screen.findByText("Analysing the PDF…", {}, { timeout: 2000 })).toBeTruthy();
  const file = sent.body.get("file");
  expect(file.type).toBe("application/pdf");
  expect(file.name).toBe("upload.pdf");
  expect(sent.language).toBe("en");
  expect(screen.getByLabelText("Upload a blood test PDF").disabled).toBe(true);

  await act(async () => upload.resolve({ assistantMessage: explanation }));
  expect(await screen.findByText("The PDF was analysed. The explanation is in the conversation.")).toBeTruthy();
  expect(screen.getByText(/Carrying oxygen is one of the roles of hemoglobin/)).toBeTruthy();
  const items = [...document.querySelectorAll(".assistant-messages > li")].map((item) => item.textContent);
  expect(items).toEqual(["PDF uploaded", expect.stringContaining("Carrying oxygen")]);

  // After a reload only the stored text history remains.
  cleanup();
  routeApi({
    "GET /ai/conversations": () => ({ conversations: [conversation] }),
    "GET /ai/conversations/7/messages": () => page([explanation]),
  });
  render(<AssistantChat visible />);
  expect(await screen.findByText(/Carrying oxygen is one of the roles of hemoglobin/)).toBeTruthy();
  expect(screen.queryByText("PDF uploaded")).toBeNull();
});

test("the client rejects wrong formats, fake signatures, oversized files and multiple files before sending", async () => {
  routeApi({
    "GET /ai/conversations": () => ({ conversations: [conversation] }),
    "GET /ai/conversations/7/messages": () => page([]),
  });
  render(<AssistantChat visible />);
  expect(await screen.findByText("Ask your first question.")).toBeTruthy();
  const cases = [
    [[pdfFile("synthetic.txt", "%PDF-1.4", "application/pdf")], "This file is not a PDF. Choose a file ending in .pdf."],
    [[pdfFile("synthetic.pdf", "not a pdf", "application/pdf")], "This file is not a PDF. Choose a file ending in .pdf."],
    [[pdfFile("synthetic.pdf", new Uint8Array(maxPdfBytes + 1))],
      "The PDF is larger than 5 MB. Upload a smaller file, for example only the result pages."],
    [[pdfFile(), pdfFile("second.pdf")], "Upload one PDF at a time."],
  ];
  for (const [files, message] of cases) {
    choose(...files);
    expect(await screen.findByText(message)).toBeTruthy();
  }
  expect(apiClient.request.mock.calls.some(([path]) => path === uploadPath)).toBe(false);
});

test("a dropped PDF is uploaded and each server error code has its own message", async () => {
  let failure;
  routeApi({
    "GET /ai/conversations": () => ({ conversations: [conversation] }),
    "GET /ai/conversations/7/messages": () => page([]),
    ["POST " + uploadPath]: () => { throw failure; },
  });
  render(<AssistantChat visible />);
  expect(await screen.findByText("Ask your first question.")).toBeTruthy();
  const zone = document.querySelector(".assistant-pdf");
  const cases = [
    [413, "PAYLOAD_TOO_LARGE", "The PDF is larger than 5 MB. Upload a smaller file, for example only the result pages."],
    [415, "UNSUPPORTED_MEDIA_TYPE", "This file is not a PDF. Choose a file ending in .pdf."],
    [422, "PDF_ENCRYPTED", "The PDF is password-protected. Upload a copy without a password."],
    [422, "PDF_PAGE_LIMIT", "The PDF has more than 10 pages. Upload only the pages with your results."],
    [422, "PDF_NO_SUPPORTED_TESTS", /No supported test with a result was found/],
    [422, "PDF_UNREADABLE", /The PDF could not be read/],
    [429, "AI_RATE_LIMITED", "The AI service usage limit was reached. Try again later."],
    [502, "AI_UPSTREAM_FAILED", "The assistant could not prepare the explanation. Try again in a moment."],
    [503, "PDF_INSIGHTS_UNAVAILABLE", "PDF analysis is disabled on this server."],
    [504, "AI_TIMEOUT", "The analysis took too long. Try again in a moment."],
    [500, "INTERNAL_ERROR", "The PDF could not be analysed."],
  ];
  for (const [status, code, message] of cases) {
    failure = new ApiError(code, "Synthetic failure", { status, retryable: status >= 429 });
    fireEvent.dragOver(zone, { dataTransfer: { files: [pdfFile()] } });
    expect(zone.className).toContain("dragging");
    fireEvent.drop(zone, { dataTransfer: { files: [pdfFile()] } });
    expect(await screen.findByText(message)).toBeTruthy();
    await waitFor(() => expect(screen.getByLabelText("Upload a blood test PDF").disabled).toBe(false));
  }
  expect(apiClient.request.mock.calls.filter(([path]) => path === uploadPath)).toHaveLength(cases.length);
});

test("an upload with an unknown outcome refreshes the history so a saved explanation is visible", async () => {
  let historyReads = 0;
  routeApi({
    "GET /ai/conversations": () => ({ conversations: [conversation] }),
    "GET /ai/conversations/7/messages": () => page(historyReads++ ? [explanation] : []),
    ["POST " + uploadPath]: () => {
      throw new ApiError("NETWORK_ERROR", "Synthetic network failure", { retryable: true });
    },
  });
  render(<AssistantChat visible />);
  expect(await screen.findByText("Ask your first question.")).toBeTruthy();
  choose(pdfFile());
  expect(await screen.findByText("The connection was lost. Check this conversation for the explanation before uploading again."))
    .toBeTruthy();
  expect(await screen.findByText(/Carrying oxygen is one of the roles of hemoglobin/)).toBeTruthy();
  expect(historyReads).toBe(2);
  expect(screen.queryByText("PDF uploaded")).toBeNull();
});

test("a failed automatic conversation creation is reported and nothing is uploaded", async () => {
  routeApi({
    "GET /ai/conversations": () => ({ conversations: [] }),
    "POST /ai/conversations": () => { throw new ApiError("SERVER_ERROR", "Synthetic", { status: 500, retryable: true }); },
  });
  render(<AssistantChat visible />);
  expect(await screen.findByText("Start a conversation to ask a nutrition or wellness question.")).toBeTruthy();
  choose(pdfFile());
  expect(await screen.findByText("The conversation could not be created.")).toBeTruthy();
  expect(apiClient.request.mock.calls.some(([path]) => path.endsWith("/pdf-insights"))).toBe(false);
});

test("Turkish uploads send the Turkish locale and show Turkish states", async () => {
  await i18n.changeLanguage("tr");
  let language;
  routeApi({
    "GET /ai/conversations": () => ({ conversations: [conversation] }),
    "GET /ai/conversations/7/messages": () => page([]),
    ["POST " + uploadPath]: (options) => {
      language = options.language;
      throw new ApiError("PDF_NO_SUPPORTED_TESTS", "Synthetic", { status: 422 });
    },
  });
  render(<AssistantChat visible />);
  expect(await screen.findByText("İlk sorunu sor.")).toBeTruthy();
  chooseWith("Kan tahlili PDF'i yükle", [pdfFile()]);
  expect(await screen.findByText(/Sonucu olan desteklenen bir test bulunamadı/)).toBeTruthy();
  expect(language).toBe("tr");
});
