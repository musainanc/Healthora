import DashboardIcon from "./DashboardIcon";
import { formatDashboardNumber } from "../services/dashboardGoals";

export default function HealthMetrics({ profile, targetCaloriesKcal }) {
  const metrics = [
    {
      label: "Vücut kitle indeksi",
      shortLabel: "BMI",
      value: formatDashboardNumber(profile.bmiKgPerM2, 1),
      unit: "kg/m²",
      detail: `${formatDashboardNumber(profile.weightKg, 1)} kg · ${formatDashboardNumber(profile.heightCm, 1)} cm`,
      icon: "scale",
    },
    {
      label: "BMI sınıflandırması",
      value: profile.bmiClassification,
      detail: "Genel sınıflandırma · tanı değildir",
      icon: "heart",
      variant: "classification",
    },
    {
      label: "Bazal metabolizma",
      shortLabel: "BMR",
      value: formatDashboardNumber(profile.bmrKcal),
      unit: "kcal/gün",
      detail: "Dinlenme durumundaki enerji",
      icon: "flame",
    },
    {
      label: "Günlük kalori hedefi",
      value: formatDashboardNumber(targetCaloriesKcal),
      unit: "kcal/gün",
      detail: "Bu oturumdaki kilo hedefi",
      icon: "target",
    },
  ];

  return (
    <section aria-labelledby="health-metrics-title">
      <div className="dashboard-section-heading">
        <h2 id="health-metrics-title">Sağlık göstergeleri</h2>
        <span className="dashboard-muted">Bir bakışta genel görünüm</span>
      </div>
      <div className="health-metrics-grid">
        {metrics.map((metric) => (
          <article
            key={metric.label}
            className={`dashboard-card health-metric-card ${metric.variant ? `health-metric-card--${metric.variant}` : ""}`}
          >
            <div className="health-metric-top">
              <span className="dashboard-icon-tile"><DashboardIcon name={metric.icon} /></span>
              {metric.shortLabel && <span className="metric-abbreviation">{metric.shortLabel}</span>}
            </div>
            <h3>{metric.label}</h3>
            <p className="health-metric-value">
              {metric.value}{metric.unit && <span>{metric.unit}</span>}
            </p>
            <p className="dashboard-muted">{metric.detail}</p>
          </article>
        ))}
      </div>
    </section>
  );
}
