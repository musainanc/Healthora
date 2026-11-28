import assert from "node:assert/strict";
import test from "node:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { createServer } from "vite";

test("dashboard URLs show the matching view and expose one current menu item", async () => {
  const vite = await createServer({
    server: { middlewareMode: true, ws: false, watch: null },
    appType: "custom",
  });

  try {
    const { default: Dashboard } = await vite.ssrLoadModule("/src/components/Dashboard.jsx");
    const { default: i18n } = await vite.ssrLoadModule("/src/services/i18n.js");
    await i18n.changeLanguage("tr");
    const views = [
      ["#dashboard-main", "Genel Bakış"],
      ["#calendar", "Takvim"],
      ["#nutrition-plans", "Beslenme Programları"],
      ["#weight-goal", "Hedefim"],
      ["#assistant", "AI Asistanı"],
    ];
    for (const hash of ["", "#unknown", "#upcoming-features", ...views.map(([href]) => href)]) {
      globalThis.window = { location: { hash } };
      const html = renderToStaticMarkup(createElement(Dashboard, { user: { email: "private-address@example.test" } }));
      assert.ok(html.includes("Healthora üyesi"));
      assert.ok(!html.includes("private-address"));
      const activeHref = views.some(([href]) => href === hash) ? hash : "#dashboard-main";

      assert.equal(html.match(/aria-current="page"/g)?.length, 1);
      for (const [href, label] of views) {
        const active = href === activeHref;
        const current = active ? ' aria-current="page"' : "";
        // Each tab has a decorative icon, shown on phones, and its visible label.
        const link = new RegExp(`<a href="${href}"${current}><svg class="hl-icon dashboard-icon dashboard-nav-icon"[^>]*aria-hidden="true"[^>]*>.*?</svg><span>${label}</span></a>`);
        assert.match(html, link, `${hash}: ${label} link`);
        const hidden = active ? "" : ' hidden=""';
        assert.ok(html.includes(`data-dashboard-view="${href.slice(1)}"${hidden}>`), `${hash}: ${label} visibility`);
      }

      assert.ok(html.includes('id="calendar"'));
      assert.ok(!html.includes("upcoming-features"));
      assert.ok(!html.includes("Yakında"));
    }
  } finally {
    delete globalThis.window;
    await vite.close();
  }
});

test("the goal view shows the saved weight, target and server goal type", async () => {
  const vite = await createServer({
    server: { middlewareMode: true, ws: false, watch: null },
    appType: "custom",
  });

  try {
    const { default: Dashboard } = await vite.ssrLoadModule("/src/components/Dashboard.jsx");
    const { default: i18n } = await vite.ssrLoadModule("/src/services/i18n.js");
    await i18n.changeLanguage("tr");
    globalThis.window = { location: { hash: "#weight-goal" } };
    const accountEdits = { disabled: false, goalUnavailable: false, historyFailed: false, saveProfile() {} };
    const profile = { userId: "1", birthDate: "2000-01-01", heightCm: 181, activityLevel: "sedentary", weightKg: 80 };
    const savedData = { profile, goal: { goalType: "weight_loss", targetWeightKg: 75 }, measurements: [] };
    for (const [data, badge, current, target] of [
      [savedData, "Hedef: Kilo ver", "80", "75 kg"],
      [{ ...savedData, goal: null }, "Hedef belirle", "80", "—"],
      [{ ...savedData, goal: { goalType: "maintenance", targetWeightKg: null } }, "Hedef: Kilomu koru", "80", "—"],
      [{ ...savedData, profile: { ...profile, weightKg: null } }, "Hedef: Kilo ver", null, "75 kg"],
    ]) {
      const html = renderToStaticMarkup(createElement(Dashboard, { data, accountEdits }));
      assert.match(html, /<h1 id="weight-goal-title">Hedefim<\/h1>/);
      assert.ok(html.includes(badge), badge);
      const currentValue = html.match(/<p class="weight-current-value hl-num">(.*?)<\/p>/)?.[1];
      assert.equal(currentValue, current === null ? "—" : `${current}<small> kg</small>`);
      assert.match(html, new RegExp(`<span class="weight-target-value hl-num">${target}</span>`));
      const input = html.match(/<input[^>]*id="measurement-kg"[^>]*>/)?.[0];
      assert.ok(input, "measurement input");
      assert.ok(!input.toLowerCase().includes("readonly"));
      assert.ok(!html.includes('id="goal-strategy"'));
      assert.ok(!html.includes('id="height-cm"'));
      assert.ok(!html.includes("profile-exclusions"));
    }

    const signedOutHtml = renderToStaticMarkup(createElement(Dashboard, { data: savedData }));
    assert.ok(!signedOutHtml.includes('id="measurement-kg"'));
  } finally {
    delete globalThis.window;
    await vite.close();
  }
});
