import { useEffect, useState } from "react";
import { Trans, useTranslation } from "react-i18next";
import LoadingScreen from "./components/LoadingScreen";
import AccountSession from "./components/auth/AccountSession";
import AuthLayout from "./components/auth/AuthLayout";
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
    return <LoadingScreen message={t("auth.checkingSession")} />;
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
      <AuthLayout>
        <div className="auth-header">
          <h1 className="auth-title">{t("setup.title")}</h1>
        </div>
        <div className="auth-setup">
          <p><Trans i18nKey="setup.instructions" components={{ example: <code />, local: <code /> }} /></p>
          {missingFirebaseConfig.length > 0 && (
            <p role="alert" className="status-alert error">{t("setup.missing", { fields: missingFirebaseConfig.join(", ") })}</p>
          )}
          {firebaseSetupError && <p role="alert" className="status-alert error">{t("setup.invalid")}</p>}
          <p><Trans i18nKey="setup.restart" components={{ command: <code /> }} /></p>
          <button type="button" className="hl-btn hl-btn-secondary" onClick={() => setActiveScreen("welcome")}>
            {t("common.backHome")}
          </button>
        </div>
      </AuthLayout>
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
