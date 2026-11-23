import { expect } from "@playwright/test";
import { syntheticPdf } from "../../backend/test/helpers/pdf-fixture.js";
import { test } from "./support/fixtures.js";
import { fixtureToken, fixtureUid } from "./support/identity.js";

async function selectFileWithoutMime(input, name, buffer) {
  await input.evaluate((element, { name, bytes }) => {
    const transfer = new DataTransfer();
    transfer.items.add(new File([Uint8Array.from(bytes)], name));
    element.files = transfer.files;
    element.dispatchEvent(new Event("change", { bubbles: true }));
  }, { name, bytes: [...buffer] });
}

async function openChat(page, account, title) {
  const uid = fixtureUid(account.email);
  const headers = { Authorization: "Bearer " + fixtureToken(uid) };
  expect((await page.request.post("/api/v1/auth/bootstrap", { headers, data: {} })).ok()).toBeTruthy();
  expect((await page.request.put("/api/v1/profile", {
    headers,
    data: { birthDate: "2000-02-29", heightCm: 172, activityLevel: "moderately_active" },
  })).ok()).toBeTruthy();
  await page.goto("/");
  await page.evaluate(({ uid, email, displayName }) => {
    sessionStorage.setItem("healthora.e2e.account", JSON.stringify({ uid, email, displayName }));
    sessionStorage.setItem("healthora.e2e.active", "true");
  }, { uid, email: account.email, displayName: account.displayName });
  await page.reload();
  await page.getByRole("link", { name: "AI Assistant" }).click();
  await page.getByLabel("Conversation title (optional)").fill(title);
  await page.getByRole("button", { name: "New conversation" }).click();
}

