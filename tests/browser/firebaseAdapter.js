const testAccountUid = "browser-test-account";
const listeners = new Set();
let account;

export const auth = { currentUser: null, authStateReady: async () => {} };
export const missingFirebaseConfig = [];
export const firebaseSetupError = "";

export function onAuthStateChanged(_auth, notify) {
  listeners.add(notify);
  queueMicrotask(() => {
    if (listeners.has(notify)) notify(auth.currentUser);
  });
  return () => listeners.delete(notify);
}

function setUser(user) {
  auth.currentUser = user;
  listeners.forEach((notify) => notify(user));
}

export async function registerWithEmail(email) {
  account = {
    uid: testAccountUid,
    email,
    displayName: null,
    getIdToken: async () => "browser-test-token",
  };
  setUser(account);
  return { user: account };
}

export async function saveDisplayName(user, displayName) {
  user.displayName = displayName.trim();
}

export async function loginWithEmail(email) {
  if (account?.email !== email) {
    throw Object.assign(new Error("Unknown test account"), { code: "auth/invalid-credential" });
  }
  setUser(account);
  return { user: account };
}

export async function logoutUser() {
  setUser(null);
}

export async function resetPasswordWithEmail() {
  throw new Error("Password reset is outside this browser fixture");
}
