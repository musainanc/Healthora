import DashboardIcon from "./DashboardIcon";
import { formatDashboardNumber } from "../services/dashboardGoals";

function DailySummaryCard({ title, icon, value, target, unit, detail, variant }) {
  const progressPercent = target > 0 ? Math.max(0, Math.min(100, Math.round((value / target) * 100))) : 0;

  return (
    <article className={`dashboard-card daily-summary-card daily-summary-card--${variant}`}>
      <div className="daily-summary-content">
        <div className="dashboard-card-label">
          <span className="dashboard-icon-tile"><DashboardIcon name={icon} /></span>
          <h3>{title}</h3>
        </div>
        <p className="daily-summary-value">
          {formatDashboardNumber(value)} <span>{unit}</span>
        </p>
        <p className="dashboard-muted">{formatDashboardNumber(target)} {unit} günlük hedef</p>
        <p className="daily-summary-detail">{detail}</p>
      </div>
      <div
        className="daily-progress"
        role="progressbar"
        aria-label={`${title} hedefinin tamamlanması`}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={progressPercent}
        aria-valuetext={`%${progressPercent}; ${formatDashboardNumber(value)} / ${formatDashboardNumber(target)} ${unit}`}
      >
        <svg viewBox="0 0 100 100" aria-hidden="true">
          <circle className="daily-progress-track" cx="50" cy="50" r="42" />
          <circle
            className="daily-progress-fill"
            cx="50" cy="50" r="42" pathLength="100"
            strokeDasharray={`${progressPercent} 100`}
          />
        </svg>
        <span>%{progressPercent}<small>tamamlandı</small></span>
      </div>
    </article>
  );
}

export default function DailySummary({ dailySummary, targetCaloriesKcal }) {
  const { consumedCaloriesKcal, waterIntakeMl, waterTargetMl } = dailySummary;
  const remainingCaloriesKcal = targetCaloriesKcal - consumedCaloriesKcal;
  const remainingWaterMl = Math.max(0, waterTargetMl - waterIntakeMl);

  return (
    <section aria-labelledby="daily-summary-title">
      <div className="dashboard-section-heading">
        <h2 id="daily-summary-title">Bugünün özeti</h2>
        <span className="dashboard-muted">Küçük adımlar, sürdürülebilir alışkanlıklar</span>
      </div>
      <div className="daily-summary-grid">
        <DailySummaryCard
          title="Günlük kalori"
          icon="flame"
          value={consumedCaloriesKcal}
          target={targetCaloriesKcal}
          unit="kcal"
          variant="calories"
          detail={remainingCaloriesKcal >= 0
            ? `${formatDashboardNumber(remainingCaloriesKcal)} kcal hedefe kalan`
            : `${formatDashboardNumber(Math.abs(remainingCaloriesKcal))} kcal hedefin üzerinde`}
        />
        <DailySummaryCard
          title="Su tüketimi"
          icon="water"
          value={waterIntakeMl}
          target={waterTargetMl}
          unit="ml"
          variant="water"
          detail={remainingWaterMl > 0
            ? `${formatDashboardNumber(remainingWaterMl)} ml hedefe kalan`
            : "Günlük su hedefine ulaşıldı"}
        />
      </div>
    </section>
  );
}