test("chat retries a failed reply and restores or deletes persisted history", async ({ page, account }) => {
  await openChat(page, account, "Meal questions");
  const headers = { Authorization: "Bearer " + fixtureToken(fixtureUid(account.email)) };
  const question = "Synthetic retry scenario";
  const gate = Promise.withResolvers();
  await page.route("**/ai/conversations/*/messages", async (route) => {
    await gate.promise;
    await route.continue();
  }, { times: 1 });
  await page.getByRole("textbox", { name: "Message" }).fill(question);
  await page.getByRole("button", { name: "Send", exact: true }).click();
  await expect(page.getByText("Waiting for the assistant…")).toBeVisible();
  gate.resolve();
  await expect(page.getByText("The assistant could not reply.")).toBeVisible();

  await expect(page.getByText(question, { exact: true })).toBeVisible();
  const newerQuestion = "Synthetic newer question";
  await page.getByRole("textbox", { name: "Message" }).fill(newerQuestion);
  await page.getByRole("button", { name: "Send", exact: true }).click();
  await expect(page.getByText("Synthetic wellness response.")).toBeVisible();
  const retryGate = Promise.withResolvers();
  await page.route("**/ai/conversations/*/messages", async (route) => {
    await retryGate.promise;
    await route.continue();
  }, { times: 1 });
  const retryResponse = page.waitForResponse((response) =>
    response.request().method() === "POST" && response.url().endsWith("/messages"));
  await page.getByRole("button", { name: "Retry message" }).click();
  const messages = page.locator(".assistant-messages > li");
  await expect(messages).toHaveText([
    /Synthetic retry scenario/, /Waiting for the assistant/, /Synthetic newer question/, /Synthetic wellness response/,
  ]);
  retryGate.resolve();
  expect((await retryResponse).status()).toBe(200);
  await expect(messages).toHaveText([
    /Synthetic retry scenario/, /Synthetic wellness response/, /Synthetic newer question/, /Synthetic wellness response/,
  ]);
  await expect(page.getByRole("link", { name: "Synthetic nutrition source" }))
    .toHaveAttribute("href", "https://example.test/nutrition");

  const offlineQuestion = "Synthetic offline question";
  let failedRequestId;
  await page.route("**/ai/conversations/*/messages", async (route) => {
    failedRequestId = route.request().postDataJSON().requestId;
    await route.abort("failed");
  }, { times: 1 });
  await page.getByRole("textbox", { name: "Message" }).fill(offlineQuestion);
  await page.getByRole("button", { name: "Send", exact: true }).click();
  await expect(page.getByText("The assistant could not reply.")).toBeVisible();
  await page.getByRole("link", { name: "My Goal" }).click();
  await page.getByRole("link", { name: "AI Assistant" }).click();
  const offlineRetry = page.waitForResponse((response) =>
    response.request().method() === "POST" && response.url().endsWith("/messages"));
  await page.getByRole("button", { name: "Retry message" }).click();
  const response = await offlineRetry;
  expect(response.status()).toBe(201);
  expect(response.request().postDataJSON().requestId).toBe(failedRequestId);

  const lostQuestion = "Synthetic lost response question";
  let savedResponse;
  await page.route("**/ai/conversations/*/messages", async (route) => {
    savedResponse = await route.fetch({ maxRetries: 0 });
    await route.abort("failed");
  }, { times: 1 });
  await page.getByRole("textbox", { name: "Message" }).fill(lostQuestion);
  await page.getByRole("button", { name: "Send", exact: true }).click();
  await expect(page.getByText("Synthetic wellness response.")).toHaveCount(4);
  expect(savedResponse.status()).toBe(201);
  const saved = await savedResponse.json();
  expect(saved.userMessage).toMatchObject({ content: lostQuestion, status: "completed" });
  expect(saved.assistantMessage.requestId).toBe(saved.userMessage.requestId);
  await expect(page.getByRole("button", { name: "Retry message" })).toHaveCount(0);

  const lateQuestion = "Synthetic delayed commit question";
  let delayedSend;
  const firstHistoryRead = page.waitForResponse((result) =>
    result.request().method() === "GET" && new URL(result.url()).pathname.endsWith("/messages"));
  await page.route("**/ai/conversations/*/messages", async (route) => {
    const request = route.request();
    delayedSend = { url: request.url(), data: request.postDataJSON() };
    await route.abort("failed");
  }, { times: 1 });
  await page.getByRole("textbox", { name: "Message" }).fill(lateQuestion);
  await page.getByRole("button", { name: "Send", exact: true }).click();
  expect(await (await firstHistoryRead).json()).toEqual({ messages: [], nextAfterSequence: null });
  const lateResponse = await page.request.post(delayedSend.url, { headers, data: delayedSend.data });
  expect(lateResponse.status()).toBe(201);
  await expect(page.getByText("Synthetic wellness response.")).toHaveCount(5);
  await expect(page.getByRole("button", { name: "Retry message" })).toHaveCount(0);

  await page.reload();
  await expect(page.getByText("Synthetic wellness response.")).toHaveCount(5);
  await expect(page.getByText(question, { exact: true })).toHaveCount(1);
  await expect(page.getByText(offlineQuestion, { exact: true })).toHaveCount(1);
  await expect(page.getByText(lostQuestion, { exact: true })).toHaveCount(1);
  await expect(page.getByText(lateQuestion, { exact: true })).toHaveCount(1);
  await page.getByLabel("Conversation title (optional)").fill("Second conversation");
  await page.getByRole("button", { name: "New conversation" }).click();
  await expect(page.getByText("Ask your first question.")).toBeVisible();
  await page.getByRole("button", { name: "Meal questions", exact: true }).click();
  await expect(page.getByText(question, { exact: true })).toBeVisible();
  page.once("dialog", (dialog) => dialog.accept());
  await page.getByRole("button", { name: "Delete conversation" }).click();
  await expect(page.getByRole("button", { name: "Meal questions", exact: true })).toHaveCount(0);
  await page.reload();
  await expect(page.getByText("Synthetic wellness response.")).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Second conversation", exact: true })).toBeVisible();
});

