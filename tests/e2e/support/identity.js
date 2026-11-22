export const displayName = "Synthetic E2E Member";

export function fixtureUid(email) {
  return /^(t06-[a-f0-9]{32})@example\.test$/.exec(email)?.[1];
}

export function fixtureToken(uid) {
  return "e2e-token-" + uid;
}

export async function verifyFixtureToken(token) {
  const uid = /^e2e-token-(t06-[a-f0-9]{32})$/.exec(token)?.[1];
  if (!uid) {
    throw Object.assign(new Error("Invalid test credential."), { code: "auth/invalid-id-token" });
  }
  return { uid, name: displayName };
}
