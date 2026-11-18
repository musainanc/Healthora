import DashboardIcon from "./DashboardIcon";
import { useTranslation } from "react-i18next";
import { getLocale } from "../services/i18n";
import { formatDashboardNumber } from "../services/dashboardGoals";

function DailySummaryCard({ title, icon, value, target, unit, detail, variant }) {
  const { t, i18n } = useTranslation();
  const locale = getLocale(i18n.resolvedLanguage);
  const formatNumber = (number) => formatDashboardNumber(number, 0, locale);
  const progressPercent = target > 0 ? Math.max(0, Math.min(100, Math.round((value / target) * 100))) : 0;
  const percent = new Intl.NumberFormat(locale, { style: "percent" }).format(progressPercent / 100);

  return (
    <article className={`dashboard-card daily-summary-card daily-summary-card--${variant}`}>
      <div className="daily-summary-content">
        <div className="dashboard-card-label">
          <span className="dashboard-icon-tile"><DashboardIcon name={icon} /></span>
          <h3>{title}</h3>
        </div>
        <p className="daily-summary-value">
          {formatNumber(value)} <span>{unit}</span>
        </p>
        <p className="dashboard-muted">{t("summary.dailyTarget", { target: formatNumber(target), unit })}</p>
        <p className="daily-summary-detail">{detail}</p>
      </div>
      <div
        className="daily-progress"
        role="progressbar"
        aria-label={t("summary.progressLabel", { title })}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={progressPercent}
        aria-valuetext={t("summary.progressValue", { percent, value: formatNumber(value), target: formatNumber(target), unit })}
      >
        <svg viewBox="0 0 100 100" aria-hidden="true">
          <circle className="daily-progress-track" cx="50" cy="50" r="42" />
          <circle
            className="daily-progress-fill"
            cx="50" cy="50" r="42" pathLength="100"
            strokeDasharray={`${progressPercent} 100`}
          />
        </svg>
        <span>{percent}<small>{t("summary.completed")}</small></span>
      </div>
    </article>
  );
}

export default function DailySummary({ dailySummary, targetCaloriesKcal }) {
  const { t, i18n } = useTranslation();
  const formatNumber = (value) => formatDashboardNumber(value, 0, getLocale(i18n.resolvedLanguage));
  const { consumedCaloriesKcal, waterIntakeMl, waterTargetMl } = dailySummary;
  const remainingCaloriesKcal = targetCaloriesKcal - consumedCaloriesKcal;
  const remainingWaterMl = Math.max(0, waterTargetMl - waterIntakeMl);

  return (
    <section aria-labelledby="daily-summary-title">
      <div className="dashboard-section-heading">
        <h2 id="daily-summary-title">{t("summary.title")}</h2>
        <span className="dashboard-muted">{t("summary.subtitle")}</span>
      </div>
      <div className="daily-summary-grid">
        <DailySummaryCard
          title={t("summary.calories")}
          icon="flame"
          value={consumedCaloriesKcal}
          target={targetCaloriesKcal}
          unit="kcal"
          variant="calories"
          detail={remainingCaloriesKcal >= 0
            ? t("summary.remaining", { value: formatNumber(remainingCaloriesKcal), unit: "kcal" })
            : t("summary.overTarget", { value: formatNumber(Math.abs(remainingCaloriesKcal)), unit: "kcal" })}
        />
        <DailySummaryCard
          title={t("summary.water")}
          icon="water"
          value={waterIntakeMl}
          target={waterTargetMl}
          unit="ml"
          variant="water"
          detail={remainingWaterMl > 0
            ? t("summary.remaining", { value: formatNumber(remainingWaterMl), unit: "ml" })
            : t("summary.waterComplete")}
        />
      </div>
    </section>
  );
}
