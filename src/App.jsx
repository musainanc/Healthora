import { useEffect, useState } from "react";
import { Trans, useTranslation } from "react-i18next";
import LanguageSwitcher from "./components/LanguageSwitcher";
import AccountSession from "./components/auth/AccountSession";
import Login from "./components/auth/Login";
import Register from "./components/auth/Register";
import Welcome from "./components/auth/Welcome";
import { auth, firebaseSetupError, missingFirebaseConfig, logoutUser, onAuthStateChanged } from "./services/firebase";
import { endViewSession, viewSessionFor } from "./services/viewSession";

export default function App() {
  const { t } = useTranslation();
  const [activeScreen, setActiveScreen] = useState("welcome");
  const [session, setSession] = useState(undefined);

  useEffect(() => {
    if (!auth) return;
    return onAuthStateChanged(auth, (user) => {
      if (!user) endViewSession();
      setSession(user ? { user, displayName: user.displayName?.trim(), viewSession: viewSessionFor(user.uid) } : null);
    });
  }, []);

  const handleLogout = async () => {
    await logoutUser();
    // The next sign-in starts on the overview, including after Back returns to an earlier view.
    const { pathname, search } = window.location;
    window.history.replaceState(window.history.state, "", pathname + search);
    setActiveScreen("login");
  };

  const handleProfileSaved = (user) => {
    setSession((current) => current?.user.uid === user.uid
      ? { ...current, user, displayName: user.displayName?.trim() }
      : current);
  };

  if (auth && session === undefined) {
    return (
      <div className="auth-page-container">
        <main className="auth-card">
          <div className="auth-language-toolbar"><LanguageSwitcher /></div>
          <p role="status">{t("auth.checkingSession")}</p>
        </main>
      </div>
    );
  }

  if (session?.displayName) {
    return <AccountSession key={session.user.uid} user={session.user} viewSession={session.viewSession} onLogout={handleLogout} />;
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
          <div className="auth-language-toolbar"><LanguageSwitcher /></div>
          <div className="brand-badge">Healthora</div>
          <h1 className="auth-title">{t("setup.title")}</h1>
          <p><Trans i18nKey="setup.instructions" components={{ example: <code />, local: <code /> }} /></p>
          {missingFirebaseConfig.length > 0 && (
            <p role="alert">{t("setup.missing", { fields: missingFirebaseConfig.join(", ") })}</p>
          )}
          {firebaseSetupError && <p role="alert">{t("setup.invalid")}</p>}
          <p><Trans i18nKey="setup.restart" components={{ command: <code /> }} /></p>
          <button type="button" className="switch-btn" onClick={() => setActiveScreen("welcome")}>
            {t("common.backHome")}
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
