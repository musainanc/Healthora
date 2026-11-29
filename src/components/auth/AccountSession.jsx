import { useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { checkProfileResponse, profileUpdate } from "../../services/accountProfile.js";
import { apiClient } from "../../services/apiClient.js";
import { auth } from "../../services/firebase.js";
import AccountDashboard from "../AccountDashboard";
import LoadingScreen from "../LoadingScreen";
import AuthLayout from "./AuthLayout";
import ProfileOnboarding from "./ProfileOnboarding";

function hasRequiredProfile({ profile, onboardingComplete }) {
  return onboardingComplete && Boolean(
    profile?.birthDate && profile.heightCm > 0 && typeof profile.activityLevel === "string" && profile.activityLevel.trim(),
  );
}

export default function AccountSession({ user, viewSession, onLogout }) {
  const { t } = useTranslation();
  const [account, setAccount] = useState(null);
  const [loadFailed, setLoadFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const [logoutError, setLogoutError] = useState(false);
  const [loggingOut, setLoggingOut] = useState(false);
  // A weight saved before a failed profile write is not posted again on retry.
  const savedWeight = useRef(null);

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

    void loadAccount();
    return () => controller.abort();
  }, [attempt, user]);

  const saveProfile = async (fields, signal, changes, { weightKg = null } = {}) => {
    if (auth.currentUser !== user) throw new Error("Session changed");
    if (weightKg !== null && savedWeight.current !== weightKg) {
      // The weight is saved first so the goal records it as the starting weight.
      const { weight } = await apiClient.request("/weights", { method: "POST", body: { weightKg }, signal });
      if (signal.aborted || auth.currentUser !== user) return;
      if (weight?.userId !== account.userId || weight.weightKg !== weightKg) throw new Error("Unexpected weight response");
      savedWeight.current = weightKg;
    }
    const fresh = await apiClient.request("/profile", { signal });
    if (signal.aborted || auth.currentUser !== user) return;
    checkProfileResponse(fresh, account.userId);
    const profile = fresh.profile ?? {};
    const missingFields = Object.fromEntries(Object.entries(fields).filter(([key]) => profile[key] == null));
    const response = await apiClient.request("/profile", {
      method: "PUT",
      body: profileUpdate(profile, { ...missingFields, ...changes }),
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
    return <AccountDashboard user={user} userId={account.userId} viewSession={viewSession} onLogout={onLogout} />;
  }

  const logoutControls = (
    <>
      {logoutError && <p role="alert" className="status-alert error">{t("auth.logoutFailed")}</p>}
      <p>
        {t("shell.loadingStuck")}{" "}
        <button type="button" className="hl-link-btn" onClick={logout} disabled={loggingOut}>
          {t(loggingOut ? "common.loggingOut" : "common.logout")}
        </button>
      </p>
    </>
  );

  if (!account && !loadFailed) {
    return <LoadingScreen message={t("onboarding.loading")}>{logoutControls}</LoadingScreen>;
  }

  return (
    <AuthLayout step={account ? 2 : undefined}>
      {account ? (
        <ProfileOnboarding profile={account.response.profile} currentWeightKg={account.response.currentWeightKg ?? null}
          onSave={saveProfile} disabled={loggingOut} />
      ) : (
        <div className="auth-recovery">
          <p role="alert" className="status-alert error">{t("onboarding.loadError")}</p>
          <button type="button" className="hl-btn hl-btn-primary" disabled={loggingOut} onClick={() => {
            setLoadFailed(false);
            setAttempt((previous) => previous + 1);
          }}>{t("onboarding.retry")}</button>
        </div>
      )}
      <div className="auth-footer">
        {logoutError && <p role="alert" className="status-alert error">{t("auth.logoutFailed")}</p>}
        <button type="button" className="hl-link-btn" onClick={logout} disabled={loggingOut}>
          {t(loggingOut ? "common.loggingOut" : "common.logout")}
        </button>
      </div>
    </AuthLayout>
  );
}
