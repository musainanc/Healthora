import { emptyDashboard } from "./dashboard-response.js";

export function bindTestAuth(auth, notify) {
  auth.authStateReady = async () => {};
  return (user) => {
    if (user) user.getIdToken = async () => `test-token-${user.uid}`;
    auth.currentUser = user;
    notify(user);
  };
}

export function createAccountApiFetch({ profileComplete = true } = {}) {
  return async (url, { method, headers }) => {
    const userId = "9007199254740993";
    const firebaseUid = headers.Authorization?.match(/^Bearer test-token-(.+)$/)?.[1];
    if (!firebaseUid) throw new Error("Expected a synthetic bearer token");
    const profile = profileComplete ? { userId, birthDate: "2000-01-01", heightCm: 170, activityLevel: "sedentary" } : null;
    switch (`${method} ${url.pathname}`) {
      case "POST /api/v1/auth/bootstrap":
        return Response.json({ userId });
      case "GET /api/v1/users/me":
        return Response.json({ user: { id: userId, firebaseUid, displayName: null } });
      case "GET /api/v1/profile":
        return Response.json({
          profile,
          onboardingComplete: profileComplete,
          currentWeightKg: null,
        });
      case "GET /api/v1/weights":
        return Response.json({ measurements: [], currentWeightKg: null });
      case "GET /api/v1/dashboard":
        return Response.json(emptyDashboard(profile, "2026-11-23"));
      default:
        throw new Error("Unexpected account API request");
    }
  };
}
