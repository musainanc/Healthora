import { expect } from "@playwright/test";
import { syntheticPdf, tableItems } from "../../backend/test/helpers/pdf-fixture.js";
import { test } from "./support/fixtures.js";
import { fixtureToken, fixtureUid } from "./support/identity.js";

// Every PDF here is generated during the test from invented values. No real report is used.
const tablePdf = (vitaminC = "0,2") => syntheticPdf({ pageItems: [tableItems([
  ["Hasta Adı", "Synthetic Person"],
  ["No", "Test Adı", "Sonuç", "Birim", "Referans"],
  ["1", "HEMOGLOBİN (HGB)", "13,5", "g/dL", "12,0 - 17,5"],
  ["2", "C Vitamini", vitaminC, "mg/dL", "0,4 - 2,0"],
])] });

async function openAssistant(page, account) {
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
  await expect(page.getByText("Ask your first question.")).toBeVisible();
  return headers;
}

test("an attached PDF is answered only after the user sends a message, and the text reloads from history", async ({ page, account }) => {
  const headers = await openAssistant(page, account);
  const requests = [];
  page.on("request", (request) => {
    if (request.method() === "POST" && request.url().endsWith("/messages")) requests.push(request);
  });

  await page.getByLabel("Attach a lab report PDF").setInputFiles({
    name: "synthetic-report.pdf", mimeType: "", buffer: tablePdf(),
  });
  await expect(page.getByText("Attached: synthetic-report.pdf")).toBeVisible();
  await page.waitForTimeout(300);
  expect(requests).toHaveLength(0);

  const message = page.getByRole("textbox", { name: "Message" });
  await message.fill("Which foods could help? Please update my plan.");
  const response = page.waitForResponse((result) => result.request().method() === "POST" && result.url().endsWith("/messages"));
  await message.press("Enter");
  expect((await response).status()).toBe(201);
  const request = requests[0];
  expect(request.headers()["content-type"]).toMatch(/^multipart\/form-data/);
  const sent = request.postDataBuffer().toString("latin1");
  expect(sent).toContain("Content-Type: application/pdf");
  expect(sent).not.toContain("synthetic-report.pdf");

  const messages = page.locator(".assistant-messages > li");
  await expect(messages).toHaveText([
    /Which foods could help\? Please update my plan\.\s*PDF attached/,
    /Synthetic food ideas for Vitamin C\.[\s\S]*I'm not a doctor\. Please consult a qualified healthcare professional regarding your lab results\./,
  ]);
  // G27 revision: the assistant's own advice is stored and no test status list is added.
  await expect(messages.nth(1)).not.toContainText("lab range");
  await expect(page.locator(".assistant-proposal-request")).toHaveText(
    /^Which foods could help\? Please update my plan\.\s*If compatible with the request, dietary restrictions, and allergies, consider these foods: red peppers, kiwi, oranges, strawberries, or broccoli\.$/);
  await expect(page.getByRole("button", { name: "Prepare this plan change" })).toBeVisible();
  await expect(page.getByText("Attached: synthetic-report.pdf")).toHaveCount(0);

  await page.reload();
  await expect(page.getByText(/Synthetic food ideas for Vitamin C/)).toBeVisible();
  await expect(page.getByText("PDF attached")).toHaveCount(0);
  const { conversations } = await (await page.request.get("/api/v1/ai/conversations", { headers })).json();
  const history = await (await page.request.get(
    "/api/v1/ai/conversations/" + conversations[0].id + "/messages", { headers })).json();
  expect(history.messages.map(({ role }) => role)).toEqual(["user", "assistant"]);
  expect(history.messages.map(({ content }) => content).join("\n"))
    .not.toMatch(/Synthetic Person|Hasta|%PDF-|13\.5|0\.2|mg\/dl|g\/dl/i);
});

for (const [status, vitaminC] of [["below range", "0,2"], ["in range", "0,8"]]) {
  test(`a vegetarian request reaches the plan preview with a PDF ${status}`, async ({ page, account }) => {
    await openAssistant(page, account);
    await page.getByLabel("Attach a lab report PDF").setInputFiles({
      name: "synthetic-report.pdf", mimeType: "application/pdf", buffer: tablePdf(vitaminC),
    });
    const preference = "Make my plan vegetarian.";
    const message = page.getByRole("textbox", { name: "Message" });
    await message.fill(preference);
    await message.press("Enter");

    const proposal = page.waitForRequest((request) => request.url().endsWith("/api/v1/ai/plan-proposals"));
    await page.getByRole("button", { name: "Prepare this plan change" }).click();
    const { changeRequest } = (await proposal).postDataJSON();
    // The assistant's plan instruction carries over. Catalog foods are added only for a low nutrient.
    expect(changeRequest.startsWith(preference)).toBeTruthy();
    if (status === "below range") expect(changeRequest).toMatch(/red peppers, kiwi, oranges, strawberries, or broccoli/);
    else expect(changeRequest).toBe(preference);
    expect(changeRequest).not.toMatch(/mg\/dL|0[,.][248]/i);
    await expect(page.getByRole("heading", { name: "Synthetic meal plan" })).toBeVisible();
  });
}

test("invalid and unsupported PDFs show what the user should do", async ({ page, account }) => {
  await openAssistant(page, account);
  const input = page.getByLabel("Attach a lab report PDF");
  const message = page.getByRole("textbox", { name: "Message" });

  await input.setInputFiles({ name: "synthetic.pdf", mimeType: "application/pdf", buffer: Buffer.from("not a PDF") });
  await expect(page.getByText("This file is not a PDF. Choose a file ending in .pdf.")).toBeVisible();

  async function sendWith(buffer, text) {
    await page.getByLabel("Attach a lab report PDF").setInputFiles({ name: "synthetic.pdf", mimeType: "", buffer });
    await message.fill(text);
    const response = page.waitForResponse((result) => result.request().method() === "POST" && result.url().endsWith("/messages"));
    await message.press("Enter");
    return (await response).status();
  }
  expect(await sendWith(syntheticPdf({ pageItems: [tableItems([["Test Adı", "Sonuç"], ["Hemogram", ""]])] }), "Unsupported")).toBe(422);
  await expect(page.getByText(/No supported test with a result was found/)).toBeVisible();
  expect(await sendWith(syntheticPdf({ pages: 11 }), "Too long")).toBe(422);
  await expect(page.getByText("The PDF has more than 10 pages. Attach only the pages with your results.")).toBeVisible();
  await page.reload();
  await expect(page.getByText("Ask your first question.")).toBeVisible();
});
