import { useEffect, useState } from "react";
import { Trans, useTranslation } from "react-i18next";
import Login from "./components/auth/Login";
import Register from "./components/auth/Register";
import Dashboard from "./components/Dashboard";
import LanguageSwitcher from "./components/LanguageSwitcher";
import { auth, firebaseSetupError, missingFirebaseConfig, logoutUser, onAuthStateChanged } from "./services/firebase";

export default function App() {
  const { t } = useTranslation();
  const [activeTab, setActiveTab] = useState("login");
  const [authenticatedUser, setAuthenticatedUser] = useState(null);
  const [isCheckingAuth, setIsCheckingAuth] = useState(true);

  useEffect(() => {
    if (!auth) return;
    return onAuthStateChanged(auth, (user) => {
      setAuthenticatedUser(user);
      setIsCheckingAuth(false);
    });
  }, []);

  const handleLogout = async () => {
    await logoutUser();
    setActiveTab("login");
  };

  if (!auth) {
    return (
      <div className="auth-page-container">
        <main className="auth-card">
          <div className="auth-language-toolbar"><LanguageSwitcher /></div>
          <div className="brand-badge">Healthora</div>
          <h1 className="auth-title">{t("setup.title")}</h1>
          <p><Trans i18nKey="setup.instructions" components={{ example: <code />, local: <code /> }} /></p>
          {missingFirebaseConfig.length > 0 && (
            <p role="alert">{t("setup.missing", { fields: missingFirebaseConfig.join(", ") })}</p>
          )}
          {firebaseSetupError && <p role="alert">{t("setup.invalid")}</p>}
          <p><Trans i18nKey="setup.restart" components={{ command: <code /> }} /></p>
        </main>
      </div>
    );
  }

  if (isCheckingAuth) {
    return (
      <div className="auth-page-container">
        <main className="auth-card">
          <div className="auth-language-toolbar"><LanguageSwitcher /></div>
          <p role="status">{t("auth.checkingSession")}</p>
        </main>
      </div>
    );
  }

  if (authenticatedUser) {
    return <Dashboard user={authenticatedUser} onLogout={handleLogout} />;
  }

  return (
    <div>
      {activeTab === "login" ? (
        <Login onSwitchToRegister={() => setActiveTab("register")} />
      ) : (
        <Register onSwitchToLogin={() => setActiveTab("login")} />
      )}
    </div>
  );
}
