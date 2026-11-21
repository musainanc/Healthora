import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { apiClient } from "../../services/apiClient.js";
import { withUpdatedMeasurements } from "../../services/dashboardGoals.js";
import { auth } from "../../services/firebase.js";
import Dashboard from "../Dashboard";
import LanguageSwitcher from "../LanguageSwitcher";
import ProfileOnboarding from "./ProfileOnboarding";

function hasRequiredProfile({ profile, onboardingComplete }) {
  return onboardingComplete && Boolean(
    profile?.birthDate && profile.heightCm > 0 && typeof profile.activityLevel === "string" && profile.activityLevel.trim(),
  );
}

function checkProfileResponse(response, userId) {
  if (!response || typeof response.onboardingComplete !== "boolean" || (
    response.onboardingComplete ? response.profile?.userId !== userId : response.profile !== null
  )) {
    throw new Error("Unexpected profile response");
  }
}

export default function AccountSession({ user, onLogout }) {
  const { t } = useTranslation();
  const [account, setAccount] = useState(null);
  const [loadFailed, setLoadFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const [logoutError, setLogoutError] = useState(false);
  const [loggingOut, setLoggingOut] = useState(false);

  useEffect(() => {
    const controller = new AbortController();
    const { signal } = controller;

    async function loadAccount() {
      try {
        if (auth.currentUser !== user) return;
        const { userId } = await apiClient.request("/auth/bootstrap", { method: "POST", signal });
        if (signal.aborted || auth.currentUser !== user) return;
        const { user: appUser } = await apiClient.request("/users/me", { signal });
        if (signal.aborted || auth.currentUser !== user) return;
        if (typeof userId !== "string" || !userId || appUser?.id !== userId || appUser.firebaseUid !== user.uid) {
          throw new Error("Unexpected account response");
        }
        const response = await apiClient.request("/profile", { signal });
        if (signal.aborted || auth.currentUser !== user) return;
        checkProfileResponse(response, userId);
        setAccount({ userId, response });
      } catch {
        if (!signal.aborted && auth.currentUser === user) setLoadFailed(true);
      }
    }

    loadAccount();
    return () => controller.abort();
  }, [attempt, user]);

  const saveProfile = async (fields, signal) => {
    if (auth.currentUser !== user) throw new Error("Session changed");
    // PUT replaces the editable profile, so keep the fields this form does not edit.
    const { goalType, targetWeightKg, dietaryPreferences } = account.response.profile ?? {};
    const response = await apiClient.request("/profile", {
      method: "PUT",
      body: { ...fields, goalType, targetWeightKg, dietaryPreferences },
      signal,
    });
    if (signal.aborted || auth.currentUser !== user) return;
    checkProfileResponse(response, account.userId);
    if (!hasRequiredProfile(response)) throw new Error("The saved profile is incomplete");
    setAccount({ ...account, response });
  };

  const logout = async () => {
    setLoggingOut(true);
    setLogoutError(false);
    try {
      await onLogout();
    } catch {
      setLogoutError(true);
    } finally {
      setLoggingOut(false);
    }
  };

  if (account && hasRequiredProfile(account.response)) {
    const { profile, currentWeightKg } = account.response;
    return <Dashboard user={user} onLogout={onLogout} data={{
      profile: { ...withUpdatedMeasurements(profile, currentWeightKg), weightKg: currentWeightKg },
      profileComplete: true,
    }} />;
  }

  return (
    <div className="auth-page-container">
      <main className="auth-card">
        <div className="auth-language-toolbar"><LanguageSwitcher /></div>
        {account ? (
          <ProfileOnboarding profile={account.response.profile} onSave={saveProfile} disabled={loggingOut} />
        ) : loadFailed ? (
          <>
            <p role="alert" className="status-alert error">{t("onboarding.loadError")}</p>
            <button type="button" className="auth-secondary-btn" disabled={loggingOut} onClick={() => {
              setLoadFailed(false);
              setAttempt((previous) => previous + 1);
            }}>{t("onboarding.retry")}</button>
          </>
        ) : (
          <p role="status">{t("onboarding.loading")}</p>
        )}
        <div className="auth-footer">
          {logoutError && <p role="alert" className="status-alert error">{t("auth.logoutFailed")}</p>}
          <button type="button" className="switch-btn" onClick={logout} disabled={loggingOut}>
            {t(loggingOut ? "common.loggingOut" : "common.logout")}
          </button>
        </div>
      </main>
    </div>
  );
}
