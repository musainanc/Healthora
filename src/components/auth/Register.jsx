import { useState } from "react";
import { useTranslation } from "react-i18next";
import LanguageSwitcher from "../LanguageSwitcher";
import { getAuthErrorKey } from "../../services/authMessages";
import "./auth.css";
import { registerWithEmail } from "../../services/firebase";

export default function Register({ onSwitchToLogin, onAuthSuccess }) {
  const { t } = useTranslation();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showPasswords, setShowPasswords] = useState(false);
  const [errors, setErrors] = useState({});
  const [isLoading, setIsLoading] = useState(false);
  const [status, setStatus] = useState(null);

  const passwordInputType = showPasswords ? "text" : "password";

  const handleSubmit = async (event) => {
    event.preventDefault();
    if (isLoading) return;

    setStatus(null);

    const formErrors = {};
    const trimmedEmail = email.trim();

    if (!trimmedEmail) {
      formErrors.email = "validation.emailRequired";
    } else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmedEmail)) {
      formErrors.email = "validation.emailInvalid";
    }

    if (!password) {
      formErrors.password = "validation.passwordRequired";
    } else if (password.length < 8) {
      formErrors.password = "validation.passwordLength";
    } else if (!/(?=.*[a-z])(?=.*[A-Z])(?=.*\d)/.test(password)) {
      formErrors.password = "validation.passwordStrength";
    }

    if (password !== confirmPassword) {
      formErrors.confirmPassword = "validation.passwordMismatch";
    }

    setErrors(formErrors);
    if (Object.keys(formErrors).length > 0) return;

    setIsLoading(true);

    try {
      const userCredential = await registerWithEmail(trimmedEmail, password);
      setStatus({ type: "success", messageKey: "auth.accountCreated" });
      onAuthSuccess?.(userCredential.user);
    } catch (error) {
      setStatus({
        type: "error",
        messageKey: getAuthErrorKey(error.code, "auth.registerFailed"),
      });
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="auth-page-container">
      <div className="auth-card">
        <div className="auth-language-toolbar"><LanguageSwitcher /></div>
        <div className="auth-header">
          <div className="brand-badge">Healthora</div>
          <h1 className="auth-title">{t("auth.registerTitle")}</h1>
          <p className="auth-subtitle">
            {t("auth.registerSubtitle")}
          </p>
        </div>

        {status && (
          <div
            className={`status-alert ${status.type}`}
            role={status.type === "error" ? "alert" : "status"}
          >
            {t(status.messageKey)}
          </div>
        )}

        <form className="auth-form" onSubmit={handleSubmit} noValidate>
          <div className="form-group">
            <label className="form-label" htmlFor="register-email">
              {t("common.email")}
            </label>
            <input
              id="register-email"
              type="email"
              autoComplete="email"
              className={`form-input ${errors.email ? "has-error" : ""}`}
              placeholder={t("auth.registerEmailPlaceholder")}
              value={email}
              onChange={(event) => setEmail(event.target.value)}
              disabled={isLoading}
            />
            {errors.email && (
              <span className="error-message">{t(errors.email)}</span>
            )}
          </div>

          <div className="form-group">
            <label className="form-label" htmlFor="register-password">
              {t("common.password")}
            </label>
            <input
              id="register-password"
              type={passwordInputType}
              autoComplete="new-password"
              aria-describedby="register-password-hint"
              className={`form-input ${errors.password ? "has-error" : ""}`}
              placeholder={t("auth.passwordPlaceholder")}
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              disabled={isLoading}
            />
            <span id="register-password-hint" className="auth-subtitle">
              {t("auth.passwordHint")}
            </span>
            {errors.password && (
              <span className="error-message">{t(errors.password)}</span>
            )}
          </div>

          <div className="form-group">
            <label className="form-label" htmlFor="register-confirm">
              {t("auth.confirmPassword")}
            </label>
            <input
              id="register-confirm"
              type={passwordInputType}
              autoComplete="new-password"
              className={`form-input ${errors.confirmPassword ? "has-error" : ""}`}
              placeholder={t("auth.confirmPlaceholder")}
              value={confirmPassword}
              onChange={(event) => setConfirmPassword(event.target.value)}
              disabled={isLoading}
            />
            {errors.confirmPassword && (
              <span className="error-message">{t(errors.confirmPassword)}</span>
            )}
          </div>

          <button
            type="button"
            className="switch-btn"
            onClick={() => setShowPasswords((visible) => !visible)}
          >
            {t(showPasswords ? "auth.hidePasswords" : "auth.showPasswords")}
          </button>

          <button type="submit" className="auth-submit-btn" disabled={isLoading}>
            {t(isLoading ? "auth.registering" : "auth.register")}
          </button>
        </form>

        <div className="auth-footer">
          {t("auth.haveAccount")}
          <button
            type="button"
            className="switch-btn"
            onClick={onSwitchToLogin}
            disabled={isLoading}
          >
            {t("auth.loginLink")}
          </button>
        </div>
      </div>
    </div>
  );
}
