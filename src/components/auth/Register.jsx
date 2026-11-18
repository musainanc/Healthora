import { useState } from "react";
import PasswordInput from "./PasswordInput";
import "./auth.css";
import { registerWithEmail, saveDisplayName } from "../../services/firebase";

export default function Register({ user, onSwitchToLogin, onAuthSuccess, onLogout }) {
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
      formErrors.displayName = "Görünen ad gereklidir.";
    }

    if (!user) {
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
      setStatus({ type: "success", message: "Görünen adınız kaydedildi." });
      onAuthSuccess?.(account);
    } catch (error) {
      let message = "Hesap oluşturulamadı. Lütfen tekrar deneyin.";
      if (account) {
        message = "Görünen ad kaydedilemedi. Lütfen tekrar deneyin.";
      } else if (error.code === "auth/email-already-in-use") {
        message = "Bu e-posta adresi zaten kullanımda.";
      }

      setStatus({ type: "error", message });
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
        message: "Çıkış yapılamadı. Lütfen tekrar deneyin.",
      });
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="auth-page-container">
      <main className="auth-card">
        <div className="auth-header">
          <div className="brand-badge">Healthora</div>
          <h1 className="auth-title">{user ? "Görünen Adınızı Belirleyin" : "Hesap Oluşturun"}</h1>
          <p className="auth-subtitle">
            {user ? "Sağlık panelinizde kullanılacak adı girin." : "Sağlık ve beslenme takip panelinize erişin."}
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
            <label className="form-label" htmlFor="register-display-name">
              Görünen Ad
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
              <span id="register-display-name-error" className="error-message">{errors.displayName}</span>
            )}
          </div>

          {!user && (
            <>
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
                  <span id="register-password-error" className="error-message">{errors.password}</span>
                ) : (
                  <span id="register-password-hint" className="form-hint">
                    En az 8 karakter, bir büyük harf, bir küçük harf ve bir rakam kullanın.
                  </span>
                )}
              </div>

              <div className="form-group">
                <label className="form-label" htmlFor="register-confirm">
                  Şifre Tekrarı
                </label>
                <PasswordInput
                  id="register-confirm"
                  autoComplete="new-password"
                  error={errors.confirmPassword}
                  visibilityLabel="Şifre tekrarını"
                  value={confirmPassword}
                  onChange={(event) => setConfirmPassword(event.target.value)}
                  disabled={isLoading}
                />
                {errors.confirmPassword && (
                  <span id="register-confirm-error" className="error-message">{errors.confirmPassword}</span>
                )}
              </div>
            </>
          )}

          <button type="submit" className="auth-submit-btn" disabled={isLoading}>
            {isLoading ? "Kaydediliyor…" : user ? "Görünen Adı Kaydet" : "Kayıt Ol"}
          </button>
        </form>

        <div className="auth-footer">
          {!user && "Zaten hesabınız var mı?"}
          <button
            type="button"
            className="switch-btn"
            onClick={user ? handleLogout : onSwitchToLogin}
            disabled={isLoading}
          >
            {user ? "Çıkış Yap" : "Giriş Yapın"}
          </button>
        </div>
      </main>
    </div>
  );
}
