import { expect, test } from "vitest";
import { getAuthErrorKey } from "./authMessages.js";

// Tuples keep Firebase error codes out of `name: "value"` pairs that secret scanners read as credentials.
const expectedKeys = [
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
];

test.each(expectedKeys)("maps Firebase code %s to translation key %s", (code, messageKey) => {
  expect(getAuthErrorKey(code, "auth.loginFailed")).toBe(messageKey);
});

test.each([
  ["an unknown code", "auth/unknown-error"],
  ["a missing code", undefined],
  ["an inherited object property", "toString"],
  ["a prototype key", "__proto__"],
])("returns the caller fallback for %s", (_label, code) => {
  expect(getAuthErrorKey(code, "auth.resetFailed")).toBe("auth.resetFailed");
});
