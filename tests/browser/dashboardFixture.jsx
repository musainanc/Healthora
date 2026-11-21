import { createRoot } from "react-dom/client";
import Dashboard from "../../src/components/Dashboard";
import i18n from "../../src/services/i18n";
import "../../src/index.css";

const params = new URLSearchParams(window.location.search);
const status = params.get("status") ?? "ready";
const data = params.has("savedGoal") ? {
  profile: { weightKg: 83, heightCm: 181, maintenanceCaloriesKcal: 2300 },
  goal: { type: "lose", targetWeightKg: 75, strategy: "gradual" },
  targetCaloriesKcal: 2050,
} : undefined;
await i18n.changeLanguage("en");
createRoot(document.getElementById("root")).render(
  <Dashboard user={{ uid: "browser-test-user", displayName: "Test User" }} status={status} data={data} />,
);
