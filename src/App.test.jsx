// @vitest-environment jsdom

import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { getAuth, onAuthStateChanged, signInWithEmailAndPassword, signOut } from "firebase/auth";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { bindTestAuth, createAccountApiFetch } from "../tests/fixtures/account-session.js";

vi.mock("firebase/app", () => ({ initializeApp: vi.fn() }));
vi.mock("firebase/auth", () => ({
  getAuth: vi.fn(),
  onAuthStateChanged: vi.fn(),
  signInWithEmailAndPassword: vi.fn(),
  signOut: vi.fn(),
}));

beforeEach(() => {
  vi.stubEnv("VITE_API_BASE_URL", "http://127.0.0.1:3000");
  vi.stubGlobal("fetch", createAccountApiFetch());
});

afterEach(() => {
  cleanup();
  vi.resetAllMocks();
  vi.resetModules();
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

test("TC-01: Successful Login with Valid Credentials", async () => {
  const email = "tc01@example.test";
  const password = "MockPassword123!";
  const user = { uid: "tc-01", email, displayName: "Test User" };
  const auth = {};
  let notifyAuthState;

  for (const key of ["API_KEY", "AUTH_DOMAIN", "PROJECT_ID", "STORAGE_BUCKET", "MESSAGING_SENDER_ID", "APP_ID"]) {
    vi.stubEnv(`VITE_FIREBASE_${key}`, "mock-value");
  }

  getAuth.mockReturnValue(auth);
  onAuthStateChanged.mockImplementation((_auth, callback) => {
    notifyAuthState = bindTestAuth(auth, callback);
    callback(null);
    return vi.fn();
  });
  signInWithEmailAndPassword.mockImplementation(async () => {
    await Promise.resolve();
    notifyAuthState(user);
    return { user };
  });

  const { default: i18n } = await import("./services/i18n");
  await i18n.changeLanguage("tr");
  const { default: App } = await import("./App");
  render(<App />);
  fireEvent.click(screen.getByRole("button", { name: "Giriş Yap", exact: true }));

  fireEvent.change(screen.getByLabelText("E-posta"), { target: { value: email } });
  fireEvent.change(screen.getByLabelText("Şifre"), { target: { value: password } });
  fireEvent.click(screen.getByRole("button", { name: "Giriş Yap" }));

  expect(signInWithEmailAndPassword).toHaveBeenCalledExactlyOnceWith(auth, email, password);
  expect(await screen.findByRole("heading", { name: "Merhaba, Test User" })).toBeTruthy();
  expect(screen.queryByLabelText("E-posta")).toBeNull();
});

test("TC-02: Login with Invalid Credentials", async () => {
  const email = "tc02@example.test";
  const password = "IncorrectMockPassword123!";
  const auth = {};

  for (const key of ["API_KEY", "AUTH_DOMAIN", "PROJECT_ID", "STORAGE_BUCKET", "MESSAGING_SENDER_ID", "APP_ID"]) {
    vi.stubEnv(`VITE_FIREBASE_${key}`, "mock-value");
  }

  getAuth.mockReturnValue(auth);
  onAuthStateChanged.mockImplementation((_auth, callback) => {
    callback(null);
    return vi.fn();
  });
  signInWithEmailAndPassword.mockRejectedValueOnce(
    Object.assign(new Error("Invalid credentials"), { code: "auth/invalid-credential" }),
  );

  const { default: i18n } = await import("./services/i18n");
  await i18n.changeLanguage("tr");
  const { default: App } = await import("./App");
  render(<App />);
  fireEvent.click(screen.getByRole("button", { name: "Giriş Yap", exact: true }));

  fireEvent.change(screen.getByLabelText("E-posta"), { target: { value: email } });
  fireEvent.change(screen.getByLabelText("Şifre"), { target: { value: password } });
  fireEvent.click(screen.getByRole("button", { name: "Giriş Yap" }));

  expect(signInWithEmailAndPassword).toHaveBeenCalledExactlyOnceWith(auth, email, password);
  expect((await screen.findByRole("alert")).textContent).toBe("E-posta adresi veya şifre hatalı.");
  expect(screen.getByRole("button", { name: "Giriş Yap" }).disabled).toBe(false);
  expect(screen.queryByRole("button", { name: "Çıkış Yap" })).toBeNull();
});

test("TC-03: Login with Empty Email and Password Fields", async () => {
  for (const key of ["API_KEY", "AUTH_DOMAIN", "PROJECT_ID", "STORAGE_BUCKET", "MESSAGING_SENDER_ID", "APP_ID"]) {
    vi.stubEnv(`VITE_FIREBASE_${key}`, "mock-value");
  }

  getAuth.mockReturnValue({});
  onAuthStateChanged.mockImplementation((_auth, callback) => {
    callback(null);
    return vi.fn();
  });

  const { default: i18n } = await import("./services/i18n");
  await i18n.changeLanguage("tr");
  const { default: App } = await import("./App");
  render(<App />);
  fireEvent.click(screen.getByRole("button", { name: "Giriş Yap", exact: true }));

  expect(screen.getByLabelText("E-posta").value).toBe("");
  expect(screen.getByLabelText("Şifre").value).toBe("");
  const submitButton = screen.getByRole("button", { name: "Giriş Yap" });
  const submitEvent = new Event("submit", { bubbles: true, cancelable: true });

  fireEvent(submitButton.form, submitEvent);

  expect(submitEvent.defaultPrevented).toBe(true);
  expect(signInWithEmailAndPassword).not.toHaveBeenCalled();
  expect(screen.getByText("E-posta adresi gereklidir.")).toBeTruthy();
  expect(screen.getByText("Şifre gereklidir.")).toBeTruthy();
  expect(screen.getByRole("button", { name: "Giriş Yap" }).disabled).toBe(false);
  expect(screen.queryByRole("button", { name: "Çıkış Yap" })).toBeNull();
});

test("TC-04: Login with Invalid Email Format", async () => {
  for (const key of ["API_KEY", "AUTH_DOMAIN", "PROJECT_ID", "STORAGE_BUCKET", "MESSAGING_SENDER_ID", "APP_ID"]) {
    vi.stubEnv(`VITE_FIREBASE_${key}`, "mock-value");
  }

  getAuth.mockReturnValue({});
  onAuthStateChanged.mockImplementation((_auth, callback) => {
    callback(null);
    return vi.fn();
  });

  const { default: i18n } = await import("./services/i18n");
  await i18n.changeLanguage("tr");
  const { default: App } = await import("./App");
  render(<App />);
  fireEvent.click(screen.getByRole("button", { name: "Giriş Yap", exact: true }));

  fireEvent.change(screen.getByLabelText("E-posta"), { target: { value: "invalid-email" } });
  fireEvent.change(screen.getByLabelText("Şifre"), { target: { value: "MockPassword123!" } });
  fireEvent.click(screen.getByRole("button", { name: "Giriş Yap" }));

  expect(screen.getByText("Lütfen geçerli bir e-posta adresi girin.")).toBeTruthy();
  expect(signInWithEmailAndPassword).not.toHaveBeenCalled();
  expect(screen.getByRole("button", { name: "Giriş Yap" }).disabled).toBe(false);
  expect(screen.queryByRole("button", { name: "Çıkış Yap" })).toBeNull();
});

test("TC-05: Login When Firebase Authentication Service Fails", async () => {
  const email = "tc05@example.test";
  const password = "MockPassword123!";
  const auth = {};

  for (const key of ["API_KEY", "AUTH_DOMAIN", "PROJECT_ID", "STORAGE_BUCKET", "MESSAGING_SENDER_ID", "APP_ID"]) {
    vi.stubEnv(`VITE_FIREBASE_${key}`, "mock-value");
  }

  getAuth.mockReturnValue(auth);
  onAuthStateChanged.mockImplementation((_auth, callback) => {
    callback(null);
    return vi.fn();
  });
  signInWithEmailAndPassword.mockRejectedValueOnce(
    Object.assign(new Error("Network request failed"), { code: "auth/network-request-failed" }),
  );

  const { default: i18n } = await import("./services/i18n");
  await i18n.changeLanguage("tr");
  const { default: App } = await import("./App");
  render(<App />);
  fireEvent.click(screen.getByRole("button", { name: "Giriş Yap", exact: true }));

  fireEvent.change(screen.getByLabelText("E-posta"), { target: { value: email } });
  fireEvent.change(screen.getByLabelText("Şifre"), { target: { value: password } });
  fireEvent.click(screen.getByRole("button", { name: "Giriş Yap" }));

  expect(signInWithEmailAndPassword).toHaveBeenCalledExactlyOnceWith(auth, email, password);
  expect(screen.getByRole("button", { name: "Giriş Yapılıyor..." }).disabled).toBe(true);
  expect((await screen.findByRole("alert")).textContent).toBe("Bağlantı kurulamadı. İnternet bağlantınızı kontrol edip tekrar deneyin.");
  expect(screen.getByRole("button", { name: "Giriş Yap" }).disabled).toBe(false);
  expect(screen.queryByRole("button", { name: "Çıkış Yap" })).toBeNull();
});

test("TC-06: Loading State During Successful Login", async () => {
  const email = "tc06@example.test";
  const password = "MockPassword123!";
  const user = { uid: "tc-06", email, displayName: "Test User" };
  const auth = {};
  let notifyAuthState;
  let resolveLogin;
  const pendingLogin = new Promise((resolve) => {
    resolveLogin = resolve;
  });

  for (const key of ["API_KEY", "AUTH_DOMAIN", "PROJECT_ID", "STORAGE_BUCKET", "MESSAGING_SENDER_ID", "APP_ID"]) {
    vi.stubEnv(`VITE_FIREBASE_${key}`, "mock-value");
  }

  getAuth.mockReturnValue(auth);
  onAuthStateChanged.mockImplementation((_auth, callback) => {
    notifyAuthState = bindTestAuth(auth, callback);
    callback(null);
    return vi.fn();
  });
  signInWithEmailAndPassword.mockReturnValueOnce(pendingLogin);

  const { default: i18n } = await import("./services/i18n");
  await i18n.changeLanguage("tr");
  const { default: App } = await import("./App");
  render(<App />);
  fireEvent.click(screen.getByRole("button", { name: "Giriş Yap", exact: true }));

  fireEvent.change(screen.getByLabelText("E-posta"), { target: { value: email } });
  fireEvent.change(screen.getByLabelText("Şifre"), { target: { value: password } });
  await act(async () => {
    fireEvent.click(screen.getByRole("button", { name: "Giriş Yap" }));
  });

  expect(signInWithEmailAndPassword).toHaveBeenCalledExactlyOnceWith(auth, email, password);
  expect(screen.getByRole("button", { name: "Giriş Yapılıyor..." }).disabled).toBe(true);
  expect(screen.queryByRole("button", { name: "Çıkış Yap" })).toBeNull();

  await act(async () => {
    resolveLogin({ user });
    const credential = await pendingLogin;
    notifyAuthState(credential.user);
  });

  expect(await screen.findByRole("heading", { name: "Merhaba, Test User" })).toBeTruthy();
  expect(screen.queryByRole("button", { name: "Giriş Yapılıyor..." })).toBeNull();
});

test("TC-07: Prevent Duplicate Login Submissions", async () => {
  const email = "tc07@example.test";
  const password = "MockPassword123!";
  const user = { uid: "tc-07", email, displayName: "Test User" };
  const auth = {};
  let notifyAuthState;
  let resolveLogin;
  const pendingLogin = new Promise((resolve) => {
    resolveLogin = resolve;
  });

  for (const key of ["API_KEY", "AUTH_DOMAIN", "PROJECT_ID", "STORAGE_BUCKET", "MESSAGING_SENDER_ID", "APP_ID"]) {
    vi.stubEnv(`VITE_FIREBASE_${key}`, "mock-value");
  }

  getAuth.mockReturnValue(auth);
  onAuthStateChanged.mockImplementation((_auth, callback) => {
    notifyAuthState = bindTestAuth(auth, callback);
    callback(null);
    return vi.fn();
  });
  signInWithEmailAndPassword.mockReturnValue(pendingLogin);

  const { default: i18n } = await import("./services/i18n");
  await i18n.changeLanguage("tr");
  const { default: App } = await import("./App");
  render(<App />);
  fireEvent.click(screen.getByRole("button", { name: "Giriş Yap", exact: true }));

  fireEvent.change(screen.getByLabelText("E-posta"), { target: { value: email } });
  fireEvent.change(screen.getByLabelText("Şifre"), { target: { value: password } });
  const submitButton = screen.getByRole("button", { name: "Giriş Yap" });
  await act(async () => {
    submitButton.click();
  });

  expect(signInWithEmailAndPassword).toHaveBeenCalledExactlyOnceWith(auth, email, password);
  expect(submitButton.disabled).toBe(true);

  await act(async () => {
    submitButton.click();
    submitButton.click();
  });

  expect(signInWithEmailAndPassword).toHaveBeenCalledTimes(1);
  expect(screen.getByRole("button", { name: "Giriş Yapılıyor..." }).disabled).toBe(true);
  expect(screen.queryByRole("button", { name: "Çıkış Yap" })).toBeNull();

  await act(async () => {
    resolveLogin({ user });
    const credential = await pendingLogin;
    notifyAuthState(credential.user);
  });

  expect(await screen.findByRole("heading", { name: "Merhaba, Test User" })).toBeTruthy();
  expect(signInWithEmailAndPassword).toHaveBeenCalledTimes(1);
});

test("TC-08: Session Persistence After Page Reload", async () => {
  const user = { uid: "tc-08", email: "tc08@example.test", displayName: "Test User" };
  const auth = {};
  const unsubscribe = vi.fn();
  let notifyAuthState;

  for (const key of ["API_KEY", "AUTH_DOMAIN", "PROJECT_ID", "STORAGE_BUCKET", "MESSAGING_SENDER_ID", "APP_ID"]) {
    vi.stubEnv(`VITE_FIREBASE_${key}`, "mock-value");
  }

  getAuth.mockReturnValue(auth);
  onAuthStateChanged.mockImplementation((_auth, callback) => {
    notifyAuthState = bindTestAuth(auth, callback);
    return unsubscribe;
  });

  const { default: i18n } = await import("./services/i18n");
  await i18n.changeLanguage("tr");
  const { default: App } = await import("./App");
  const firstMount = render(<App />);

  expect(screen.getByRole("status").textContent).toBe("Oturum kontrol ediliyor…");
  act(() => notifyAuthState(user));
  expect(await screen.findByRole("heading", { name: "Merhaba, Test User" })).toBeTruthy();

  firstMount.unmount();
  expect(unsubscribe).toHaveBeenCalledTimes(1);

  render(<App />);
  expect(onAuthStateChanged).toHaveBeenCalledTimes(2);
  expect(screen.getByRole("status").textContent).toBe("Oturum kontrol ediliyor…");
  expect(screen.queryByRole("heading", { name: "Merhaba, Test User" })).toBeNull();

  act(() => notifyAuthState(user));

  expect(await screen.findByRole("heading", { name: "Merhaba, Test User" })).toBeTruthy();
  expect(screen.queryByText("Oturum kontrol ediliyor…")).toBeNull();
  expect(screen.queryByLabelText("E-posta")).toBeNull();
  expect(signInWithEmailAndPassword).not.toHaveBeenCalled();
});

test("TC-09: Prevent Unauthorized Access to Protected Content", async () => {
  const auth = {};
  let notifyAuthState;

  for (const key of ["API_KEY", "AUTH_DOMAIN", "PROJECT_ID", "STORAGE_BUCKET", "MESSAGING_SENDER_ID", "APP_ID"]) {
    vi.stubEnv(`VITE_FIREBASE_${key}`, "mock-value");
  }

  getAuth.mockReturnValue(auth);
  onAuthStateChanged.mockImplementation((_auth, callback) => {
    notifyAuthState = bindTestAuth(auth, callback);
    return vi.fn();
  });

  const { default: i18n } = await import("./services/i18n");
  await i18n.changeLanguage("tr");
  const { default: App } = await import("./App");
  const { container } = render(<App />);

  expect(onAuthStateChanged).toHaveBeenCalledExactlyOnceWith(auth, expect.any(Function));
  expect(screen.getByRole("status").textContent).toBe("Oturum kontrol ediliyor…");
  expect(container.querySelector("#dashboard-main")).toBeNull();

  act(() => notifyAuthState(null));
  expect(screen.getByRole("heading", { name: "Sağlıklı yaşamına küçük adımlarla başla" })).toBeTruthy();
  fireEvent.click(screen.getByRole("button", { name: "Giriş Yap", exact: true }));

  expect(screen.getByRole("heading", { name: "Tekrar Hoş Geldiniz" })).toBeTruthy();
  expect(screen.getByRole("button", { name: "Giriş Yap" }).disabled).toBe(false);
  expect(screen.queryByText("Oturum kontrol ediliyor…")).toBeNull();
  expect(container.querySelector("#dashboard-main")).toBeNull();
  expect(screen.queryByText("Sağlık göstergeleri")).toBeNull();
  expect(signInWithEmailAndPassword).not.toHaveBeenCalled();
});

test("TC-10: Successful Logout and Removal of Authenticated Access", async () => {
  const user = { uid: "tc-10", email: "tc10@example.test", displayName: "Logout Test User" };
  const auth = {};
  let notifyAuthState;

  for (const key of ["API_KEY", "AUTH_DOMAIN", "PROJECT_ID", "STORAGE_BUCKET", "MESSAGING_SENDER_ID", "APP_ID"]) {
    vi.stubEnv(`VITE_FIREBASE_${key}`, "mock-value");
  }

  getAuth.mockReturnValue(auth);
  onAuthStateChanged.mockImplementation((_auth, callback) => {
    notifyAuthState = bindTestAuth(auth, callback);
    return vi.fn();
  });
  signOut.mockResolvedValueOnce(undefined);

  const { default: i18n } = await import("./services/i18n");
  await i18n.changeLanguage("tr");
  const { default: App } = await import("./App");
  const { container } = render(<App />);

  expect(onAuthStateChanged).toHaveBeenCalledExactlyOnceWith(auth, expect.any(Function));
  act(() => notifyAuthState(user));

  expect(await screen.findByRole("heading", { name: "Merhaba, Logout Test User" })).toBeTruthy();
  expect(screen.getByRole("main").id).toBe("dashboard-main");
  expect(await screen.findByRole("region", { name: "Sağlık göstergeleri" })).toBeTruthy();

  // Sign-out lives in the account menu behind the profile button.
  const menu = screen.getByRole("button", { name: "Logout Test User için hesap menüsünü aç" });
  expect(menu.getAttribute("aria-expanded")).toBe("false");
  expect(screen.queryByRole("button", { name: "Çıkış Yap" })).toBeNull();
  fireEvent.click(menu);
  expect(menu.getAttribute("aria-expanded")).toBe("true");
  await act(async () => {
    fireEvent.click(screen.getByRole("button", { name: "Çıkış Yap" }));
  });

  expect(signOut).toHaveBeenCalledExactlyOnceWith(auth);
  expect(screen.queryByRole("alert")).toBeNull();
  expect(screen.getByRole("main").id).toBe("dashboard-main");

  act(() => notifyAuthState(null));

  expect(screen.getByRole("heading", { name: "Tekrar Hoş Geldiniz" })).toBeTruthy();
  expect(screen.getByRole("button", { name: "Giriş Yap" }).disabled).toBe(false);
  expect(container.querySelector("#dashboard-main")).toBeNull();
  expect(screen.queryByText("Sağlık göstergeleri")).toBeNull();
  expect(screen.queryByText(user.displayName)).toBeNull();
  expect(signInWithEmailAndPassword).not.toHaveBeenCalled();
});

test("TC-11: Logging out returns the next session to the overview instead of the previous view", async () => {
  const firstUser = { uid: "tc-11-first", email: "tc11-first@example.test", displayName: "First View User" };
  const secondUser = { uid: "tc-11-second", email: "tc11-second@example.test", displayName: "Second View User" };
  const auth = {};
  let notifyAuthState;

  for (const key of ["API_KEY", "AUTH_DOMAIN", "PROJECT_ID", "STORAGE_BUCKET", "MESSAGING_SENDER_ID", "APP_ID"]) {
    vi.stubEnv(`VITE_FIREBASE_${key}`, "mock-value");
  }

  getAuth.mockReturnValue(auth);
  onAuthStateChanged.mockImplementation((_auth, callback) => {
    notifyAuthState = bindTestAuth(auth, callback);
    return vi.fn();
  });
  signOut.mockImplementationOnce(async () => notifyAuthState(null));
  signInWithEmailAndPassword.mockImplementationOnce(async () => {
    notifyAuthState(secondUser);
    return { user: secondUser };
  });

  // jsdom has no layout, so the dashboard's fragment scrolling is a no-op here.
  HTMLElement.prototype.scrollIntoView = vi.fn();
  window.history.replaceState(null, "", "/?source=bookmark#weight-goal");
  try {
    const { default: i18n } = await import("./services/i18n");
    await i18n.changeLanguage("en");
    const { default: App } = await import("./App");
    render(<App />);
    act(() => notifyAuthState(firstUser));

    const goalLink = await screen.findByRole("link", { name: "My Goal" });
    expect(goalLink.getAttribute("aria-current")).toBe("page");
    expect(await screen.findByRole("heading", { name: "My Goal" })).toBeTruthy();

    fireEvent.click(screen.getByRole("button", { name: "Open the account menu for First View User" }));
    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "Log Out", exact: true }));
    });
    expect(await screen.findByRole("heading", { name: "Welcome Back" })).toBeTruthy();
    expect(window.location.hash).toBe("");
    expect(window.location.search).toBe("?source=bookmark");

    fireEvent.change(screen.getByLabelText("Email"), { target: { value: secondUser.email } });
    fireEvent.change(screen.getByLabelText("Password"), { target: { value: "MockPassword123!" } });
    fireEvent.click(screen.getByRole("button", { name: "Log In", exact: true }));

    expect(await screen.findByRole("heading", { name: "Hello, Second View User" })).toBeTruthy();
    expect(screen.getByRole("link", { name: "Overview" }).getAttribute("aria-current")).toBe("page");
    expect(screen.getByRole("link", { name: "My Goal" }).getAttribute("aria-current")).toBeNull();
  } finally {
    window.history.replaceState(null, "", "/");
    delete HTMLElement.prototype.scrollIntoView;
  }
});

