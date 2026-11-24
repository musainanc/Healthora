import { expect } from "@playwright/test";
import { syntheticPdf, tableItems } from "../../backend/test/helpers/pdf-fixture.js";
import { test } from "./support/fixtures.js";
import { fixtureToken, fixtureUid } from "./support/identity.js";

// Every PDF here is generated during the test from invented values. No real report is used.
const tablePdf = () => syntheticPdf({ pageItems: [tableItems([
  ["No", "Test Adı", "Sonuç", "Birim", "Referans"],
  ["1", "HEMOGLOBİN (HGB)", "13,5", "g/dL", "12,0 - 17,5"],
  ["2", "AÇLIK KAN ŞEKERİ", "95", "mg/dL", "70 - 100"],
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
  await page.getByRole("link", { name: "AI Assistant" }).click();
  return headers;
}

test("a table-layout PDF without a MIME type is explained and the text reloads from history", async ({ page, account }) => {
  const headers = await openAssistant(page, account);
  await expect(page.getByText("Start a conversation to ask a nutrition or wellness question.")).toBeVisible();

  const upload = page.waitForResponse((response) => response.url().endsWith("/pdf-insights"));
  await page.getByLabel("Upload a blood test PDF").setInputFiles({
    name: "synthetic-report.pdf", mimeType: "", buffer: tablePdf(),
  });
  const response = await upload;
  expect(response.status()).toBe(201);
  expect(new URL(response.url()).pathname).toMatch(/^\/api\/v1\/ai\/conversations\/\d+\/pdf-insights$/);
  const request = response.request();
  expect(request.headers()["content-type"]).toMatch(/^multipart\/form-data/);
  expect(request.postDataBuffer().toString("latin1")).toContain("Content-Type: application/pdf");
  expect(request.postDataBuffer().toString("latin1")).not.toContain("synthetic-report.pdf");

  await expect(page.getByText("The PDF was analysed. The explanation is in the conversation.")).toBeVisible();
  await expect(page.getByRole("button", { name: "Blood test PDF", exact: true })).toBeVisible();
  const messages = page.locator(".assistant-messages > li");
  await expect(messages).toHaveText([
    "PDF uploaded",
    /Carrying oxygen is one of the roles of hemoglobin[\s\S]*Glucose is a sugar[\s\S]*does not replace professional medical advice/,
  ]);

  await page.reload();
  await expect(page.getByText(/Carrying oxygen is one of the roles of hemoglobin/)).toBeVisible();
  await expect(page.getByText("PDF uploaded")).toHaveCount(0);
  const { conversations } = await (await page.request.get("/api/v1/ai/conversations", { headers })).json();
  const history = await (await page.request.get(
    "/api/v1/ai/conversations/" + conversations[0].id + "/messages", { headers })).json();
  expect(history.messages.map(({ role }) => role)).toEqual(["assistant"]);
  expect(JSON.stringify(history)).not.toMatch(/13,5|95 mg|HEMOGLOBİN|AÇLIK/);
});

test("invalid and unsupported PDFs show what the user should do", async ({ page, account }) => {
  await openAssistant(page, account);
  await page.getByRole("button", { name: "New conversation" }).click();
  await expect(page.getByText("Ask your first question.")).toBeVisible();
  const input = page.getByLabel("Upload a blood test PDF");

  await input.setInputFiles({ name: "synthetic.pdf", mimeType: "application/pdf", buffer: Buffer.from("not a PDF") });
  await expect(page.getByText("This file is not a PDF. Choose a file ending in .pdf.")).toBeVisible();

  const rejected = page.waitForResponse((response) => response.url().endsWith("/pdf-insights"));
  await input.setInputFiles({
    name: "synthetic.pdf", mimeType: "application/pdf",
    buffer: syntheticPdf({ pageItems: [tableItems([["Test Adı", "Sonuç"], ["Hemogram", ""]])] }),
  });
  expect((await rejected).status()).toBe(422);
  await expect(page.getByText(/No supported test with a result was found/)).toBeVisible();

  const tooManyPages = page.waitForResponse((response) => response.url().endsWith("/pdf-insights"));
  await input.setInputFiles({ name: "synthetic.pdf", mimeType: "", buffer: syntheticPdf({ pages: 11 }) });
  expect((await tooManyPages).status()).toBe(422);
  await expect(page.getByText("The PDF has more than 10 pages. Upload only the pages with your results.")).toBeVisible();
  await expect(page.locator(".assistant-messages > li")).toHaveCount(0);
});
