import { useState } from "react";
import DashboardIcon from "./DashboardIcon";
import { getMonthDays, shiftMonth } from "./calendarDates";
import { getMockCalendarSummaries } from "../services/dashboardData";
import { formatDashboardNumber } from "../services/dashboardGoals";
import "./dashboardCalendar.css";

const weekdays = ["Pzt", "Sal", "Çar", "Per", "Cum", "Cmt", "Paz"];
const monthFormat = new Intl.DateTimeFormat("tr-TR", {
  month: "long", year: "numeric", timeZone: "UTC",
});
const dayFormat = new Intl.DateTimeFormat("tr-TR", {
  dateStyle: "full", timeZone: "UTC",
});

const summaryMetrics = [
  { field: "waterIntakeMl", label: "Su tüketimi", unit: "ml", icon: "water" },
  { field: "consumedCaloriesKcal", label: "Kalori", unit: "kcal", icon: "flame" },
  { field: "weightKg", label: "Kilo", unit: "kg", icon: "scale", fractionDigits: 1 },
];

export default function DashboardCalendar({ today, onRefreshToday }) {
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
        <h2 id="calendar-title">Sağlık takvimin</h2>
      </div>
      <div className="dashboard-calendar-layout">
        <div className="dashboard-card dashboard-calendar-card">
          <div className="dashboard-calendar-toolbar">
            <h3 aria-live="polite">{monthFormat.format(visibleMonth)}</h3>
            <div className="dashboard-calendar-controls">
              <button type="button" className="dashboard-calendar-today" onClick={returnToToday}>
                Bugüne dön
              </button>
              <button type="button" aria-label="Önceki ay" onClick={() => setChosenMonth((month) => shiftMonth(month ?? today, -1))}>
                <DashboardIcon name="chevron-left" />
              </button>
              <button type="button" aria-label="Sonraki ay" onClick={() => setChosenMonth((month) => shiftMonth(month ?? today, 1))}>
                <DashboardIcon name="chevron-right" />
              </button>
            </div>
          </div>
          <div className="dashboard-calendar-grid" aria-hidden="true">
            {weekdays.map((day) => <span key={day}>{day}</span>)}
          </div>
          <div className="dashboard-calendar-grid" role="group" aria-label="Gün seçimi">
            {getMonthDays(visibleMonth).map((day, index) => {
              if (!day) return <span key={index} aria-hidden="true" />;

              const date = day.toISOString().slice(0, 10);
              const hasSummary = summaries.has(date);

              return (
                <button
                  key={date}
                  type="button"
                  aria-label={hasSummary ? `${dayFormat.format(day)}, örnek kayıt var` : dayFormat.format(day)}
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
          <ul className="dashboard-calendar-legend dashboard-muted" aria-label="Takvim işaretleri">
            <li><span className="dashboard-calendar-record-dot" aria-hidden="true" />Örnek kayıt</li>
            <li className="dashboard-calendar-legend-today">Altı çizili gün bugün</li>
            <li><span className="dashboard-calendar-legend-selected" aria-hidden="true" />Seçili gün</li>
          </ul>
        </div>
        <section className="dashboard-card dashboard-calendar-selection" aria-labelledby="calendar-summary-title">
          <h3 id="calendar-summary-title">Günlük özet</h3>
          <p className="dashboard-muted">Takvimdeki kayıtlar örnek veridir.</p>
          <div aria-live="polite" aria-atomic="true">
            <time dateTime={selectedDate}>{dayFormat.format(selectedDay)}</time>
            {summary ? (
              <dl className="dashboard-calendar-metrics">
                {summaryMetrics.map(({ field, label, unit, icon, fractionDigits }) => (
                  <div key={field}>
                    <dt><DashboardIcon name={icon} />{label}</dt>
                    <dd>{formatDashboardNumber(summary[field], fractionDigits)} {unit}</dd>
                  </div>
                ))}
              </dl>
            ) : (
              <p className="dashboard-calendar-empty">Bu güne ait kayıt bulunmuyor.</p>
            )}
          </div>
        </section>
      </div>
    </section>
  );
}
