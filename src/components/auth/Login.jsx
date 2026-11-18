import { useState } from "react";
import { useTranslation } from "react-i18next";
import LanguageSwitcher from "../LanguageSwitcher";
import { getAuthErrorKey } from "../../services/authMessages";
import "./auth.css";
import {
  loginWithEmail,
  resetPasswordWithEmail,
} from "../../services/firebase";

const resetConfirmationKey = "auth.resetConfirmation";

function getEmailError(email) {
  const trimmedEmail = email.trim();

  if (!trimmedEmail) {
    return "validation.emailRequired";
  }

  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmedEmail)) {
    return "validation.emailInvalid";
  }

  return "";
}

export default function Login({ onSwitchToRegister, onAuthSuccess }) {
  const { t } = useTranslation();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [errors, setErrors] = useState({});
  const [pendingAction, setPendingAction] = useState(null);
  const [status, setStatus] = useState(null);

  const isBusy = pendingAction !== null;

  const handleSubmit = async (event) => {
    event.preventDefault();
    if (isBusy) return;

    setStatus(null);

    const formErrors = {};
    const emailError = getEmailError(email);

    if (emailError) formErrors.email = emailError;
    if (!password) formErrors.password = "validation.passwordRequired";

    setErrors(formErrors);
    if (Object.keys(formErrors).length > 0) return;

    setPendingAction("login");

    try {
      const userCredential = await loginWithEmail(email, password);
      onAuthSuccess?.(userCredential.user);
    } catch (error) {
      setStatus({
        type: "error",
        messageKey: getAuthErrorKey(error.code, "auth.loginFailed"),
      });
    } finally {
      setPendingAction(null);
    }
  };

  const handlePasswordReset = async () => {
    if (isBusy) return;

    setStatus(null);

    const emailError = getEmailError(email);
    setErrors(emailError ? { email: emailError } : {});
    if (emailError) return;

    setPendingAction("reset");

    try {
      await resetPasswordWithEmail(email);
      setStatus({ type: "success", messageKey: resetConfirmationKey });
    } catch (error) {
      if (error.code === "auth/user-not-found") {
        setStatus({ type: "success", messageKey: resetConfirmationKey });
      } else {
        setStatus({
          type: "error",
          messageKey: getAuthErrorKey(error.code, "auth.resetFailed"),
        });
      }
    } finally {
      setPendingAction(null);
    }
  };

  return (
    <div className="auth-page-container">
      <div className="auth-card">
        <div className="auth-language-toolbar"><LanguageSwitcher /></div>
        <div className="auth-header">
          <div className="brand-badge">Healthora</div>
          <h1 className="auth-title">{t("auth.loginTitle")}</h1>
          <p className="auth-subtitle">
            {t("auth.loginSubtitle")}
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
            <label className="form-label" htmlFor="email-input">
              {t("common.email")}
            </label>
            <input
              id="email-input"
              type="email"
              autoComplete="email"
              className={`form-input ${errors.email ? "has-error" : ""}`}
              placeholder={t("auth.emailPlaceholder")}
              value={email}
              onChange={(event) => setEmail(event.target.value)}
              disabled={isBusy}
            />
            {errors.email && (
              <span className="error-message">{t(errors.email)}</span>
            )}
          </div>

          <div className="form-group">
            <label className="form-label" htmlFor="password-input">
              {t("common.password")}
            </label>
            <input
              id="password-input"
              type={showPassword ? "text" : "password"}
              autoComplete="current-password"
              className={`form-input ${errors.password ? "has-error" : ""}`}
              placeholder="••••••••"
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              disabled={isBusy}
            />
            {errors.password && (
              <span className="error-message">{t(errors.password)}</span>
            )}
          </div>

          <button
            type="button"
            className="switch-btn"
            onClick={() => setShowPassword((visible) => !visible)}
          >
            {t(showPassword ? "auth.hidePassword" : "auth.showPassword")}
          </button>

          <button type="submit" className="auth-submit-btn" disabled={isBusy}>
            {t(pendingAction === "login" ? "auth.loggingIn" : "auth.login")}
          </button>

          <button
            type="button"
            className="switch-btn"
            onClick={handlePasswordReset}
            disabled={isBusy}
          >
            {t(pendingAction === "reset" ? "auth.sending" : "auth.forgotPassword")}
          </button>
        </form>

        <div className="auth-footer">
          {t("auth.noAccount")}
          <button
            type="button"
            className="switch-btn"
            onClick={onSwitchToRegister}
            disabled={isBusy}
          >
            {t("auth.registerLink")}
          </button>
        </div>
      </div>
    </div>
  );
}
