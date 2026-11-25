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
        assert.ok(html.includes(`<a href="${href}"${current}>${label}</a>`), `${hash}: ${label} link`);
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

test("goal fields show the saved account values and the server goal type", async () => {
  const vite = await createServer({
    server: { middlewareMode: true, ws: false, watch: null },
    appType: "custom",
  });

  try {
    const { default: Dashboard } = await vite.ssrLoadModule("/src/components/Dashboard.jsx");
    const { default: i18n } = await vite.ssrLoadModule("/src/services/i18n.js");
    await i18n.changeLanguage("tr");
    globalThis.window = { location: { hash: "#weight-goal" } };
    const accountEdits = { disabled: false, goalUnavailable: false, historyFailed: false };
    const profile = { userId: "1", birthDate: "2000-01-01", heightCm: 181, activityLevel: "sedentary", weightKg: 80 };
    const savedData = { profile, goal: { goalType: "weight_loss", targetWeightKg: 75 }, measurements: [] };
    for (const [data, current, target, height, selected] of [
      [savedData, "80", "75", "181", "lose"],
      [{ ...savedData, goal: null }, "80", "", "181", null],
      [{ ...savedData, goal: { goalType: "maintenance", targetWeightKg: null } }, "80", "", "181", "maintain"],
      [{ ...savedData, profile: { ...profile, weightKg: null } }, "", "75", "181", "lose"],
    ]) {
      const html = renderToStaticMarkup(createElement(Dashboard, { data, accountEdits }));
      assert.match(html, /<legend[^>]*>Lütfen hedefinizi seçin<\/legend>/);
      const radios = Array.from(html.matchAll(/<input[^>]*name="weight-goal-type"[^>]*>/g), ([input]) => input);
      assert.equal(radios.length, 3);
      const checked = radios.filter((input) => input.includes('checked=""'));
      assert.deepEqual(checked.map((input) => input.match(/value="([^"]+)"/)[1]), selected ? [selected] : []);
      for (const [id, value] of [["heightCm", height], ["current-weight-kg", current], ["target-weight-kg", target]]) {
        const input = html.match(new RegExp(`<input[^>]*id="${id}"[^>]*>`))?.[0];
        assert.ok(input?.includes(`value="${value}"`), id);
        assert.equal(input.toLowerCase().includes('readonly=""'), id === "current-weight-kg", id);
      }
      assert.ok(!html.includes('id="goal-strategy"'));
      assert.ok(!html.includes('id="height-cm"'));
    }

    const signedOutHtml = renderToStaticMarkup(createElement(Dashboard, { data: savedData }));
    assert.ok(!signedOutHtml.includes('name="weight-goal-type"'));
  } finally {
    delete globalThis.window;
    await vite.close();
  }
});
