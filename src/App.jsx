import { useEffect, useState } from "react";
import Login from "./components/auth/Login";
import Register from "./components/auth/Register";
import Dashboard from "./components/Dashboard";
import { auth, logoutUser, onAuthStateChanged } from "./services/firebase";

export default function App() {
  const [activeTab, setActiveTab] = useState("login");
  const [authenticatedUser, setAuthenticatedUser] = useState(null);
  const [isCheckingAuth, setIsCheckingAuth] = useState(true);

  useEffect(() => {
    return onAuthStateChanged(auth, (user) => {
      setAuthenticatedUser(user);
      setIsCheckingAuth(false);
    });
  }, []);

  const handleLogout = async () => {
    await logoutUser();
    setActiveTab("login");
  };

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