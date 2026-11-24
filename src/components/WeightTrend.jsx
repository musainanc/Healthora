import { useTranslation } from "react-i18next";
import { formatDashboardNumber } from "../services/dashboardGoals";
import { getLocale } from "../services/i18n";
import { getCalendarToday } from "./calendarDates";
import "./dashboardProgress.css";

function dailyWeightPoints(measurements) {
  const points = new Map();
  // The API sends oldest first, including its creation-time and ID tie breakers.
  for (const measurement of measurements) {
    const day = getCalendarToday(new Date(measurement.measuredAt));
    points.set(day.getTime(), measurement.weightKg);
  }
  return [...points];
}

function WeightPlot({ points, kg, locale }) {
  const { t } = useTranslation();
  const first = points[0][0];
  const last = points.at(-1)[0];
  const dataMin = points.reduce((min, [, weight]) => Math.min(min, weight), Infinity);
  const dataMax = points.reduce((max, [, weight]) => Math.max(max, weight), -Infinity);
  const min = Math.max(0, Math.floor(dataMin * 2) / 2 - 0.5);
  const max = Math.ceil(dataMax * 2) / 2 + 0.5;
  const date = new Intl.DateTimeFormat(locale, { dateStyle: "long", timeZone: "UTC" });
  const axisDate = new Intl.DateTimeFormat(locale, { dateStyle: "medium", timeZone: "UTC" });

  return (
    <figure className="weight-chart">
      <figcaption>{t("progress.dailyWeight")}</figcaption>
      <div className="weight-chart-grid" aria-hidden="true">
        <div className="weight-chart-scale">
          {[max, (max + min) / 2, min].map((value) => <span key={value}>{kg(value)}</span>)}
        </div>
        <div className="weight-chart-plot">
          {points.map(([day, weight]) => (
            <span className="weight-chart-point" key={day} style={{
              left: `${first === last ? 50 : 100 * (day - first) / (last - first)}%`,
              bottom: `${100 * (weight - min) / (max - min)}%`,
            }} />
          ))}
        </div>
        <div className="weight-chart-dates">
          <time dateTime={new Date(first).toISOString().slice(0, 10)}>{axisDate.format(first)}</time>
          {first !== last && <time dateTime={new Date(last).toISOString().slice(0, 10)}>{axisDate.format(last)}</time>}
        </div>
      </div>
      <details className="weight-chart-values">
        <summary>{t("progress.chartValues")}</summary>
        <ul role="list">
          {points.map(([day, weight]) => (
            <li key={day}>
              <time dateTime={new Date(day).toISOString().slice(0, 10)}>{date.format(day)}</time>
              <span>{kg(weight)}</span>
            </li>
          ))}
        </ul>
      </details>
    </figure>
  );
}

export default function WeightTrend({ measurements, currentWeightKg, goal, historyFailed }) {
  const { t, i18n } = useTranslation();
  const locale = getLocale(i18n.resolvedLanguage);
  const kg = (value) => `${formatDashboardNumber(value, 2, locale)} kg`;
  const points = dailyWeightPoints(measurements ?? []);
  const latestWeight = measurements ? measurements.at(-1)?.weightKg : currentWeightKg;
  const values = [
    ["summary.latestWeight", latestWeight],
    ["progress.startingWeight", goal?.goalStartWeightKg],
    ["goals.targetWeight", goal?.targetWeightKg],
  ];

  return (
    <section className="weight-trend" aria-labelledby="weight-trend-title">
      <h3 id="weight-trend-title">{t("progress.weightTrend")}</h3>
      <dl className="weight-trend-metrics">
        {values.map(([label, value]) => (
          <div key={label}>
            <dt>{t(label)}</dt>
            <dd>{Number.isFinite(value) ? kg(value) : t("common.unavailable")}</dd>
          </div>
        ))}
      </dl>
      {points.length > 0 && <WeightPlot points={points} kg={kg} locale={locale} />}
      {measurements?.length === 0 && <p className="dashboard-muted">{t("progress.noWeights")}</p>}
      {measurements === null && !historyFailed && <p role="status">{t("progress.loadingWeights")}</p>}
    </section>
  );
}
