import { expect } from "@playwright/test";
import { test } from "./support/fixtures.js";
import { fixtureToken, fixtureUid } from "./support/identity.js";

async function newConversation(page, title) {
  await page.getByRole("button", { name: "New conversation" }).click();
  await page.getByRole("button", { name: "Rename conversation" }).click();
  await page.getByRole("textbox", { name: "Conversation name" }).fill(title);
  await page.getByRole("button", { name: "Save name" }).click();
  await expect(page.getByRole("heading", { name: title, exact: true })).toBeVisible();
}

test("chat retries a failed reply and restores or deletes persisted history", async ({ page, account }) => {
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
  await page.getByRole("link", { name: "AI Assistant", exact: true }).click();
  await newConversation(page, "Meal questions");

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
  await page.getByRole("link", { name: "My Goal", exact: true }).click();
  await page.getByRole("link", { name: "AI Assistant", exact: true }).click();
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
  await newConversation(page, "Second conversation");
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

test("an assistant plan change request opens an unsaved plan preview", async ({ page, account }) => {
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
  await page.getByRole("link", { name: "AI Assistant", exact: true }).click();
  await page.getByRole("button", { name: "New conversation" }).click();
  await page.getByRole("textbox", { name: "Message" }).fill("Synthetic plan change scenario");
  await page.getByRole("button", { name: "Send", exact: true }).click();
  await expect(page.getByText("Synthetic budget suggestions.")).toBeVisible();

  const proposal = page.waitForRequest((request) => request.url().endsWith("/api/v1/ai/plan-proposals"));
  await page.getByRole("button", { name: "Prepare this plan change" }).click();
  expect((await proposal).postDataJSON()).toMatchObject({ changeRequest: "Make the plan budget friendly for a student." });
  await expect(page).toHaveURL(/#nutrition-plans$/);
  await expect(page.getByRole("heading", { name: "Synthetic meal plan" })).toBeVisible();
  await expect(page.getByText(/based on your assistant request/)).toBeVisible();
  await expect(page.getByRole("checkbox", { name: /approve saving/ })).not.toBeChecked();
  expect((await (await page.request.get("/api/v1/plans", { headers })).json()).plans).toEqual([]);
});
