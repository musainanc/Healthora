import { describe, expect, it } from "vitest";
import { hasPasswordCharacterMix, isEmailFormat } from "./credentialFormat";

// The patterns these checks replaced, kept here to pin identical results.
const previousEmail = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const previousPassword = /(?=.*[a-z])(?=.*[A-Z])(?=.*\d)/;

const emails = [
  "user@example.test", "a@b.c", "first.last@sub.example.test", "user@example", "@example.test",
  "user@.test", "user@example.", "user@example.test.", "user@@example.test", "us er@example.test",
  "user@exa mple.test", "user@example..test", "user@a.b.", "user@.a.b", "user@..", "user@a..",
  "user\t@example.test", "user@example.test\n", "", "user", "a@b@c.d", "ü@örnek.test",
];
const passwords = ["Password1", "password1", "PASSWORD1", "Password", "1aA", "aA", "Şifre123", "pässwordA1", ""];

describe("credential format checks", () => {
  it("accept and reject the same e-mail addresses as the previous pattern", () => {
    for (const email of emails) expect(isEmailFormat(email), email).toBe(previousEmail.test(email));
  });

  it("require the same password character mix as the previous pattern", () => {
    for (const password of passwords) {
      expect(hasPasswordCharacterMix(password), password).toBe(previousPassword.test(password));
    }
  });

  it("reject non-string values and finish quickly on long input", () => {
    expect(isEmailFormat(undefined)).toBe(false);
    expect(hasPasswordCharacterMix(null)).toBe(false);
    const started = performance.now();
    expect(isEmailFormat("a@" + "b".repeat(200_000) + "@")).toBe(false);
    expect(isEmailFormat("a@" + "b".repeat(200_000))).toBe(false);
    expect(hasPasswordCharacterMix("a".repeat(200_000))).toBe(false);
    expect(performance.now() - started).toBeLessThan(1000);
  });
});