test("PDF upload without a browser MIME type shows progress and restores only the explanation after reload", async ({ page, account }) => {
  await openChat(page, account, "PDF history");
  const input = page.getByLabel("Blood test PDF");
  const upload = page.getByRole("button", { name: "Upload PDF" });
  const messages = page.locator(".assistant-messages > li");
  await selectFileWithoutMime(input, "synthetic-lab.pdf", syntheticPdf());
  expect(await input.evaluate((element) => element.files[0].type)).toBe("");
  const gate = Promise.withResolvers();
  let acceptLanguage;
  await page.route("**/conversations/*/pdf-insights", async (route) => {
    acceptLanguage = route.request().headers()["accept-language"];
    await gate.promise;
    await route.continue();
  }, { times: 1 });
  try {
    await upload.click();
    await expect(page.getByText("Processing PDF…")).toBeVisible();
    await expect(upload).toBeDisabled();
  } finally {
    gate.resolve();
  }

  const disclaimer = "This explanation does not replace professional medical advice.";
  await expect(messages).toHaveCount(1);
  expect(acceptLanguage).toBe("en");
  await expect(messages).toContainText("Carrying oxygen is one of the roles of hemoglobin.");
  await expect(messages).toContainText(disclaimer);
  await expect(input).toHaveValue("");
  await page.reload();
  await expect(messages).toHaveCount(1);
  await expect(messages).toContainText(disclaimer);
  await expect(messages).not.toContainText(/synthetic-lab\.pdf|13\.5 g\/dL/);
  await expect(page.locator(".assistant-message.user")).toHaveCount(0);
  await expect(input).toHaveValue("");
});

test("PDF upload reports invalid files and interrupted requests without adding a message", async ({ page, account }) => {
  await openChat(page, account, "PDF errors");
  const input = page.getByLabel("Blood test PDF");
  const upload = page.getByRole("button", { name: "Upload PDF" });

  await input.setInputFiles({ name: "synthetic.txt", mimeType: "text/plain", buffer: Buffer.from("not a PDF") });
  await upload.click();
  await expect(page.getByRole("alert")).toHaveText("Choose a valid PDF file.");

  await input.setInputFiles({
    name: "oversized.pdf", mimeType: "application/pdf", buffer: Buffer.alloc(5 * 1024 * 1024 + 1),
  });
  await upload.click();
  await expect(page.getByRole("alert")).toHaveText("Choose a PDF no larger than 5 MiB.");

  await selectFileWithoutMime(input, "wrong-signature.pdf", Buffer.from("not a PDF"));
  const response = page.waitForResponse("**/conversations/*/pdf-insights");
  await upload.click();
  expect((await response).status()).toBe(415);
  await expect(page.getByRole("alert")).toHaveText("Choose a valid PDF file.");

  await input.setInputFiles({
    name: "textless.pdf", mimeType: "application/pdf", buffer: syntheticPdf({ text: "" }),
  });
  const unreadable = page.waitForResponse("**/conversations/*/pdf-insights");
  await upload.click();
  expect((await unreadable).status()).toBe(422);
  await expect(page.getByRole("alert")).toContainText("Choose a readable blood test PDF");

  await page.route("**/conversations/*/pdf-insights", (route) => route.abort("failed"), { times: 1 });
  await input.setInputFiles({ name: "synthetic-lab.pdf", mimeType: "application/pdf", buffer: syntheticPdf() });
  await upload.click();
  await expect(page.getByRole("alert")).toContainText("The upload could not be confirmed.");
  await expect(page.locator(".assistant-messages > li")).toHaveCount(0);
  await expect(input).toHaveValue("");
});

test("PDF upload recovers the saved explanation when its HTTP response is lost", async ({ page, account }) => {
  await openChat(page, account, "PDF lost response");
  let uploads = 0;
  let savedStatus;
  await page.route("**/conversations/*/pdf-insights", async (route) => {
    uploads++;
    const response = await route.fetch({ maxRetries: 0 });
    savedStatus = response.status();
    await route.abort("failed");
  });
  const input = page.getByLabel("Blood test PDF");
  await input.setInputFiles({ name: "synthetic-lab.pdf", mimeType: "application/pdf", buffer: syntheticPdf() });
  await page.getByRole("button", { name: "Upload PDF" }).click();

  const messages = page.locator(".assistant-messages > li");
  await expect(messages).toHaveCount(1);
  await expect(messages).toContainText("This explanation does not replace professional medical advice.");
  expect(savedStatus).toBe(201);
  expect(uploads).toBe(1);
  await expect(page.getByRole("alert")).toContainText("The upload could not be confirmed.");
});
