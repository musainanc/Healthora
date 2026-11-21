import { useTranslation } from "react-i18next";
import { getLocale } from "../services/i18n";
import { formatDashboardNumber } from "../services/dashboardGoals";
import DashboardIcon from "./DashboardIcon";

export default function DailySummary({ weightKg, activePlan, streakDays }) {
  const { t, i18n } = useTranslation();
  const locale = getLocale(i18n.resolvedLanguage);
  const hasWeight = Number.isFinite(weightKg);
  const hasPlan = Boolean(activePlan);
  const hasStreak = hasPlan && Number.isSafeInteger(streakDays) && streakDays >= 0;
  const streak = hasStreak
    ? new Intl.NumberFormat(locale, { style: "unit", unit: "day", unitDisplay: "long" }).format(streakDays)
    : null;

  return (
    <section aria-labelledby="daily-summary-title">
      <div className="dashboard-section-heading">
        <h2 id="daily-summary-title">{t("summary.title")}</h2>
      </div>
      <div className="daily-summary-grid">
        <article className="dashboard-card daily-summary-card">
          <div className="dashboard-card-label">
            <span className="dashboard-icon-tile"><DashboardIcon name="scale" /></span>
            <h3>{t("summary.latestWeight")}</h3>
          </div>
          {hasWeight ? (
            <p className="daily-summary-value">{formatDashboardNumber(weightKg, 1, locale)} kg</p>
          ) : <p className="dashboard-muted">{t("summary.noWeight")}</p>}
        </article>
        <article className="dashboard-card daily-summary-card">
          <div className="dashboard-card-label">
            <span className="dashboard-icon-tile"><DashboardIcon name="meals" /></span>
            <h3>{t("summary.activePlan")}</h3>
          </div>
          {hasPlan ? (
            <>
              <p className="daily-summary-plan">{activePlan.title || t("summary.planActive")}</p>
              {hasStreak && <p className="dashboard-muted">{t("summary.streak", { streak })}</p>}
            </>
          ) : <p className="dashboard-muted">{t("summary.noPlan")}</p>}
        </article>
      </div>
    </section>
  );
}
