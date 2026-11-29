import { afterEach, beforeEach, expect, test, vi } from "vitest";

const firebaseApp = vi.hoisted(() => ({ initializeApp: vi.fn() }));
const firebaseAuth = vi.hoisted(() => ({ getAuth: vi.fn() }));

vi.mock("firebase/app", () => firebaseApp);
vi.mock("firebase/auth", () => ({
  getAuth: firebaseAuth.getAuth,
  createUserWithEmailAndPassword: vi.fn(),
  onAuthStateChanged: vi.fn(),
  sendPasswordResetEmail: vi.fn(),
  signInWithEmailAndPassword: vi.fn(),
  signOut: vi.fn(),
  updateProfile: vi.fn(),
}));

// Synthetic values only: every variable is stubbed so a developer's .env.local is never used.
const syntheticConfig = {
  VITE_FIREBASE_API_KEY: "synthetic-api-key",
  VITE_FIREBASE_AUTH_DOMAIN: "healthora-test.example.com",
  VITE_FIREBASE_PROJECT_ID: "healthora-test",
  VITE_FIREBASE_STORAGE_BUCKET: "healthora-test.example.com",
  VITE_FIREBASE_MESSAGING_SENDER_ID: "000000000000",
  VITE_FIREBASE_APP_ID: "1:000000000000:web:synthetic",
};

function stubFirebaseEnv(overrides = {}) {
  for (const [name, value] of Object.entries({ ...syntheticConfig, ...overrides })) vi.stubEnv(name, value);
}

beforeEach(() => {
  vi.resetModules();
  vi.clearAllMocks();
});

afterEach(() => {
  vi.unstubAllEnvs();
});

test("initializes the app and auth client once when every setting is present", async () => {
  const app = { name: "[DEFAULT]" };
  const auth = { currentUser: null };
  firebaseApp.initializeApp.mockReturnValue(app);
  firebaseAuth.getAuth.mockReturnValue(auth);
  stubFirebaseEnv();

  const firebase = await import("./firebase.js");

  expect(firebaseApp.initializeApp).toHaveBeenCalledTimes(1);
  expect(firebaseApp.initializeApp).toHaveBeenCalledWith(expect.objectContaining({ projectId: "healthora-test" }));
  expect(firebaseAuth.getAuth).toHaveBeenCalledWith(app);
  expect(firebase.default).toBe(app);
  expect(firebase.auth).toBe(auth);
  expect(firebase.firebaseSetupError).toBe("");
  expect(firebase.missingFirebaseConfig).toEqual([]);
});

test("skips initialization and lists blank settings when configuration is incomplete", async () => {
  stubFirebaseEnv({ VITE_FIREBASE_API_KEY: "", VITE_FIREBASE_APP_ID: "   " });

  const firebase = await import("./firebase.js");

  expect(firebaseApp.initializeApp).not.toHaveBeenCalled();
  expect(firebase.default).toBeNull();
  expect(firebase.auth).toBeNull();
  expect(firebase.firebaseSetupError).toBe("");
  expect(firebase.missingFirebaseConfig).toEqual(["apiKey", "appId"]);
});

test("exposes the setup error without an auth client when initialization throws", async () => {
  firebaseApp.initializeApp.mockImplementation(() => {
    throw new Error("Synthetic Firebase setup failure");
  });
  stubFirebaseEnv();

  const firebase = await import("./firebase.js");

  expect(firebaseAuth.getAuth).not.toHaveBeenCalled();
  expect(firebase.default).toBeNull();
  expect(firebase.auth).toBeNull();
  expect(firebase.firebaseSetupError).toBe("Synthetic Firebase setup failure");
});
