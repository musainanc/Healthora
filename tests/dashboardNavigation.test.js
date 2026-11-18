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
      ["#weight-goal", "Hedefim"],
      ["#upcoming-features", "Yakında"],
    ];
    for (const hash of ["", "#unknown", ...views.map(([href]) => href)]) {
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
      assert.ok(html.includes('id="weight-goal"'));
      assert.ok(html.includes('id="upcoming-features"'));
    }
  } finally {
    delete globalThis.window;
    await vite.close();
  }
});

test("measurement fields show placeholders for demo defaults and retain supplied values", async () => {
  const vite = await createServer({
    server: { middlewareMode: true, ws: false, watch: null },
    appType: "custom",
  });

  try {
    const { default: Dashboard } = await vite.ssrLoadModule("/src/components/Dashboard.jsx");
    const { default: i18n } = await vite.ssrLoadModule("/src/services/i18n.js");
    await i18n.changeLanguage("tr");
    const { mockDashboardData } = await vite.ssrLoadModule("/src/services/dashboardData.js");
    const suppliedData = {
      ...mockDashboardData,
      isMock: false,
      profile: { ...mockDashboardData.profile, weightKg: 80, heightCm: 181 },
      goal: { ...mockDashboardData.goal, type: "lose", targetWeightKg: 75 },
    };
    for (const [data, current, target, height, selected] of [
      [undefined, "", "", "", null],
      [suppliedData, "80", "75", "181", "lose"],
      [{ ...suppliedData, goal: null }, "80", "", "181", null],
      [{ ...suppliedData, goal: { ...suppliedData.goal, type: "maintain", targetWeightKg: 80 } }, "80", "80", "181", "maintain"],
    ]) {
      const html = renderToStaticMarkup(createElement(Dashboard, { data }));
      assert.match(html, /<legend[^>]*>Lütfen hedefinizi seçin<\/legend>/);
      const radios = Array.from(html.matchAll(/<input[^>]*name="weight-goal-type"[^>]*>/g), ([input]) => input);
      assert.equal(radios.length, 3);
      const checked = radios.filter((input) => input.includes('checked=""'));
      assert.deepEqual(checked.map((input) => input.match(/value="([^"]+)"/)[1]), selected ? [selected] : []);
      for (const [id, placeholder, value] of [
        ["height-cm", "Boyunuzu cm cinsinden girin", height],
        ["current-weight-kg", "Mevcut kilonuzu girin", current],
        ["target-weight-kg", "Hedef kilonuzu girin", target],
      ]) {
        const input = html.match(new RegExp(`<input[^>]*id="${id}"[^>]*>`))?.[0];
        assert.ok(input?.includes(`placeholder="${placeholder}"`), id);
        assert.ok(input.includes(`value="${value}"`), id);
        if (id === "target-weight-kg") {
          assert.equal(input.toLowerCase().includes('readonly=""'), selected === "maintain");
        }
      }
    }
  } finally {
    await vite.close();
  }
});
