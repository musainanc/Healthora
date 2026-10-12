import React, { useState } from "react";
import "./auth.css";
import { loginWithEmail } from "../../services/firebase";

export default function Login({ onSwitchToRegister, onAuthSuccess }) {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [errors, setErrors] = useState({});
  const [isLoading, setIsLoading] = useState(false);
  const [serverError, setServerError] = useState("");

  const validateForm = () => {
    const errs = {};
    if (!email.trim()) {
      errs.email = "E-posta adresi gereklidir.";
    } else if (!/\S+@\S+\.\S+/.test(email)) {
      errs.email = "Lütfen geçerli bir e-posta adresi girin.";
    }

    if (!password) {
      errs.password = "Şifre gereklidir.";
    }
    setErrors(errs);
    return Object.keys(errs).length === 0;
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setServerError("");

    if (!validateForm()) return;

    setIsLoading(true);
    try {
      const userCredential = await loginWithEmail(email, password);
      if (onAuthSuccess) {
        onAuthSuccess(userCredential.user);
      }
    } catch (err) {
      if (err.code === "auth/invalid-credential" || err.code === "auth/user-not-found" || err.code === "auth/wrong-password") {
        setServerError("E-posta adresi veya şifre hatalı.");
      } else if (err.code === "auth/invalid-api-key") {
        setServerError("Demo Modu: Form doğrulaması başarılı.");
      } else {
        setServerError(err.message || "Giriş yapılırken bir hata oluştu.");
      }
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="auth-page-container">
      <div className="auth-card">
        <div className="auth-header">
          <div className="brand-badge">Healthora</div>
          <h1 className="auth-title">Tekrar Hoş Geldiniz</h1>
          <p className="auth-subtitle">Kişisel sağlık ve beslenme takip panelinize erişin</p>
        </div>

        {serverError && <div className="status-alert error">{serverError}</div>}

        <form className="auth-form" onSubmit={handleSubmit} noValidate>
          <div className="form-group">
            <label className="form-label" htmlFor="email-input">E-posta</label>
            <input
              id="email-input"
              type="email"
              className={`form-input ${errors.email ? "has-error" : ""}`}
              placeholder="ornek@healthora.com"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              disabled={isLoading}
            />
            {errors.email && <span className="error-message">{errors.email}</span>}
          </div>

          <div className="form-group">
            <label className="form-label" htmlFor="password-input">Şifre</label>
            <input
              id="password-input"
              type="password"
              className={`form-input ${errors.password ? "has-error" : ""}`}
              placeholder="••••••••"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              disabled={isLoading}
            />
            {errors.password && <span className="error-message">{errors.password}</span>}
          </div>

          <button type="submit" className="auth-submit-btn" disabled={isLoading}>
            {isLoading ? "Giriş Yapılıyor..." : "Giriş Yap"}
          </button>
        </form>

        <div className="auth-footer">
          Hesabınız yok mu?
          <button type="button" className="switch-btn" onClick={onSwitchToRegister}>
            Kayıt Olun
          </button>
        </div>
      </div>
    </div>
  );
}
