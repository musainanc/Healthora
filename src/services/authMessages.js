// Keep service error codes separate from the language displayed by the UI.
// Entries are [Firebase error code, translation key] tuples: these are public error identifiers,
// not credentials, and the Map lookup ignores inherited object properties.
const AUTH_ERROR_KEYS = new Map([
  ["auth/invalid-credential", "auth.invalidCredential"],
  ["auth/user-not-found", "auth.invalidCredential"],
  ["auth/wrong-password", "auth.invalidCredential"],
  ["auth/email-already-in-use", "auth.emailInUse"],
  ["auth/invalid-email", "validation.emailInvalid"],
  ["auth/weak-password", "validation.passwordStrength"],
  ["auth/too-many-requests", "auth.tooManyRequests"],
  ["auth/network-request-failed", "auth.networkFailed"],
  ["auth/operation-not-allowed", "auth.unavailable"],
  ["auth/user-disabled", "auth.unavailable"],
]);

export function getAuthErrorKey(code, fallbackKey) {
  return AUTH_ERROR_KEYS.get(code) ?? fallbackKey;
}