test("TC-12: Back after logout cannot choose the next account's first dashboard view", async () => {
  const firstUser = { uid: "tc-12-first", email: "tc12-first@example.test", displayName: "First History User" };
  const secondUser = { uid: "tc-12-second", email: "tc12-second@example.test", displayName: "Second History User" };
  const auth = {};
  let notifyAuthState;

  for (const key of ["API_KEY", "AUTH_DOMAIN", "PROJECT_ID", "STORAGE_BUCKET", "MESSAGING_SENDER_ID", "APP_ID"]) {
    vi.stubEnv(`VITE_FIREBASE_${key}`, "mock-value");
  }

  getAuth.mockReturnValue(auth);
  onAuthStateChanged.mockImplementation((_auth, callback) => {
    notifyAuthState = bindTestAuth(auth, callback);
    return vi.fn();
  });
  signOut.mockImplementationOnce(async () => notifyAuthState(null));
  signInWithEmailAndPassword.mockImplementationOnce(async () => {
    notifyAuthState(secondUser);
    return { user: secondUser };
  });

  HTMLElement.prototype.scrollIntoView = vi.fn();
  window.history.replaceState(null, "", "/#calendar");
  try {
    const { default: i18n } = await import("./services/i18n");
    await i18n.changeLanguage("en");
    const { default: App } = await import("./App");
    render(<App />);
    act(() => notifyAuthState(firstUser));
    expect((await screen.findByRole("link", { name: "Calendar" })).getAttribute("aria-current")).toBe("page");
    const firstAccountEntry = window.history.state;

    fireEvent.click(screen.getByRole("button", { name: "Open the account menu for First History User" }));
    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "Log Out", exact: true }));
    });
    expect(await screen.findByRole("heading", { name: "Welcome Back" })).toBeTruthy();
    // Back returns to the entry the first account opened while the login screen stays visible.
    act(() => {
      window.history.replaceState(firstAccountEntry, "", "/#calendar");
      window.dispatchEvent(new HashChangeEvent("hashchange"));
    });
    expect(screen.getByRole("heading", { name: "Welcome Back" })).toBeTruthy();

    fireEvent.change(screen.getByLabelText("Email"), { target: { value: secondUser.email } });
    fireEvent.change(screen.getByLabelText("Password"), { target: { value: "MockPassword123!" } });
    fireEvent.click(screen.getByRole("button", { name: "Log In", exact: true }));

    const overviewLink = await screen.findByRole("link", { name: "Overview" });
    expect(screen.getByRole("link", { name: "Calendar" }).getAttribute("aria-current")).toBeNull();
    expect(overviewLink.getAttribute("aria-current")).toBe("page");
    expect(window.location.hash).toBe("");
    expect(await screen.findByRole("heading", { name: "Hello, Second History User" })).toBeTruthy();

    // Back while the second account is signed in reaches the first account's entry again.
    act(() => {
      window.history.replaceState(firstAccountEntry, "", "/#calendar");
      window.dispatchEvent(new HashChangeEvent("hashchange"));
    });
    expect(screen.getByRole("link", { name: "Calendar" }).getAttribute("aria-current")).toBeNull();
    expect(screen.getByRole("link", { name: "Overview" }).getAttribute("aria-current")).toBe("page");
    expect(window.location.hash).toBe("");
    expect(screen.getByRole("heading", { name: "Hello, Second History User" })).toBeTruthy();

    // The second account's own in-app navigation still changes the view.
    act(() => {
      window.history.pushState(null, "", "/#calendar");
      window.dispatchEvent(new HashChangeEvent("hashchange"));
    });
    expect(screen.getByRole("link", { name: "Calendar" }).getAttribute("aria-current")).toBe("page");
    const secondAccountEntry = window.history.state;

    // A history jump between two #calendar entries fires popstate without hashchange.
    act(() => {
      window.history.replaceState(firstAccountEntry, "", "/#calendar");
      window.dispatchEvent(new PopStateEvent("popstate", { state: firstAccountEntry }));
    });
    expect(screen.getByRole("link", { name: "Calendar" }).getAttribute("aria-current")).toBeNull();
    expect(screen.getByRole("link", { name: "Overview" }).getAttribute("aria-current")).toBe("page");
    expect(window.location.hash).toBe("");

    // Open Calendar again before jumping to the second account's existing Calendar entry.
    act(() => {
      window.history.pushState(null, "", "/#calendar");
      window.dispatchEvent(new HashChangeEvent("hashchange"));
    });
    act(() => {
      window.history.replaceState(secondAccountEntry, "", "/#calendar");
      window.dispatchEvent(new PopStateEvent("popstate", { state: secondAccountEntry }));
    });
    expect(screen.getByRole("link", { name: "Calendar" }).getAttribute("aria-current")).toBe("page");
  } finally {
    window.history.replaceState(null, "", "/");
    delete HTMLElement.prototype.scrollIntoView;
  }
});

