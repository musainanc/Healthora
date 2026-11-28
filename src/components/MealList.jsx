import { useTranslation } from "react-i18next";
import { formatDashboardNumber } from "../services/dashboardGoals";
import { getLocale } from "../services/i18n";
import { dayTotals } from "../services/nutritionTotals";
import "./mealList.css";

const macros = [
  ["proteinG", "nutrition.protein", "nutrition.proteinLetter"],
  ["carbsG", "nutrition.carbs", "nutrition.carbsLetter"],
  ["fatG", "nutrition.fat", "nutrition.fatLetter"],
];

export function DayTotals({ day, meals, compact = false }) {
  const { t, i18n } = useTranslation();
  const locale = getLocale(i18n.resolvedLanguage);
  const totals = dayTotals(day, meals);
  const values = [
    ["caloriesKcal", "nutrition.calories", "kcal"],
    ["proteinG", "nutrition.protein", "g"],
    ["carbsG", compact ? "nutrition.carbsShort" : "nutrition.carbs", "g"],
    ["fatG", "nutrition.fat", "g"],
  ].filter(([field]) => Number.isFinite(totals[field]));
  if (!values.length) return null;
  return (
    <dl className={`day-totals${compact ? " day-totals-compact" : ""}`}>
      {values.map(([field, label, unit], index) => (
        <div key={field} className={index === 0 ? "day-total-main" : undefined}>
          <dt>{t(label)}</dt>
          <dd className="hl-num">{formatDashboardNumber(totals[field], 2, locale)} {unit}</dd>
        </div>
      ))}
    </dl>
  );
}

export function MealMacros({ meal }) {
  const { t, i18n } = useTranslation();
  const locale = getLocale(i18n.resolvedLanguage);
  const provided = macros.filter(([field]) => Number.isFinite(meal[field]));
  if (!provided.length) return null;
  return (
    <dl className="meal-macros">
      {provided.map(([field, label, letter]) => (
        <div key={field}>
          <dt><span aria-hidden="true">{t(letter)}</span><span className="hl-sr-only">{t(label)}</span></dt>
          <dd className="hl-num">{formatDashboardNumber(meal[field], 2, locale)} g</dd>
        </div>
      ))}
    </dl>
  );
}

export default function MealList({ meals, compact = false }) {
  const { t, i18n } = useTranslation();
  const locale = getLocale(i18n.resolvedLanguage);
  return (
    <ul className={`meal-list${compact ? " meal-list-compact" : ""}`}>
      {meals.map((meal, index) => {
        const details = [meal.description, meal.portionDescription].filter(Boolean);
        return (
          <li key={index} className="meal-row">
            <span className="meal-type">{t(`calendar.mealTypes.${meal.mealType}`)}</span>
            <span className="meal-main">
              <span className="meal-title">{meal.title}</span>
              {details.map((detail, detailIndex) => <span key={detailIndex} className="meal-detail">{detail}</span>)}
            </span>
            <span className="meal-values">
              {Number.isFinite(meal.caloriesKcal) && (
                <span className="meal-kcal hl-num">{formatDashboardNumber(meal.caloriesKcal, 2, locale)} kcal</span>
              )}
              <MealMacros meal={meal} />
            </span>
          </li>
        );
      })}
    </ul>
  );
}
