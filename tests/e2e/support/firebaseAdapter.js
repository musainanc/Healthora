import { fixtureToken, fixtureUid } from "./identity.js";

const accountKey = "healthora.e2e.account";
const activeKey = "healthora.e2e.active";
const listeners = new Set();
let account = JSON.parse(sessionStorage.getItem(accountKey) ?? "null");

function userFromAccount(savedAccount) {
  return { ...savedAccount, getIdToken: async () => fixtureToken(savedAccount.uid) };
}

export const auth = {
  currentUser: account && sessionStorage.getItem(activeKey) ? userFromAccount(account) : null,
  authStateReady: async () => {},
};
export const missingFirebaseConfig = [];
export const firebaseSetupError = "";

export function onAuthStateChanged(_auth, notify) {
  listeners.add(notify);
  queueMicrotask(() => {
    if (listeners.has(notify)) notify(auth.currentUser);
  });
  return () => listeners.delete(notify);
}

function setSession(user) {
  auth.currentUser = user;
  if (user) sessionStorage.setItem(activeKey, "true");
  else sessionStorage.removeItem(activeKey);
  listeners.forEach((notify) => notify(user));
}

function saveAccount(savedAccount) {
  account = savedAccount;
  sessionStorage.setItem(accountKey, JSON.stringify(account));
}

export async function registerWithEmail(email) {
  const uid = fixtureUid(email);
  if (!uid) throw new Error("Use a synthetic E2E account.");
  saveAccount({ uid, email, displayName: null });
  const user = userFromAccount(account);
  setSession(user);
  return { user };
}

export async function saveDisplayName(user, displayName) {
  user.displayName = displayName.trim();
  saveAccount({ ...account, displayName: user.displayName });
}

export async function loginWithEmail(email) {
  if (account?.email !== email) {
    throw Object.assign(new Error("Unknown test account."), { code: "auth/invalid-credential" });
  }
  const user = userFromAccount(account);
  setSession(user);
  return { user };
}

export async function logoutUser() {
  setSession(null);
}

export async function resetPasswordWithEmail() {
  throw new Error("Password reset is outside this E2E fixture.");
}
