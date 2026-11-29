import { sleep } from "k6";
import { fixtureTitle, thresholds, workload } from "./config.js";
import { checkEndpoint } from "./requests.js";

export const options = {
  ...workload(__ENV.PERF_SMOKE === "1", __ENV.PERF_PROFILE),
  thresholds: thresholds(["dashboard", "calendar", "progress"]),
};

const token = __ENV.PERF_TOKEN;
if (!token) throw new Error("A synthetic fixture token is required for protected performance requests.");

const today = __ENV.PERF_TODAY;
if (!/^\d{4}-\d{2}-\d{2}$/.test(today ?? "")) throw new Error("The runner must supply an Istanbul date.");
const from = new Date(Date.parse(today) - 5 * 86_400_000).toISOString().slice(0, 10);

export default function () {
  checkEndpoint("dashboard", "dashboard", (body) =>
    body?.activePlan?.title === fixtureTitle && body.today?.planId === body.activePlan.id &&
    body.today?.dayNumber >= 1 && body.today.dayNumber <= 21 && body.today.meals?.length > 0 &&
    Number.isFinite(body?.latestWeight?.weightKg), token);
  checkEndpoint("calendar", `calendar?from=${from}&to=${today}`, (body) =>
    body?.days?.length === 6 && body.days.at(-1)?.meals?.length > 0 &&
    body.days.filter((day) => typeof day.followedPlan === "boolean").length >= 3, token);
  checkEndpoint("progress", "progress", (body) =>
    Number.isFinite(body?.currentWeightKg) && Number.isInteger(body?.streakCount) &&
    body.streakCount >= 0 && body.goalType === "weight_loss", token);
  sleep(1);
}
