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

function WeightPlot({ points, kg, locale, targetWeightKg }) {
  const { t } = useTranslation();
  const first = points[0][0];
  const last = points.at(-1)[0];
  const hasTarget = Number.isFinite(targetWeightKg);
  const values = [...points.map(([, weight]) => weight), ...(hasTarget ? [targetWeightKg] : [])];
  const dataMin = Math.min(...values);
  const dataMax = Math.max(...values);
  const min = Math.max(0, Math.floor(dataMin * 2) / 2 - 0.5);
  const max = Math.ceil(dataMax * 2) / 2 + 0.5;
  const x = (day) => first === last ? 50 : 100 * (day - first) / (last - first);
  const y = (weight) => 100 * (weight - min) / (max - min);
  const date = new Intl.DateTimeFormat(locale, { dateStyle: "long", timeZone: "UTC" });
  const axisDate = new Intl.DateTimeFormat(locale, { day: "numeric", month: "short", timeZone: "UTC" });
  const line = points.map(([day, weight]) => `${x(day)},${100 - y(weight)}`).join(" ");

  return (
    <figure className="weight-chart">
      <div className="weight-chart-grid" aria-hidden="true">
        <div className="weight-chart-scale">
          {[max, (max + min) / 2, min].map((value) => <span key={value}>{formatDashboardNumber(value, 1, locale)}</span>)}
        </div>
        <div className="weight-chart-plot">
          <svg className="weight-chart-lines" viewBox="0 0 100 100" preserveAspectRatio="none">
            <line x1="0" x2="100" y1="0" y2="0" className="weight-chart-gridline" />
            <line x1="0" x2="100" y1="50" y2="50" className="weight-chart-gridline" />
            <line x1="0" x2="100" y1="100" y2="100" className="weight-chart-gridline" />
            {hasTarget && <line x1="0" x2="100" y1={100 - y(targetWeightKg)} y2={100 - y(targetWeightKg)} className="weight-chart-target" />}
            {points.length > 1 && <polyline points={line} className="weight-chart-path" />}
          </svg>
          {hasTarget && (
            <span className="weight-chart-target-label" style={{ bottom: `${y(targetWeightKg)}%` }}>
              {t("goalView.target", { value: formatDashboardNumber(targetWeightKg, 2, locale) })}
            </span>
          )}
          {points.map(([day, weight], index) => (
            <span className={`weight-chart-point${index === points.length - 1 ? " is-latest" : ""}`} key={day} style={{
              left: `${x(day)}%`,
              bottom: `${y(weight)}%`,
            }} />
          ))}
        </div>
        <div className="weight-chart-dates">
          <time dateTime={new Date(first).toISOString().slice(0, 10)}>{axisDate.format(first)}</time>
          {first !== last && <time dateTime={new Date(last).toISOString().slice(0, 10)}>{axisDate.format(last)}</time>}
        </div>
      </div>
      <figcaption className="weight-chart-caption">{t("progress.dailyWeight")}</figcaption>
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

export default function WeightTrend({ measurements, goal, historyFailed }) {
  const { t, i18n } = useTranslation();
  const locale = getLocale(i18n.resolvedLanguage);
  const kg = (value) => `${formatDashboardNumber(value, 2, locale)} kg`;
  const points = dailyWeightPoints(measurements ?? []);

  return (
    <div className="weight-trend">
      {points.length > 0 && <WeightPlot points={points} kg={kg} locale={locale} targetWeightKg={goal?.targetWeightKg} />}
      {measurements?.length === 0 && <p className="hl-muted weight-trend-empty">{t("progress.noWeights")}</p>}
      {measurements === null && !historyFailed && <p role="status" className="hl-status">{t("progress.loadingWeights")}</p>}
    </div>
  );
}
