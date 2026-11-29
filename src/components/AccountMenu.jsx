import { useEffect, useId, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { normalizeLanguage } from "../services/i18n";
import DashboardIcon from "./DashboardIcon";

const languages = [["tr", "shell.languageTurkish"], ["en", "shell.languageEnglish"]];

// The profile button opens a small panel with profile editing, the language choice and sign-out.
export default function AccountMenu({ userName, onEditProfile, editDisabled, onLogout, isLoggingOut, logoutError }) {
  const { t, i18n } = useTranslation();
  const [open, setOpen] = useState(false);
  const panelId = useId();
  const languageId = useId();
  const root = useRef(null);
  const trigger = useRef(null);
  const language = normalizeLanguage(i18n.resolvedLanguage) ?? "tr";
  const initial = userName.slice(0, 1).toLocaleUpperCase(language === "en" ? "en-US" : "tr-TR");

  useEffect(() => {
    if (!open) return;
    function closeOnOutside(event) {
      if (!root.current?.contains(event.target)) setOpen(false);
    }
    function closeOnEscape(event) {
      if (event.key !== "Escape") return;
      setOpen(false);
      trigger.current?.focus();
    }
    document.addEventListener("pointerdown", closeOnOutside);
    document.addEventListener("keydown", closeOnEscape);
    return () => {
      document.removeEventListener("pointerdown", closeOnOutside);
      document.removeEventListener("keydown", closeOnEscape);
    };
  }, [open]);

  // A failed sign-out keeps the panel open so its error stays visible.
  const visible = open || Boolean(logoutError);

  return (
    <div className="account-menu" ref={root}>
      <button ref={trigger} type="button" className="account-trigger" aria-expanded={visible} aria-controls={panelId}
        aria-label={t("shell.openAccountMenu", { name: userName })} onClick={() => setOpen((value) => !value)}>
        <span className="account-avatar" aria-hidden="true">{initial}</span>
        <span className="account-name" aria-hidden="true">{userName}</span>
        <DashboardIcon name="chevron-down" className="account-chevron" />
      </button>
      <div id={panelId} className="account-panel" hidden={!visible}>
        <div className="account-panel-header">
          <span className="account-avatar account-avatar-lg" aria-hidden="true">{initial}</span>
          <strong>{userName}</strong>
        </div>
        <button type="button" className="account-item" disabled={editDisabled} onClick={() => {
          setOpen(false);
          onEditProfile?.();
        }}>
          <span className="account-item-icon"><DashboardIcon name="user" /></span>
          <span className="account-item-label">{t("shell.editProfile")}</span>
          <DashboardIcon name="chevron-right" className="account-item-arrow" />
        </button>
        <div className="account-item account-item-static" role="group" aria-labelledby={languageId}>
          <span className="account-item-icon account-item-icon-gray"><DashboardIcon name="globe" /></span>
          <span id={languageId} className="account-item-label">{t("common.language")}</span>
          <span className="account-language">
            {languages.map(([code, label]) => (
              <button key={code} type="button" lang={code} aria-pressed={language === code}
                onClick={() => i18n.changeLanguage(code)}>
                <span aria-hidden="true">{code.toUpperCase()}</span>
                <span className="hl-sr-only">{t(label)}</span>
              </button>
            ))}
          </span>
        </div>
        <div className="account-divider" />
        {logoutError && <p className="status-alert error account-error" role="alert">{t(logoutError)}</p>}
        <button type="button" className="account-item account-item-danger" onClick={onLogout} disabled={isLoggingOut}>
          <span className="account-item-icon"><DashboardIcon name="logout" /></span>
          <span className="account-item-label">{t(isLoggingOut ? "common.loggingOut" : "common.logout")}</span>
        </button>
      </div>
    </div>
  );
}
