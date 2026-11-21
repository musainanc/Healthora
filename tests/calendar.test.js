import assert from "node:assert/strict";
import test from "node:test";
import { getCalendarToday, getMonthDays, shiftMonth, watchCalendarDay } from "../src/components/calendarDates.js";
import { getMockCalendarSummaries } from "../src/services/dashboardData.js";
import apiContract from "./fixtures/api-contract.json" with { type: "json" };

test("uses the Istanbul calendar date on both sides of local midnight", () => {
  for (const { timestamp, date } of apiContract.istanbulMidnight) {
    assert.equal(getCalendarToday(new Date(timestamp)).toISOString(), `${date}T00:00:00.000Z`, timestamp);
  }
});

test("starts weeks on Monday and includes leap day", () => {
  const days = getMonthDays(new Date("2024-02-22T00:00:00Z"));
  assert.deepEqual(days.slice(0, 3), [null, null, null]);
  assert.deepEqual(days.slice(3).map((day) => day.getUTCDate()),
    Array.from({ length: 29 }, (_, index) => index + 1));
});

test("places a month starting on Sunday in the final column", () => {
  const days = getMonthDays(new Date("2026-02-01T00:00:00Z"));
  assert.deepEqual(days.slice(0, 6), Array(6).fill(null));
  assert.equal(days[6].getUTCDate(), 1);
  assert.equal(days.length, 34);
});

test("changes months across year boundaries without day overflow", () => {
  const december = new Date("2025-12-31T00:00:00Z");
  const january = shiftMonth(december, 1);
  assert.equal(january.toISOString(), "2026-01-01T00:00:00.000Z");
  assert.equal(shiftMonth(january, -1).toISOString(), "2025-12-01T00:00:00.000Z");
  assert.equal(shiftMonth(new Date("2026-01-31T00:00:00Z"), 1).getUTCMonth(), 1);
});

test("provides sample summaries for today and earlier dates across a year boundary", () => {
  const summaries = getMockCalendarSummaries(new Date("2027-01-01T00:00:00Z"));

  assert.deepEqual([...summaries.keys()], ["2027-01-01", "2026-12-30", "2026-12-27"]);
  assert.deepEqual(summaries.get("2027-01-01"), {
    waterIntakeMl: 1500,
    consumedCaloriesKcal: 1420,
    weightKg: 72,
  });
  assert.ok(summaries.get("2026-12-30").weightKg > 0);
  assert.equal(summaries.get("2026-12-31"), undefined);
  assert.equal(summaries.get("2027-01-02"), undefined);
});

test("refreshes the Istanbul day at midnight and when returning to the page", () => {
  const browser = new EventTarget();
  browser.document = new EventTarget();
  let now = new Date("2026-12-31T20:59:59.500Z");
  let scheduled;
  browser.setTimeout = (callback, delay) => {
    scheduled = { callback, delay };
    return 1;
  };
  browser.clearTimeout = () => { scheduled = undefined; };
  const dates = [];
  const stop = watchCalendarDay((day) => dates.push(day.toISOString().slice(0, 10)), browser, () => now);

  assert.equal(scheduled.delay, 500);
  now = new Date("2026-12-31T21:00:00Z");
  scheduled.callback();
  now = new Date("2027-01-01T21:03:00Z");
  browser.document.dispatchEvent(new Event("visibilitychange"));
  now = new Date("2027-01-02T21:07:00Z");
  browser.dispatchEvent(new Event("focus"));
  now = new Date("2027-01-03T21:01:00Z");
  browser.dispatchEvent(new Event("pageshow"));
  assert.deepEqual(dates, ["2026-12-31", "2027-01-01", "2027-01-02", "2027-01-03", "2027-01-04"]);

  stop();
  assert.equal(scheduled, undefined);
  browser.dispatchEvent(new Event("focus"));
  assert.equal(dates.length, 5);
});
