import { useTranslation } from "react-i18next";
import LanguageSwitcher from "../LanguageSwitcher";
import "./auth.css";

export default function Welcome({ onLogin, onRegister }) {
  const { t } = useTranslation();
  return (
    <div className="auth-page-container">
      <main className="auth-card welcome-card">
        <div className="auth-language-toolbar"><LanguageSwitcher /></div>
        <div className="brand-badge">Healthora</div>
        <h1 className="auth-title">{t("welcome.title")}</h1>
        <p className="auth-subtitle">
          {t("welcome.subtitle")}
        </p>
        <div className="welcome-actions">
          <button type="button" className="auth-submit-btn" onClick={onRegister}>
            {t("welcome.createAccount")}
          </button>
          <button type="button" className="auth-secondary-btn" onClick={onLogin}>
            {t("auth.login")}
          </button>
        </div>
      </main>
    </div>
  );
}
