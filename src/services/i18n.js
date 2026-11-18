import { createInstance } from "i18next";
import { initReactI18next } from "react-i18next";
import tr from "./translations.tr.js";
import en from "./translations.en.js";

export const languageStorageKey = "healthora.language";
export const supportedLanguages = ["tr", "en"];

export function normalizeLanguage(language) {
  if (typeof language !== "string") return null;
  const base = language.trim().toLowerCase().split(/[-_]/)[0];
  return supportedLanguages.includes(base) ? base : null;
}

export function resolveLanguage(storedLanguage, browserLanguages = []) {
  return normalizeLanguage(storedLanguage)
    || browserLanguages.map(normalizeLanguage).find(Boolean)
    || "tr";
}

export function getLocale(language) {
  return normalizeLanguage(language) === "en" ? "en-US" : "tr-TR";
}

function detectLanguage() {
  let storedLanguage;
  try {
    storedLanguage = globalThis.localStorage?.getItem(languageStorageKey);
  } catch {
    // Private browsing or blocked storage must not prevent the UI from loading.
  }
  const browserLanguages = globalThis.navigator?.languages
    || [globalThis.navigator?.language];
  return resolveLanguage(storedLanguage, browserLanguages);
}

const i18n = createInstance();
const translations = { tr, en };

i18n.use(initReactI18next).init({
  resources: { tr: { translation: tr }, en: { translation: en } },
  lng: detectLanguage(),
  supportedLngs: supportedLanguages,
  fallbackLng: "tr",
  initAsync: false,
  interpolation: { escapeValue: false },
  returnNull: false,
  returnEmptyString: false,
  parseMissingKeyHandler: () => translations[normalizeLanguage(i18n.resolvedLanguage) || "tr"].common.unavailable,
});

function setDocumentLanguage(language) {
  if (globalThis.document) document.documentElement.lang = normalizeLanguage(language) || "tr";
}

setDocumentLanguage(i18n.resolvedLanguage);
i18n.on("languageChanged", (language) => {
  const supportedLanguage = normalizeLanguage(language) || "tr";
  setDocumentLanguage(supportedLanguage);
  try {
    globalThis.localStorage?.setItem(languageStorageKey, supportedLanguage);
  } catch {
    // Keep the in-memory preference usable when persistence is unavailable.
  }
});

export default i18n;