test("an observed sign-out expires the dashboard view before the same user signs back in", async () => {
  const user = { uid: "observer-sign-out", email: "observer@example.test", displayName: "Observer Test User" };
  const auth = {};
  let notifyAuthState;

  for (const key of ["API_KEY", "AUTH_DOMAIN", "PROJECT_ID", "STORAGE_BUCKET", "MESSAGING_SENDER_ID", "APP_ID"]) {
    vi.stubEnv(`VITE_FIREBASE_${key}`, "mock-value");
  }

  getAuth.mockReturnValue(auth);
  onAuthStateChanged.mockImplementation((_auth, callback) => {
    notifyAuthState = bindTestAuth(auth, callback);
    return vi.fn();
  });
  HTMLElement.prototype.scrollIntoView = vi.fn();
  window.history.replaceState(null, "", "/?source=bookmark#calendar");
  try {
    const { default: i18n } = await import("./services/i18n");
    await i18n.changeLanguage("en");
    const { default: App } = await import("./App");
    render(<App />);
    act(() => notifyAuthState(user));
    expect((await screen.findByRole("link", { name: "Calendar" })).getAttribute("aria-current")).toBe("page");

    act(() => notifyAuthState(null));
    expect(screen.queryByRole("navigation", { name: "Main navigation" })).toBeNull();
    expect(signOut).not.toHaveBeenCalled();

    act(() => notifyAuthState(user));
    expect((await screen.findByRole("link", { name: "Overview" })).getAttribute("aria-current")).toBe("page");
    expect(window.location.hash).toBe("");
    expect(window.location.search).toBe("?source=bookmark");
  } finally {
    window.history.replaceState(null, "", "/");
    delete HTMLElement.prototype.scrollIntoView;
  }
});
