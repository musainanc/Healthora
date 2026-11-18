// Keep service error codes separate from the language displayed by the UI.
export function getAuthErrorKey(code, fallbackKey) {
  const messages = {
    "auth/invalid-credential": "auth.invalidCredential",
    "auth/user-not-found": "auth.invalidCredential",
    "auth/wrong-password": "auth.invalidCredential",
    "auth/email-already-in-use": "auth.emailInUse",
    "auth/invalid-email": "validation.emailInvalid",
    "auth/weak-password": "validation.passwordStrength",
    "auth/too-many-requests": "auth.tooManyRequests",
    "auth/network-request-failed": "auth.networkFailed",
    "auth/operation-not-allowed": "auth.unavailable",
    "auth/user-disabled": "auth.unavailable",
  };
  return Object.hasOwn(messages, code) ? messages[code] : fallbackKey;
}
