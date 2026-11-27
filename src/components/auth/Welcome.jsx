import { useTranslation } from "react-i18next";
import AuthLayout from "./AuthLayout";

export default function Welcome({ onLogin, onRegister }) {
  const { t } = useTranslation();
  return (
    <AuthLayout>
      <div className="auth-header">
        <h1 className="auth-title auth-title-hero">{t("welcome.title")}</h1>
        <p className="auth-subtitle">{t("welcome.subtitle")}</p>
      </div>
      <div className="welcome-actions">
        <button type="button" className="hl-btn hl-btn-primary hl-btn-lg" onClick={onRegister}>
          {t("welcome.createAccount")}
        </button>
        <button type="button" className="hl-btn hl-btn-secondary hl-btn-lg" onClick={onLogin}>
          {t("auth.login")}
        </button>
      </div>
    </AuthLayout>
  );
}
