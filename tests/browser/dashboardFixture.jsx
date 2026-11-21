import { createRoot } from "react-dom/client";
import Dashboard from "../../src/components/Dashboard";
import i18n from "../../src/services/i18n";
import "../../src/index.css";

const status = new URLSearchParams(window.location.search).get("status") ?? "ready";
await i18n.changeLanguage("en");
createRoot(document.getElementById("root")).render(
  <Dashboard user={{ uid: "browser-test-user", displayName: "Test User" }} status={status} />,
);
