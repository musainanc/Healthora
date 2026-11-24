import { useTranslation } from "react-i18next";
import { getLocale } from "../services/i18n";
import { apiGoalTypes, formatDashboardNumber, goalOptions } from "../services/dashboardGoals";
import DashboardIcon from "./DashboardIcon";

function SummaryCard({ id, title, icon, className = "", children }) {
  return (
    <article className={`dashboard-card daily-summary-card ${className}`} aria-labelledby={id}>
      <div className="dashboard-card-label">
        <span className="dashboard-icon-tile"><DashboardIcon name={icon} /></span>
        <h3 id={id}>{title}</h3>
      </div>
      {children}
    </article>
  );
}

function PlannedNutrition({ values, locale }) {
  const { t } = useTranslation();
  const available = values.filter(([, value]) => Number.isFinite(value));
  if (!available.length) return <p className="dashboard-muted">{t("summary.noPlannedNutrition")}</p>;

  return (
    <dl className="dashboard-calendar-metrics">
      {available.map(([label, value, unit]) => (
        <div key={label}>
          <dt>{t(label)}</dt>
          <dd>{formatDashboardNumber(value, 2, locale)} {unit}</dd>
        </div>
      ))}
    </dl>
  );
}

function TodayMeals({ today, locale }) {
  const { t } = useTranslation();
  return (
    <section className="dashboard-card daily-summary-card" aria-labelledby="today-meals-title">
      <div className="dashboard-card-label">
        <span className="dashboard-icon-tile"><DashboardIcon name="meals" /></span>
        <h2 id="today-meals-title">{t("summary.todayMeals")}</h2>
      </div>
      {today.planId ? (
        <>
          {today.dayNumber !== null && <p>{t("calendar.programDay", { count: today.dayNumber })}</p>}
          <PlannedNutrition locale={locale} values={[
            ["calendar.plannedCalories", today.calorieTargetKcal, "kcal"],
            ["calendar.plannedProtein", today.proteinTargetG, "g"],
          ]} />
          {today.meals.length ? (
            <ul className="dashboard-calendar-meals">
              {today.meals.map((meal, index) => (
                <li key={index}>
                  <p className="dashboard-muted">{t(`calendar.mealTypes.${meal.mealType}`)}</p>
                  <h3>{meal.title}</h3>
                  {meal.description && <p>{meal.description}</p>}
                  {meal.portionDescription && <p>{meal.portionDescription}</p>}
                  <PlannedNutrition locale={locale} values={[
                    ["calendar.plannedCalories", meal.caloriesKcal, "kcal"],
                    ["calendar.plannedProtein", meal.proteinG, "g"],
                    ["summary.plannedCarbs", meal.carbsG, "g"],
                    ["summary.plannedFat", meal.fatG, "g"],
                  ]} />
                </li>
              ))}
            </ul>
          ) : <p className="dashboard-muted">{t("summary.noMeals")}</p>}
        </>
      ) : <p className="dashboard-muted">{t("calendar.noPlan")}</p>}
    </section>
  );
}

export default function DailySummary({ weightKg, activePlan, goal, today, adherence }) {
  const { t, i18n } = useTranslation();
  const locale = getLocale(i18n.resolvedLanguage);
  const goalLabel = goalOptions.find(({ value }) => apiGoalTypes[value] === goal?.goalType)?.labelKey;
  const streak = adherence && new Intl.NumberFormat(locale, {
    style: "unit", unit: "day", unitDisplay: "long",
  }).format(adherence.streakCount);

  return (
    <>
      <section aria-labelledby="daily-summary-title">
        <div className="dashboard-section-heading">
          <h2 id="daily-summary-title">{t("summary.title")}</h2>
        </div>
        <div className="daily-summary-grid">
          <SummaryCard id="latest-weight-title" icon="scale" title={t("summary.latestWeight")}>
            {Number.isFinite(weightKg) ? (
              <p className="daily-summary-value">{formatDashboardNumber(weightKg, 2, locale)} kg</p>
            ) : <p className="dashboard-muted">{t("summary.noWeight")}</p>}
          </SummaryCard>
          <SummaryCard id="active-plan-title" icon="meals" title={t("summary.activePlan")}>
            {activePlan ? (
              <p className="daily-summary-plan">{activePlan.title || t("summary.planActive")}</p>
            ) : <p className="dashboard-muted">{t("summary.noPlan")}</p>}
          </SummaryCard>
          {today && (
            <SummaryCard id="goal-summary-title" icon="target" title={t("goals.targetWeight")}>
              {goalLabel && <p className="daily-summary-plan">{t(goalLabel)}</p>}
              {Number.isFinite(goal?.targetWeightKg) ? (
                <p className="daily-summary-value">{formatDashboardNumber(goal.targetWeightKg, 2, locale)} kg</p>
              ) : <p className="dashboard-muted">{t("summary.noTargetWeight")}</p>}
            </SummaryCard>
          )}
          {adherence && (
            <SummaryCard id="adherence-summary-title" icon="check" title={t("calendar.checkIn.label")}
              className="adherence-streak-card">
              <p className="daily-summary-plan">{t(`calendar.checkIn.${adherence.todayStatus}`)}</p>
              <p className="adherence-streak-value">{t("summary.streak", { streak })}</p>
            </SummaryCard>
          )}
        </div>
      </section>
      {today && <TodayMeals today={today} locale={locale} />}
    </>
  );
}
