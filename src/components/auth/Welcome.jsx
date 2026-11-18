import "./auth.css";

export default function Welcome({ onLogin, onRegister }) {
  return (
    <div className="auth-page-container">
      <main className="auth-card welcome-card">
        <div className="brand-badge">Healthora</div>
        <h1 className="auth-title">Sağlıklı yaşamına küçük adımlarla başla</h1>
        <p className="auth-subtitle">
          Healthora ile sağlık ölçümlerini ve günlük beslenme özetini tek bir yerde gör.
          Kilo hedefini belirle ve günlük kalori hedefini planla.
        </p>
        <div className="welcome-actions">
          <button type="button" className="auth-submit-btn" onClick={onRegister}>
            Hesap Oluştur
          </button>
          <button type="button" className="auth-secondary-btn" onClick={onLogin}>
            Giriş Yap
          </button>
        </div>
      </main>
    </div>
  );
}
