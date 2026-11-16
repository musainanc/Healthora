import { useState } from "react";
import "./auth.css";
import {
  loginWithEmail,
  resetPasswordWithEmail,
} from "../../services/firebase";

const resetConfirmation =
  "Bu e-posta adresiyle kayıtlı bir hesap varsa şifre sıfırlama bağlantısı gönderildi.";

function getEmailError(email) {
  const trimmedEmail = email.trim();

  if (!trimmedEmail) {
    return "E-posta adresi gereklidir.";
  }

  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmedEmail)) {
    return "Lütfen geçerli bir e-posta adresi girin.";
  }

  return "";
}

export default function Login({ onSwitchToRegister, onAuthSuccess }) {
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
    if (!password) formErrors.password = "Şifre gereklidir.";

    setErrors(formErrors);
    if (Object.keys(formErrors).length > 0) return;

    setPendingAction("login");

    try {
      const userCredential = await loginWithEmail(email, password);
      onAuthSuccess?.(userCredential.user);
    } catch (error) {
      const isInvalidCredential = [
        "auth/invalid-credential",
        "auth/user-not-found",
        "auth/wrong-password",
      ].includes(error.code);

      setStatus({
        type: "error",
        message: isInvalidCredential
          ? "E-posta adresi veya şifre hatalı."
          : "Giriş yapılamadı. Lütfen tekrar deneyin.",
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
      setStatus({ type: "success", message: resetConfirmation });
    } catch (error) {
      if (error.code === "auth/user-not-found") {
        setStatus({ type: "success", message: resetConfirmation });
      } else {
        setStatus({
          type: "error",
          message: "Şifre sıfırlama bağlantısı gönderilemedi. Lütfen tekrar deneyin.",
        });
      }
    } finally {
      setPendingAction(null);
    }
  };

  return (
    <div className="auth-page-container">
      <div className="auth-card">
        <div className="auth-header">
          <div className="brand-badge">Healthora</div>
          <h1 className="auth-title">Tekrar Hoş Geldiniz</h1>
          <p className="auth-subtitle">
            Kişisel sağlık ve beslenme takip panelinize erişin
          </p>
        </div>

        {status && (
          <div
            className={`status-alert ${status.type}`}
            role={status.type === "error" ? "alert" : "status"}
          >
            {status.message}
          </div>
        )}

        <form className="auth-form" onSubmit={handleSubmit} noValidate>
          <div className="form-group">
            <label className="form-label" htmlFor="email-input">
              E-posta
            </label>
            <input
              id="email-input"
              type="email"
              autoComplete="email"
              className={`form-input ${errors.email ? "has-error" : ""}`}
              placeholder="ornek@healthora.com"
              value={email}
              onChange={(event) => setEmail(event.target.value)}
              disabled={isBusy}
            />
            {errors.email && (
              <span className="error-message">{errors.email}</span>
            )}
          </div>

          <div className="form-group">
            <label className="form-label" htmlFor="password-input">
              Şifre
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
              <span className="error-message">{errors.password}</span>
            )}
          </div>

          <button
            type="button"
            className="switch-btn"
            onClick={() => setShowPassword((visible) => !visible)}
          >
            {showPassword ? "Şifreyi gizle" : "Şifreyi göster"}
          </button>

          <button type="submit" className="auth-submit-btn" disabled={isBusy}>
            {pendingAction === "login" ? "Giriş Yapılıyor..." : "Giriş Yap"}
          </button>

          <button
            type="button"
            className="switch-btn"
            onClick={handlePasswordReset}
            disabled={isBusy}
          >
            {pendingAction === "reset" ? "Gönderiliyor..." : "Şifremi unuttum"}
          </button>
        </form>

        <div className="auth-footer">
          Hesabınız yok mu?
          <button
            type="button"
            className="switch-btn"
            onClick={onSwitchToRegister}
            disabled={isBusy}
          >
            Kayıt Olun
          </button>
        </div>
      </div>
    </div>
  );
}