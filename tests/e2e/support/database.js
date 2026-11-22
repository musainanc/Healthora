import { localTestConnectionString } from "../../../backend/test/helpers/test-database.js";
import { createPool } from "../../../backend/src/db/pool.js";

export function databaseUrl() {
  try {
    const input = new URL(process.env.T06_DATABASE_URL);
    if (!input.port) throw new Error("Missing database port.");
    const url = new URL(localTestConnectionString(input.href));
    if (url.pathname === "/healthora_e2e" && url.username === "healthora_e2e" && url.password) {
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
