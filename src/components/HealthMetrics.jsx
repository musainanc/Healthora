import { useTranslation } from "react-i18next";
import { getLocale } from "../services/i18n";
import DashboardIcon from "./DashboardIcon";
import { formatDashboardNumber } from "../services/dashboardGoals";

export default function HealthMetrics({ profile, targetCaloriesKcal }) {
  const { t, i18n } = useTranslation();
  const formatNumber = (value, digits = 0) => formatDashboardNumber(value, digits, getLocale(i18n.resolvedLanguage));
  // Localize the existing fixture label without changing its data contract or classifying measurements.
  const classification = profile.bmiClassification === "Normal aralık"
    ? t("metrics.normalRange")
    : profile.bmiClassification || t("common.unavailable");
  const metrics = [
    {
      label: t("metrics.bmi"),
      shortLabel: "BMI",
      value: formatNumber(profile.bmiKgPerM2, 1),
      unit: "kg/m²",
      detail: `${formatNumber(profile.weightKg, 1)} kg · ${formatNumber(profile.heightCm)} cm`,
      icon: "scale",
    },
    {
      label: t("metrics.classification"),
      value: classification,
      detail: t("metrics.classificationDetail"),
      icon: "heart",
      variant: "classification",
    },
    {
      label: t("metrics.bmr"),
      shortLabel: "BMR",
      value: formatNumber(profile.bmrKcal),
      unit: t("common.kcalPerDay"),
      detail: t("metrics.bmrDetail"),
      icon: "flame",
    },
    {
      label: t("metrics.calorieTarget"),
      value: formatNumber(targetCaloriesKcal),
      unit: t("common.kcalPerDay"),
      detail: t("metrics.calorieDetail"),
      icon: "target",
    },
  ];

  return (
    <section aria-labelledby="health-metrics-title">
      <div className="dashboard-section-heading">
        <h2 id="health-metrics-title">{t("metrics.title")}</h2>
        <span className="dashboard-muted">{t("metrics.subtitle")}</span>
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
