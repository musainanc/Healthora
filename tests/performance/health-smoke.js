import { sleep } from "k6";
import { thresholds, workload } from "./config.js";
import { checkEndpoint } from "./requests.js";

export const options = {
  ...workload(__ENV.PERF_SMOKE === "1"),
  thresholds: thresholds(["health"]),
};

export default function () {
  checkEndpoint("health", "health", (body) => body?.status === "ok");
  sleep(1);
}
