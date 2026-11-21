import { useTranslation } from "react-i18next";
import { getLocale } from "../services/i18n";
import DashboardIcon from "./DashboardIcon";
import { formatDashboardNumber } from "../services/dashboardGoals";

export default function HealthMetrics({ profile, targetCaloriesKcal }) {
  const { t, i18n } = useTranslation();
  const formatNumber = (value, digits = 0) => formatDashboardNumber(value, digits, getLocale(i18n.resolvedLanguage));
  // Localize classification labels without changing the calculation service's data values.
  const classificationKeys = {
    "Düşük kilolu": "metrics.underweight", "Normal aralık": "metrics.normalRange",
    "Fazla kilolu": "metrics.overweight", "Obezite aralığı": "metrics.obesityRange",
  };
  const classificationKey = classificationKeys[profile.bmiClassification];
  const classification = classificationKey ? t(classificationKey) : profile.bmiClassification || t("common.unavailable");
  const hasMeasurements = Number.isFinite(profile.weightKg) && Number.isFinite(profile.heightCm);
  const metrics = [
    {
      label: t("metrics.bmi"),
      shortLabel: "BMI",
      value: formatNumber(profile.bmiKgPerM2, 1),
      unit: Number.isFinite(profile.bmiKgPerM2) ? "kg/m²" : null,
      detail: hasMeasurements ? `${formatNumber(profile.weightKg, 1)} kg · ${formatNumber(profile.heightCm, 1)} cm` : t("metrics.bmiMissing"),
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
      unit: Number.isFinite(profile.bmrKcal) ? t("common.kcalPerDay") : null,
      detail: t("metrics.bmrDetail"),
      icon: "flame",
    },
    {
      label: t("metrics.calorieTarget"),
      value: formatNumber(targetCaloriesKcal),
      unit: Number.isFinite(targetCaloriesKcal) ? t("common.kcalPerDay") : null,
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
