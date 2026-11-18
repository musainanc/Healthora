import { useEffect, useState } from "react";
import Login from "./components/auth/Login";
import Register from "./components/auth/Register";
import Dashboard from "./components/Dashboard";
import { auth, firebaseSetupError, missingFirebaseConfig, logoutUser, onAuthStateChanged } from "./services/firebase";

export default function App() {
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
          <div className="brand-badge">Healthora</div>
          <h1 className="auth-title">Firebase setup required</h1>
          <p>Copy <code>.env.example</code> to <code>.env.local</code> in the project folder and fill in your Firebase web app configuration.</p>
          {missingFirebaseConfig.length > 0 && (
            <p role="alert">Missing configuration: {missingFirebaseConfig.join(", ")}</p>
          )}
          {firebaseSetupError && <p role="alert">{firebaseSetupError}</p>}
          <p>Restart the development server after saving: <code>npm.cmd run dev</code>.</p>
        </main>
      </div>
    );
  }

  if (isCheckingAuth) {
    return <p role="status">Oturum kontrol ediliyor…</p>;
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
