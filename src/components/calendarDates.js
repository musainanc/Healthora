const istanbulDateFormat = new Intl.DateTimeFormat("en-CA", {
  timeZone: "Europe/Istanbul",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});

export function getCalendarToday(now = new Date()) {
  // Store calendar dates at UTC midnight so device time zones cannot shift the day.
  const parts = Object.fromEntries(istanbulDateFormat.formatToParts(now).map(({ type, value }) => [type, value]));
  return new Date(`${parts.year.padStart(4, "0")}-${parts.month}-${parts.day}T00:00:00Z`);
}

export function shiftMonth(date, offset) {
  return new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth() + offset, 1));
}

export function getMonthDays(month) {
  const first = shiftMonth(month, 0);
  const leadingDays = (first.getUTCDay() + 6) % 7;
  const last = new Date(shiftMonth(month, 1).getTime() - 1);
  const days = Array.from({ length: last.getUTCDate() }, (_, index) => (
    new Date(Date.UTC(first.getUTCFullYear(), first.getUTCMonth(), index + 1))
  ));

  return [...Array(leadingDays).fill(null), ...days];
}

export function watchCalendarDay(onDay, browser = window, now = () => new Date()) {
  let timer;

  function refresh() {
    browser.clearTimeout(timer);
    const currentTime = now();
    onDay(getCalendarToday(currentTime));
    // Align checks to a minute boundary so Istanbul midnight is picked up on time.
    timer = browser.setTimeout(refresh, 60_000 - currentTime.getTime() % 60_000);
  }

  browser.addEventListener("focus", refresh);
  browser.addEventListener("pageshow", refresh);
  browser.document.addEventListener("visibilitychange", refresh);
  refresh();

  return () => {
    browser.clearTimeout(timer);
    browser.removeEventListener("focus", refresh);
    browser.removeEventListener("pageshow", refresh);
    browser.document.removeEventListener("visibilitychange", refresh);
  };
}
