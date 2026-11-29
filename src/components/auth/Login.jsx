import { useState } from "react";
import { useTranslation } from "react-i18next";
import { getAuthErrorKey } from "../../services/authMessages";
import { isEmailFormat } from "../../services/credentialFormat";
import AuthLayout from "./AuthLayout";
import PasswordInput from "./PasswordInput";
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

  if (!isEmailFormat(trimmedEmail)) {
    return "validation.emailInvalid";
  }

  return "";
}

export default function Login({ onSwitchToRegister, onAuthSuccess }) {
  const { t } = useTranslation();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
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
    <AuthLayout>
      <div className="auth-header">
        <h1 className="auth-title">{t("auth.loginTitle")}</h1>
        <p className="auth-subtitle">{t("auth.loginSubtitle")}</p>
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
          <div className="auth-label-row">
            <label className="form-label" htmlFor="password-input">
              {t("common.password")}
            </label>
            <button
              type="button"
              className="hl-link-btn auth-forgot"
              onClick={handlePasswordReset}
              disabled={isBusy}
            >
              {t(pendingAction === "reset" ? "auth.sending" : "auth.forgotPassword")}
            </button>
          </div>
          <PasswordInput
            id="password-input"
            autoComplete="current-password"
            error={errors.password}
            value={password}
            onChange={(event) => setPassword(event.target.value)}
            disabled={isBusy}
          />
          {errors.password && (
            <span id="password-input-error" className="error-message">{t(errors.password)}</span>
          )}
        </div>

        <button type="submit" className="hl-btn hl-btn-primary hl-btn-lg hl-btn-block" disabled={isBusy}>
          {t(pendingAction === "login" ? "auth.loggingIn" : "auth.login")}
        </button>
      </form>

      <p className="auth-footer">
        {t("auth.noAccount")}{" "}
        <button
          type="button"
          className="hl-link-btn"
          onClick={onSwitchToRegister}
          disabled={isBusy}
        >
          {t("auth.registerLink")}
        </button>
      </p>
    </AuthLayout>
  );
}
