import { useState } from "react";
import { useTranslation } from "react-i18next";
import LanguageSwitcher from "../LanguageSwitcher";
import { getAuthErrorKey } from "../../services/authMessages";
import PasswordInput from "./PasswordInput";
import "./auth.css";
import { registerWithEmail, saveDisplayName } from "../../services/firebase";

export default function Register({ user, onSwitchToLogin, onAuthSuccess, onLogout }) {
  const { t } = useTranslation();
  const [displayName, setDisplayName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [errors, setErrors] = useState({});
  const [isLoading, setIsLoading] = useState(false);
  const [status, setStatus] = useState(null);

  const handleSubmit = async (event) => {
    event.preventDefault();
    if (isLoading) return;

    setStatus(null);

    const formErrors = {};
    if (!displayName.trim()) {
      formErrors.displayName = "auth.displayNameRequired";
    }

    if (!user) {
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
        formErrors.password =
          "validation.passwordStrength";
      }

      if (password !== confirmPassword) {
        formErrors.confirmPassword = "validation.passwordMismatch";
      }
    }

    setErrors(formErrors);
    if (Object.keys(formErrors).length > 0) return;

    setIsLoading(true);

    let account = user;
    try {
      if (!account) {
        const credential = await registerWithEmail(email, password);
        account = credential.user;
        setPassword("");
        setConfirmPassword("");
      }

      await saveDisplayName(account, displayName);
      setStatus({ type: "success", messageKey: "auth.displayNameSaved" });
      onAuthSuccess?.(account);
    } catch (error) {
      const messageKey = account
        ? "auth.displayNameFailed"
        : getAuthErrorKey(error.code, "auth.registerFailed");
      setStatus({ type: "error", messageKey });
    } finally {
      setIsLoading(false);
    }
  };

  const handleLogout = async () => {
    setIsLoading(true);
    setStatus(null);
    try {
      await onLogout();
    } catch {
      setStatus({
        type: "error",
        messageKey: "auth.logoutFailed",
      });
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="auth-page-container">
      <main className="auth-card">
        <div className="auth-language-toolbar"><LanguageSwitcher /></div>
        <div className="auth-header">
          <div className="brand-badge">Healthora</div>
          <h1 className="auth-title">{t(user ? "auth.displayNameTitle" : "auth.registerTitle")}</h1>
          <p className="auth-subtitle">
            {t(user ? "auth.displayNameSubtitle" : "auth.registerSubtitle")}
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
            <label className="form-label" htmlFor="register-display-name">
              {t("auth.displayName")}
            </label>
            <input
              id="register-display-name"
              type="text"
              autoComplete="name"
              className={`form-input ${errors.displayName ? "has-error" : ""}`}
              aria-invalid={Boolean(errors.displayName)}
              aria-describedby={errors.displayName ? "register-display-name-error" : undefined}
              value={displayName}
              onChange={(event) => setDisplayName(event.target.value)}
              disabled={isLoading}
            />
            {errors.displayName && (
              <span id="register-display-name-error" className="error-message">{t(errors.displayName)}</span>
            )}
          </div>

          {!user && (
            <>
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
                <PasswordInput
                  id="register-password"
                  autoComplete="new-password"
                  descriptionId="register-password-hint"
                  error={errors.password}
                  value={password}
                  onChange={(event) => setPassword(event.target.value)}
                  disabled={isLoading}
                />
                {errors.password ? (
                  <span id="register-password-error" className="error-message">{t(errors.password)}</span>
                ) : (
                  <span id="register-password-hint" className="form-hint">
                    {t("auth.passwordRules")}
                  </span>
                )}
              </div>

              <div className="form-group">
                <label className="form-label" htmlFor="register-confirm">
                  {t("auth.confirmPassword")}
                </label>
                <PasswordInput
                  id="register-confirm"
                  autoComplete="new-password"
                  error={errors.confirmPassword}
                  isConfirmation
                  value={confirmPassword}
                  onChange={(event) => setConfirmPassword(event.target.value)}
                  disabled={isLoading}
                />
                {errors.confirmPassword && (
                  <span id="register-confirm-error" className="error-message">{t(errors.confirmPassword)}</span>
                )}
              </div>
            </>
          )}

          <button type="submit" className="auth-submit-btn" disabled={isLoading}>
            {t(isLoading ? "auth.saving" : user ? "auth.saveDisplayName" : "auth.register")}
          </button>
        </form>

        <div className="auth-footer">
          {!user && t("auth.haveAccount")}
          <button
            type="button"
            className="switch-btn"
            onClick={user ? handleLogout : onSwitchToLogin}
            disabled={isLoading}
          >
            {t(user ? "common.logout" : "auth.loginLink")}
          </button>
        </div>
      </main>
    </div>
  );
}
