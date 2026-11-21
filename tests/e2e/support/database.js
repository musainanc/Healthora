import { localTestConnectionString } from "../../../backend/integration-tests/local-database.js";
import { createPool } from "../../../backend/src/db/pool.js";

export function databaseUrl() {
  try {
    const url = new URL(localTestConnectionString(process.env.T06_DATABASE_URL));
    if (url.pathname === "/healthora_e2e" && url.username === "healthora_e2e" && url.port && url.password) {
      return url.href;
    }
  } catch {
    // Report this suite's variable name when the shared guard rejects the URL.
  }
  throw new Error("Set T06_DATABASE_URL to a dedicated local healthora_e2e database with the matching role, port and password, without URL query parameters.");
}

export function adminPool() {
  return createPool({ connectionString: databaseUrl(), ssl: false });
}
