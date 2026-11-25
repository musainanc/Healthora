// Browser history entries remember which sign-in opened them, so a later sign-in in the same tab
// cannot reopen a view chosen during an earlier session.
const storageKey = "healthora.viewSession";
const stateKey = "healthoraViewSession";
let fallback = null;

function readSaved() {
  try {
    return JSON.parse(globalThis.sessionStorage.getItem(storageKey));
  } catch {
    return fallback;
  }
}

function save(value) {
  fallback = value;
  try {
    if (value) globalThis.sessionStorage.setItem(storageKey, JSON.stringify(value));
    else globalThis.sessionStorage.removeItem(storageKey);
  } catch {
    // Blocked storage keeps the identifier for this document only.
  }
}

// A restored session keeps its identifier across reloads; a new sign-in or another account gets a new one.
export function viewSessionFor(uid) {
  const saved = readSaved();
  if (saved?.uid === uid && typeof saved.id === "string" && saved.id) return saved.id;
  const id = globalThis.crypto.randomUUID();
  save({ uid, id });
  return id;
}

export function endViewSession() {
  save(null);
}

function entryState() {
  const { state } = window.history;
  return state && typeof state === "object" ? state : {};
}

// Returns the fragment the session may open. An entry from another session falls back to the overview.
export function claimViewEntry(viewSession) {
  const state = entryState();
  const owner = state[stateKey];
  if (owner === viewSession) return window.location.hash;
  const { pathname, search, hash } = window.location;
  const url = owner ? pathname + search : pathname + search + hash;
  window.history.replaceState({ ...state, [stateKey]: viewSession }, "", url);
  return window.location.hash;
}

// Marks entries created by in-app navigation without taking over another session's entries.
export function markViewEntry(viewSession) {
  const state = entryState();
  if (state[stateKey]) return;
  window.history.replaceState({ ...state, [stateKey]: viewSession }, "", window.location.href);
}
