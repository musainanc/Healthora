// Client-side form checks for sign-in and registration. Firebase Authentication remains the
// authority; these checks only give early feedback. They scan the input once instead of using
// backtracking patterns.

// Same rule as /^[^\s@]+@[^\s@]+\.[^\s@]+$/: one "@" with text before it, no whitespace, and
// a dot in the domain with text on both sides.
export function isEmailFormat(value) {
  if (typeof value !== "string" || /\s/u.test(value)) return false;
  const at = value.indexOf("@");
  if (at <= 0 || at !== value.lastIndexOf("@")) return false;
  const domain = value.slice(at + 1);
  const dot = domain.indexOf(".", 1);
  return dot !== -1 && dot < domain.length - 1;
}

// A lower-case letter, an upper-case letter and a digit (ASCII), in any order.
export function hasPasswordCharacterMix(value) {
  return typeof value === "string" && /[a-z]/u.test(value) && /[A-Z]/u.test(value) && /\d/u.test(value);
}
