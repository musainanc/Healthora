import { useEffect, useState } from "react";
import Login from "./components/auth/Login";
import Register from "./components/auth/Register";
import Welcome from "./components/auth/Welcome";
import Dashboard from "./components/Dashboard";
import { auth, firebaseSetupError, missingFirebaseConfig, logoutUser, onAuthStateChanged } from "./services/firebase";

export default function App() {
  const [activeScreen, setActiveScreen] = useState("welcome");
  const [session, setSession] = useState(undefined);

  useEffect(() => {
    if (!auth) return;
    return onAuthStateChanged(auth, (user) => {
      setSession(user ? { user, displayName: user.displayName?.trim() } : null);
    });
  }, []);

  const handleLogout = async () => {
    await logoutUser();
    setActiveScreen("login");
  };

  const handleProfileSaved = (user) => {
    setSession((current) => current?.user.uid === user.uid
      ? { user, displayName: user.displayName?.trim() }
      : current);
  };

  if (auth && session === undefined) {
    return <p role="status">Oturum kontrol ediliyor…</p>;
  }

  if (session?.displayName) {
    return <Dashboard user={session.user} onLogout={handleLogout} />;
  }

  if (!session && activeScreen === "welcome") {
    return (
      <Welcome
        onLogin={() => setActiveScreen("login")}
        onRegister={() => setActiveScreen("register")}
      />
    );
  }

  if (!auth) {
    return (
      <div className="auth-page-container">
        <main className="auth-card">
          <div className="brand-badge">Healthora</div>
          <h1 className="auth-title">Firebase kurulumu gerekli</h1>
          <p>Firebase web uygulaması ayarlarını proje dizinindeki <code>.env.local</code> dosyasına ekleyin.</p>
          {missingFirebaseConfig.length > 0 && (
            <p role="alert">Eksik ayarlar: {missingFirebaseConfig.join(", ")}</p>
          )}
          {firebaseSetupError && <p role="alert">{firebaseSetupError}</p>}
          <p>Dosyayı kaydettikten sonra geliştirme sunucusunu yeniden başlatın.</p>
          <button type="button" className="switch-btn" onClick={() => setActiveScreen("welcome")}>
            Ana sayfaya dön
          </button>
        </main>
      </div>
    );
  }

  if (session || activeScreen === "register") {
    return (
      <Register
        user={session?.user}
        onSwitchToLogin={() => setActiveScreen("login")}
        onAuthSuccess={handleProfileSaved}
        onLogout={handleLogout}
      />
    );
  }

  return <Login onSwitchToRegister={() => setActiveScreen("register")} />;
}
