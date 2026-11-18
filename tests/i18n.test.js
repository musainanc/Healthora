import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import tr from "../src/services/translations.tr.js";
import en from "../src/services/translations.en.js";
import i18n, { getLocale, languageStorageKey, normalizeLanguage, resolveLanguage } from "../src/services/i18n.js";
import { getAuthErrorKey } from "../src/services/authMessages.js";
import { formatDashboardNumber, getTargetCaloriesKcal, goalOptions, strategyOptions, validateWeightGoal } from "../src/services/dashboardGoals.js";

function flatten(resource, prefix = "") {
  return Object.fromEntries(Object.entries(resource).flatMap(([key, value]) => {
    const path = prefix ? `${prefix}.${key}` : key;
    return typeof value === "string" ? [[path, value]] : Object.entries(flatten(value, path));
  }));
}

const resources = { tr: flatten(tr), en: flatten(en) };

test("both languages have the same nonempty keys, interpolation parameters and markup", () => {
  assert.deepEqual(Object.keys(resources.en).sort(), Object.keys(resources.tr).sort());
  for (const key of Object.keys(resources.tr)) {
    const parameters = (text) => [...text.matchAll(/{{\s*([^}]+)\s*}}/g)].map((match) => match[1]).sort();
    const tags = (text) => [...text.matchAll(/<\/?([a-z]+)>/g)].map((match) => match[0]).sort();
    assert.ok(resources.tr[key].trim(), key);
    assert.ok(resources.en[key].trim(), key);
    assert.deepEqual(parameters(resources.tr[key]), parameters(resources.en[key]), key);
    assert.deepEqual(tags(resources.tr[key]), tags(resources.en[key]), key);
    assert.equal(i18n.getFixedT("tr")(key), resources.tr[key], key);
    assert.equal(i18n.getFixedT("en")(key), resources.en[key], key);
  }
});

test("preference priority, browser regional variants and unsupported-language fallback", () => {
  assert.equal(resolveLanguage("en", ["tr-TR"]), "en");
  assert.equal(resolveLanguage("tr", ["en-US"]), "tr");
  assert.equal(resolveLanguage("de", ["fr-FR", "en-GB"]), "en");
  assert.equal(resolveLanguage(null, ["tr-TR"]), "tr");
  assert.equal(resolveLanguage(undefined, ["fr-FR"]), "tr");
  assert.equal(resolveLanguage(undefined), "tr");
  assert.equal(normalizeLanguage(" EN_us "), "en");
  assert.equal(normalizeLanguage(null), null);
  assert.equal(normalizeLanguage("__proto__"), null);
  assert.equal(getLocale("en-GB"), "en-US");
  assert.equal(getLocale("tr-TR"), "tr-TR");
});

test("changing language updates document language and stores only a language preference", async () => {
  const documentDescriptor = Object.getOwnPropertyDescriptor(globalThis, "document");
  const storageDescriptor = Object.getOwnPropertyDescriptor(globalThis, "localStorage");
  const writes = [];
  try {
    Object.defineProperty(globalThis, "document", { configurable: true, value: { documentElement: { lang: "" } } });
    Object.defineProperty(globalThis, "localStorage", { configurable: true, value: { setItem: (...args) => writes.push(args) } });
    await i18n.changeLanguage("en");
    assert.equal(document.documentElement.lang, "en");
    assert.deepEqual(writes.at(-1), [languageStorageKey, "en"]);
    await i18n.changeLanguage("tr");
    assert.equal(document.documentElement.lang, "tr");
    assert.deepEqual(writes.at(-1), [languageStorageKey, "tr"]);
    assert.ok(writes.every(([key]) => key === languageStorageKey));
    Object.defineProperty(globalThis, "localStorage", { configurable: true, get() { throw new Error("Storage blocked"); } });
    await i18n.changeLanguage("en");
    assert.equal(document.documentElement.lang, "en");
    assert.equal(i18n.t("auth.login"), "Log In");
    assert.equal(i18n.t("missing.translation"), en.common.unavailable);
  } finally {
    if (documentDescriptor) Object.defineProperty(globalThis, "document", documentDescriptor);
    else delete globalThis.document;
    if (storageDescriptor) Object.defineProperty(globalThis, "localStorage", storageDescriptor);
    else delete globalThis.localStorage;
  }
});

