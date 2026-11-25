import { createRoot } from "react-dom/client";
import Dashboard from "../../src/components/Dashboard";
import i18n from "../../src/services/i18n";
import "../../src/index.css";

const params = new URLSearchParams(window.location.search);
const status = params.get("status") ?? "ready";
const data = params.has("savedGoal") ? {
  profile: {
    userId: "browser-test-account", birthDate: "2000-01-01", heightCm: 181, activityLevel: "sedentary",
    weightKg: 83, maintenanceCaloriesKcal: 2300,
  },
  goal: { goalType: "weight_loss", targetWeightKg: 75 },
  targetCaloriesKcal: 2050,
  measurements: [],
} : undefined;
// The fixture renders the dashboard without an API, so account writes are inert.
const accountEdits = {
  disabled: false,
  retryDisabled: false,
  goalUnavailable: false,
  historyFailed: false,
  saveProfile: async () => {},
  saveGoal: async () => {},
  saveWeight: async () => {},
  deleteWeight: async () => {},
};
await i18n.changeLanguage("en");
createRoot(document.getElementById("root")).render(
  <Dashboard user={{ uid: "browser-test-user", displayName: "Test User" }} status={status} data={data}
    accountEdits={accountEdits} />,
);
