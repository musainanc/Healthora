import { useState } from "react";
import "./auth.css";
import { registerWithEmail } from "../../services/firebase";

export default function Register({ onSwitchToLogin, onAuthSuccess }) {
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
      formErrors.email = "E-posta adresi gereklidir.";
    } else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmedEmail)) {
      formErrors.email = "Lütfen geçerli bir e-posta adresi girin.";
    }

    if (!password) {
      formErrors.password = "Şifre gereklidir.";
    } else if (password.length < 8) {
      formErrors.password = "Şifre en az 8 karakter uzunluğunda olmalıdır.";
    } else if (!/(?=.*[a-z])(?=.*[A-Z])(?=.*\d)/.test(password)) {
      formErrors.password =
        "Şifre en az bir büyük harf, bir küçük harf ve bir rakam içermelidir.";
    }

    if (password !== confirmPassword) {
      formErrors.confirmPassword = "Şifreler eşleşmiyor.";
    }

    setErrors(formErrors);
    if (Object.keys(formErrors).length > 0) return;

    setIsLoading(true);

    try {
      const userCredential = await registerWithEmail(trimmedEmail, password);
      setStatus({ type: "success", message: "Hesabınız oluşturuldu." });
      onAuthSuccess?.(userCredential.user);
    } catch (error) {
      setStatus({
        type: "error",
        message:
          error.code === "auth/email-already-in-use"
            ? "Bu e-posta adresi zaten kullanımda."
            : "Hesap oluşturulamadı. Lütfen tekrar deneyin.",
      });
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="auth-page-container">
      <div className="auth-card">
        <div className="auth-header">
          <div className="brand-badge">Healthora</div>
          <h1 className="auth-title">Hesap Oluşturun</h1>
          <p className="auth-subtitle">
            Veriye dayalı sağlıklı yaşam yolculuğunuza adım atın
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
            <label className="form-label" htmlFor="register-email">
              E-posta
            </label>
            <input
              id="register-email"
              type="email"
              autoComplete="email"
              className={`form-input ${errors.email ? "has-error" : ""}`}
              placeholder="adiniz@healthora.com"
              value={email}
              onChange={(event) => setEmail(event.target.value)}
              disabled={isLoading}
            />
            {errors.email && (
              <span className="error-message">{errors.email}</span>
            )}
          </div>

          <div className="form-group">
            <label className="form-label" htmlFor="register-password">
              Şifre
            </label>
            <input
              id="register-password"
              type={passwordInputType}
              autoComplete="new-password"
              className={`form-input ${errors.password ? "has-error" : ""}`}
              placeholder="En az 8 karakter (Büyük, küçük harf ve rakam)"
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              disabled={isLoading}
            />
            {errors.password && (
              <span className="error-message">{errors.password}</span>
            )}
          </div>

          <div className="form-group">
            <label className="form-label" htmlFor="register-confirm">
              Şifre Tekrarı
            </label>
            <input
              id="register-confirm"
              type={passwordInputType}
              autoComplete="new-password"
              className={`form-input ${errors.confirmPassword ? "has-error" : ""}`}
              placeholder="Şifrenizi tekrar girin"
              value={confirmPassword}
              onChange={(event) => setConfirmPassword(event.target.value)}
              disabled={isLoading}
            />
            {errors.confirmPassword && (
              <span className="error-message">{errors.confirmPassword}</span>
            )}
          </div>

          <button
            type="button"
            className="switch-btn"
            onClick={() => setShowPasswords((visible) => !visible)}
          >
            {showPasswords ? "Şifreleri gizle" : "Şifreleri göster"}
          </button>

          <button type="submit" className="auth-submit-btn" disabled={isLoading}>
            {isLoading ? "Hesap Oluşturuluyor..." : "Kayıt Ol"}
          </button>
        </form>

        <div className="auth-footer">
          Zaten hesabınız var mı?
          <button
            type="button"
            className="switch-btn"
            onClick={onSwitchToLogin}
            disabled={isLoading}
          >
            Giriş Yapın
          </button>
        </div>
      </div>
    </div>
  );
}