test("goal validation returns translatable keys and keeps the calculation rules unchanged", () => {
  assert.equal(getTargetCaloriesKcal(2400, "lose", "steady"), 2100);
  assert.equal(getTargetCaloriesKcal(2300, "maintain", "gradual"), 2300);
  assert.equal(getTargetCaloriesKcal(2300, "gain", "gradual"), 2500);
  assert.equal(getTargetCaloriesKcal(NaN, "lose", "steady"), null);
  assert.equal(validateWeightGoal(72, 68.5, "lose"), "");
  assert.equal(validateWeightGoal(72, 75, "gain"), "");
  assert.equal(validateWeightGoal(72, 72, "maintain"), "");
  const errors = [
    validateWeightGoal(0, 68, "lose"), validateWeightGoal(72, NaN, "lose"),
    validateWeightGoal(72, 73, "lose"), validateWeightGoal(72, 71, "gain"),
    validateWeightGoal(72, 71, "maintain"), validateWeightGoal(72, 68, "unknown"),
  ];
  for (const key of errors) {
    assert.ok(resources.tr[key], key);
    assert.ok(resources.en[key], key);
  }
  for (const option of [...goalOptions, ...strategyOptions]) {
    assert.ok(resources.en[option.labelKey]);
    if (option.descriptionKey) assert.ok(resources.en[option.descriptionKey]);
  }
});

test("display formatting changes the locale without changing numeric values", () => {
  assert.equal(formatDashboardNumber(1420, 0, getLocale("tr")), "1.420");
  assert.equal(formatDashboardNumber(1420, 0, getLocale("en")), "1,420");
  assert.equal(formatDashboardNumber(68.5, 1, getLocale("tr")), "68,5");
  assert.equal(formatDashboardNumber(68.5, 1, getLocale("en")), "68.5");
  assert.equal(formatDashboardNumber(NaN), "—");
});

test("Firebase errors use translated known messages or a safe generic fallback", () => {
  const codes = ["auth/invalid-credential", "auth/email-already-in-use", "auth/too-many-requests", "auth/network-request-failed"];
  for (const code of codes) {
    const key = getAuthErrorKey(code, "auth.loginFailed");
    assert.ok(resources.tr[key]);
    assert.ok(resources.en[key]);
  }
  assert.equal(getAuthErrorKey("unknown-service-message", "auth.loginFailed"), "auth.loginFailed");
});

test("literal translation keys referenced by current screens exist in both languages", () => {
  const files = ["App.jsx", "components/Dashboard.jsx", "components/DailySummary.jsx", "components/HealthMetrics.jsx", "components/WeightGoal.jsx", "components/HeightForm.jsx", "components/DashboardCalendar.jsx", "components/LanguageSwitcher.jsx", "components/auth/Login.jsx", "components/auth/Register.jsx", "components/auth/Welcome.jsx", "components/auth/PasswordInput.jsx"];
  for (const file of files) {
    const source = readFileSync(new URL(`../src/${file}`, import.meta.url), "utf8");
    for (const [, key] of source.matchAll(/(?:\bt\(|i18nKey=)["']([\w.]+)["']/g)) {
      assert.ok(resources.tr[key], `${file}: ${key}`);
      assert.ok(resources.en[key], `${file}: ${key}`);
    }
  }
});

test("calendar dates and measurement feedback are available in the active language", () => {
  const english = i18n.getFixedT("en");
  const turkish = i18n.getFixedT("tr");
  assert.equal(english("calendar.recordDate", { date: "November 18, 2026" }), "November 18, 2026, sample record available");
  assert.equal(turkish("validation.currentWeightRange", { min: 20, max: 500 }), "Mevcut kilo için 20–500 kg arasında bir değer girin.");
  assert.equal(english("height.applied"), "Your height was updated for this session.");
});

test("welcome, display-name onboarding and password confirmation controls have bilingual messages", () => {
  const english = i18n.getFixedT("en");
  const turkish = i18n.getFixedT("tr");
  assert.equal(english("welcome.createAccount"), "Create Account");
  assert.equal(turkish("welcome.createAccount"), "Hesap Oluştur");
  assert.equal(english("auth.displayName"), "Display Name");
  assert.equal(turkish("auth.displayNameRequired"), "Görünen ad gereklidir.");
  assert.equal(english("auth.showConfirmationPassword"), "Show password confirmation");
  assert.equal(turkish("auth.hideConfirmationPassword"), "Şifre tekrarını gizle");
});
