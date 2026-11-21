import { randomUUID } from "node:crypto";
import { test as base } from "@playwright/test";
import { adminPool } from "./database.js";
import { frontendOrigin } from "./endpoints.js";
import { displayName, fixtureUid } from "./identity.js";

export const test = base.extend({
  localNetwork: [async ({ context }, runTest) => {
    await context.route("**/*", (route) => {
      return new URL(route.request().url()).origin === frontendOrigin
        ? route.continue()
        : route.abort("blockedbyclient");
    });
    await runTest();
  }, { auto: true }],
  account: async ({ baseURL }, runTest) => {
    if (baseURL !== frontendOrigin) throw new Error("E2E accounts require the local test frontend.");
    const email = "t06-" + randomUUID().replaceAll("-", "") + "@example.test";
    try {
      await runTest({ email, displayName, password: "SyntheticPassword123" });
    } finally {
      const pool = adminPool();
      try {
        await pool.query("DELETE FROM public.app_users WHERE firebase_uid = $1", [fixtureUid(email)]);
      } finally {
        await pool.end();
      }
    }
  },
});
