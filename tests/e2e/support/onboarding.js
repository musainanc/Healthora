import { expect } from "@playwright/test";

// Sign-up steps 2 and 3: body details, then the weight goal. Values are synthetic.
export async function completeOnboarding(page, {
  birthDate = "2000-02-29", sex = "Female", heightCm = "172.55", weightKg = "64",
  activity = /Moderately active/, goal = /Maintain weight/, targetWeightKg,
} = {}) {
  await expect(page.getByRole("heading", { name: "Complete your health profile" })).toBeVisible();
  await page.getByLabel("Date of birth").fill(birthDate);
  await page.getByRole("radio", { name: sex, exact: true }).check();
  await page.getByLabel("Height (cm)", { exact: true }).fill(heightCm);
  await page.getByLabel("Weight (kg)", { exact: true }).fill(weightKg);
  await page.getByRole("radio", { name: activity }).check();
  await page.getByRole("button", { name: "Continue" }).click();
  await expect(page.getByRole("heading", { name: "What is your goal?" })).toBeVisible();
  await page.getByRole("radio", { name: goal }).check();
  if (targetWeightKg) await page.getByLabel("Target weight (kg)").fill(targetWeightKg);
  await page.getByRole("button", { name: "Get started" }).click();
}

export async function openAccountMenu(page) {
  await page.getByRole("button", { name: /^Open the account menu for / }).click();
}

export async function logOut(page) {
  await openAccountMenu(page);
  await page.getByRole("button", { name: "Log Out", exact: true }).click();
}

export async function openProfileDialog(page) {
  await openAccountMenu(page);
  await page.getByRole("button", { name: "Edit profile" }).click();
  return page.getByRole("dialog", { name: "Edit profile" });
}
