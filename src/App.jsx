import React, { useState } from "react";
import Login from "./components/auth/Login";
import Register from "./components/auth/Register";
import Dashboard from "./components/Dashboard";
import { logoutUser } from "./services/firebase";

function App() {
  // Temporary UI preview: change true to false to restore the login-first flow.
  const [homepagePreview, setHomepagePreview] = useState(true);
  const [activeTab, setActiveTab] = useState("login");
  const [authenticatedUser, setAuthenticatedUser] = useState(null);

  const handleLogout = async () => {
    await logoutUser();
    setAuthenticatedUser(null);
    setActiveTab("login");
  };

  if (homepagePreview) {
    return (
      <Dashboard
        user={{ displayName: "Demo" }}
        onLogout={() => setHomepagePreview(false)}
      />
    );
  }

  if (authenticatedUser) {
    return (
      <Dashboard user={authenticatedUser} onLogout={handleLogout} />
    );
  }

  return (
    <div>
      {activeTab === "login" ? (
        <Login
          onSwitchToRegister={() => setActiveTab("register")}
          onAuthSuccess={(user) => setAuthenticatedUser(user)}
        />
      ) : (
        <Register
          onSwitchToLogin={() => setActiveTab("login")}
          onAuthSuccess={(user) => setAuthenticatedUser(user)}
        />
      )}
    </div>
  );
}

export default App;
