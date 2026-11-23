import { check } from "k6";
import http from "k6/http";
import { resolveTarget } from "./config.js";

const origin = resolveTarget(__ENV.PERF_MODE, __ENV.PERF_BASE_URL);

export function checkEndpoint(name, path, assertPayload, token) {
  const tags = { endpoint: name, name };
  const response = http.get(origin + "/api/v1/" + path, {
    headers: token ? { Authorization: "Bearer " + token } : {},
    redirects: 0,
    timeout: "5s",
    responseCallback: http.expectedStatuses(200),
    tags,
  });
  check(response, {
    [`${name} returned 200 and the expected fixture data`]: (result) => {
      if (result.status !== 200) return false;
      try {
        return assertPayload(result.json());
      } catch {
        return false;
      }
    },
  }, tags);
}
