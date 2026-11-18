import { useState } from "react";
import { useTranslation } from "react-i18next";
import { getLocale } from "../services/i18n";
import DashboardIcon from "./DashboardIcon";
import { getMonthDays, shiftMonth } from "./calendarDates";
import { getMockCalendarSummaries } from "../services/dashboardData";
import { formatDashboardNumber } from "../services/dashboardGoals";
import "./dashboardCalendar.css";

const summaryMetrics = [
  { field: "waterIntakeMl", labelKey: "summary.water", unit: "ml", icon: "water" },
  { field: "consumedCaloriesKcal", labelKey: "calendar.calories", unit: "kcal", icon: "flame" },
  { field: "weightKg", labelKey: "calendar.weight", unit: "kg", icon: "scale", fractionDigits: 1 },
];

export default function DashboardCalendar({ today, onRefreshToday }) {
  const { t, i18n } = useTranslation();
  const locale = getLocale(i18n.resolvedLanguage);
  const monthFormat = new Intl.DateTimeFormat(locale, { month: "long", year: "numeric", timeZone: "UTC" });
  const dayFormat = new Intl.DateTimeFormat(locale, { dateStyle: "full", timeZone: "UTC" });
  const weekdayFormat = new Intl.DateTimeFormat(locale, { weekday: "short", timeZone: "UTC" });
  const weekdays = Array.from({ length: 7 }, (_, index) => weekdayFormat.format(new Date(Date.UTC(2024, 0, 1 + index))));
  const [chosenDay, setChosenDay] = useState(null);
  const [chosenMonth, setChosenMonth] = useState(null);
  const [summaries] = useState(() => getMockCalendarSummaries(today));
  const selectedDay = chosenDay ?? today;
  const visibleMonth = chosenMonth ?? today;
  const selectedDate = selectedDay.toISOString().slice(0, 10);
  const summary = summaries.get(selectedDate);

  function returnToToday() {
    onRefreshToday();
    setChosenDay(null);
    setChosenMonth(null);
  }

  return (
    <section id="calendar" aria-labelledby="calendar-title">
      <div className="dashboard-section-heading">
        <h2 id="calendar-title">{t("calendar.title")}</h2>
      </div>
      <div className="dashboard-calendar-layout">
        <div className="dashboard-card dashboard-calendar-card">
          <div className="dashboard-calendar-toolbar">
            <h3 aria-live="polite">{monthFormat.format(visibleMonth)}</h3>
            <div className="dashboard-calendar-controls">
              <button type="button" className="dashboard-calendar-today" onClick={returnToToday}>
                {t("calendar.today")}
              </button>
              <button type="button" aria-label={t("calendar.previousMonth")} onClick={() => setChosenMonth((month) => shiftMonth(month ?? today, -1))}>
                <DashboardIcon name="chevron-left" />
              </button>
              <button type="button" aria-label={t("calendar.nextMonth")} onClick={() => setChosenMonth((month) => shiftMonth(month ?? today, 1))}>
                <DashboardIcon name="chevron-right" />
              </button>
            </div>
          </div>
          <div className="dashboard-calendar-grid" aria-hidden="true">
            {weekdays.map((day) => <span key={day}>{day}</span>)}
          </div>
          <div className="dashboard-calendar-grid" role="group" aria-label={t("calendar.daySelection")}>
            {getMonthDays(visibleMonth).map((day, index) => {
              if (!day) return <span key={index} aria-hidden="true" />;

              const date = day.toISOString().slice(0, 10);
              const hasSummary = summaries.has(date);

              return (
                <button
                  key={date}
                  type="button"
                  aria-label={hasSummary ? t("calendar.recordDate", { date: dayFormat.format(day) }) : dayFormat.format(day)}
                  aria-current={day.getTime() === today.getTime() ? "date" : undefined}
                  aria-pressed={date === selectedDate}
                  onClick={() => {
                    setChosenDay(day);
                    setChosenMonth(visibleMonth);
                  }}
                >
                  {day.getUTCDate()}
                  {hasSummary && <span className="dashboard-calendar-record-dot" aria-hidden="true" />}
                </button>
              );
            })}
          </div>
          <ul className="dashboard-calendar-legend dashboard-muted" aria-label={t("calendar.legend")}>
            <li><span className="dashboard-calendar-record-dot" aria-hidden="true" />{t("calendar.sampleRecord")}</li>
            <li className="dashboard-calendar-legend-today">{t("calendar.todayLegend")}</li>
            <li><span className="dashboard-calendar-legend-selected" aria-hidden="true" />{t("calendar.selectedDay")}</li>
          </ul>
        </div>
        <section className="dashboard-card dashboard-calendar-selection" aria-labelledby="calendar-summary-title">
          <h3 id="calendar-summary-title">{t("calendar.summary")}</h3>
          <p className="dashboard-muted">{t("calendar.sampleNotice")}</p>
          <div aria-live="polite" aria-atomic="true">
            <time dateTime={selectedDate}>{dayFormat.format(selectedDay)}</time>
            {summary ? (
              <dl className="dashboard-calendar-metrics">
                {summaryMetrics.map(({ field, labelKey, unit, icon, fractionDigits }) => (
                  <div key={field}>
                    <dt><DashboardIcon name={icon} />{t(labelKey)}</dt>
                    <dd>{formatDashboardNumber(summary[field], fractionDigits, locale)} {unit}</dd>
                  </div>
                ))}
              </dl>
            ) : (
              <p className="dashboard-calendar-empty">{t("calendar.empty")}</p>
            )}
          </div>
        </section>
      </div>
    </section>
  );
}
