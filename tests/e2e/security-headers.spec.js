import { expect } from "@playwright/test";
import { test } from "./support/fixtures.js";

// The other specs fail on any CSP violation. This one proves the policy they run under is the
// production policy from vite.config.js, served by the same `vite preview` server as staging.
test("the production build is served with the security headers that the other journeys run under",
  async ({ page }) => {
    test.skip(process.env.E2E_DEV_SERVER === "1", "The Vite dev server sends no security headers.");
    const response = await page.goto("/");
    const headers = response.headers();
    const policy = headers["content-security-policy"] ?? "";
    for (const directive of ["default-src 'self'", "script-src 'self'", "style-src 'self'", "object-src 'none'",
      "frame-ancestors 'none'", "https://identitytoolkit.googleapis.com", "https://securetoken.googleapis.com"]) {
      expect(policy).toContain(directive);
    }
    expect(policy).not.toContain("unsafe-inline");
    expect(headers).toMatchObject({
      "x-content-type-options": "nosniff",
      "x-frame-options": "DENY",
      "referrer-policy": "strict-origin-when-cross-origin",
      "cross-origin-opener-policy": "same-origin",
      "cross-origin-resource-policy": "same-origin",
      "strict-transport-security": "max-age=31536000",
    });
    await expect(page.getByRole("button", { name: "Log In", exact: true })).toBeVisible();
  });
