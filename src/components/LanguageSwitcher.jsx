import { useId } from "react";
import { useTranslation } from "react-i18next";
import "./language-switcher.css";

export default function LanguageSwitcher() {
  const id = useId();
  const { t, i18n } = useTranslation();

  return (
    <div className="language-switcher">
      <label htmlFor={id}>{t("common.language")}</label>
      <select
        id={id}
        value={i18n.resolvedLanguage}
        onChange={(event) => i18n.changeLanguage(event.target.value)}
      >
        <option value="tr" lang="tr">Türkçe</option>
        <option value="en" lang="en">English</option>
      </select>
    </div>
  );
}
