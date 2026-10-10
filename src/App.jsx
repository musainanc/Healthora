import React, { useState } from "react";
import Login from "./components/auth/Login";
import Register from "./components/auth/Register";

function App() {
  const [activeTab, setActiveTab] = useState("login");
  const [authenticatedUser, setAuthenticatedUser] = useState(null);

  if (authenticatedUser) {
    return (
      <div style={{ textAlign: "center", padding: "4rem", fontFamily: "sans-serif" }}>
        <h2>Tebrikler Ege, Oturum Açıldı!</h2>
        <p>Kullanıcı: <strong>{authenticatedUser.email || "Test Kullanıcısı"}</strong></p>
        <button
          onClick={() => setAuthenticatedUser(null)}
          style={{
            padding: "0.75rem 1.5rem",
            background: "#059669",
            color: "#fff",
            border: "none",
            borderRadius: "8px",
            cursor: "pointer"
          }}
        >
          Çıkış Yap
        </button>
      </div>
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