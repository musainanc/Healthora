import { useTranslation } from "react-i18next";
import { getLocale } from "../services/i18n";
import { formatDashboardNumber } from "../services/dashboardGoals";

const mealFields = [
  ["caloriesKcal", "nutritionPlans.calories", "kcal"],
  ["proteinG", "nutritionPlans.protein", "g"],
  ["carbsG", "nutritionPlans.carbs", "g"],
  ["fatG", "nutritionPlans.fat", "g"],
];

const dayFields = [
  ["calorieTargetKcal", "calendar.plannedCalories", "kcal"],
  ["proteinTargetG", "calendar.plannedProtein", "g"],
];

function Nutrition({ values, fields }) {
  const { t, i18n } = useTranslation();
  const provided = fields.filter(([key]) => Number.isFinite(values[key]));
  if (!provided.length) return null;

  return (
    <dl className="nutrition-plan-values">
      {provided.map(([key, label, unit]) => (
        <div key={key}>
          <dt>{t(label)}</dt>
          <dd>{formatDashboardNumber(values[key], 2, getLocale(i18n.resolvedLanguage))} {unit}</dd>
        </div>
      ))}
    </dl>
  );
}

export function NutritionPlanRevisionTargets({ days, targets, onToggle, disabled }) {
  const { t } = useTranslation();
  return (
    <details className="nutrition-plan-targets nutrition-plan-week">
      <summary>{t("nutritionPlans.revisionTargets", { count: targets.length })}</summary>
      <p>{t("nutritionPlans.targetHint")}</p>
      <div className="nutrition-plan-days">
        {days.map(({ dayNumber, meals }) => {
          const includesTarget = (position) => targets.some((target) =>
            target.dayNumber === dayNumber && target.position === position);
          const wholeDay = includesTarget(0);
          return (
            <fieldset className="nutrition-plan-day" key={dayNumber} disabled={disabled}>
              <legend>{t("nutritionPlans.day", { number: dayNumber })}</legend>
              <label>
                <input type="checkbox" checked={wholeDay} onChange={() => onToggle(dayNumber, 0)} />
                {t("nutritionPlans.wholeDay")}
              </label>
              {meals.map(({ title }, index) => (
                <label key={index}>
                  <input type="checkbox" disabled={wholeDay} checked={includesTarget(index + 1)}
                    onChange={() => onToggle(dayNumber, index + 1)} />
                  {title}
                </label>
              ))}
            </fieldset>
          );
        })}
      </div>
    </details>
  );
}

export default function NutritionPlanDetails({ days }) {
  const { t } = useTranslation();

  return [0, 1, 2].map((week) => (
    <details className="nutrition-plan-week" key={week} open={week === 0}>
      <summary>{t("nutritionPlans.week", { number: week + 1 })}</summary>
      <div className="nutrition-plan-days">
        {days.slice(week * 7, (week + 1) * 7).map((day) => (
          <section className="nutrition-plan-day" key={day.dayNumber}>
            <h4>{t("nutritionPlans.day", { number: day.dayNumber })}</h4>
            <Nutrition values={day} fields={dayFields} />
            <ul className="nutrition-plan-meals">
              {day.meals.map((meal, index) => (
                <li key={index}>
                  <p className="dashboard-muted">{t(`calendar.mealTypes.${meal.mealType}`)}</p>
                  <strong>{meal.title}</strong>
                  {meal.description && <p>{meal.description}</p>}
                  {meal.portionDescription && <p>{t("nutritionPlans.portion")} · {meal.portionDescription}</p>}
                  <Nutrition values={meal} fields={mealFields} />
                </li>
              ))}
            </ul>
          </section>
        ))}
      </div>
    </details>
  ));
}
