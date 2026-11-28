import { useState } from "react";
import { useTranslation } from "react-i18next";
import { formatDashboardNumber } from "../services/dashboardGoals";
import { getLocale } from "../services/i18n";
import DashboardIcon from "./DashboardIcon";
import { dayTotals } from "../services/nutritionTotals";

const valueColumns = [
  ["caloriesKcal", "nutritionPlans.calories", ""],
  ["proteinG", "nutritionPlans.protein", " g"],
  ["carbsG", "nutritionPlans.carbs", " g"],
  ["fatG", "nutritionPlans.fat", " g"],
];

// One week at a time, one day at a time: week tabs, a day picker and that day's meal table.
export default function NutritionPlanDetails({ days, initialDay = 1 }) {
  const { t, i18n } = useTranslation();
  const locale = getLocale(i18n.resolvedLanguage);
  const format = (value) => formatDashboardNumber(value, 2, locale);
  const [selected, setSelected] = useState(Math.min(21, Math.max(1, initialDay)));
  const week = Math.ceil(selected / 7);
  const day = days[selected - 1];
  const totals = dayTotals(day);

  return (
    <div className="plan-days">
      <div className="hl-card plan-picker">
        <div className="plan-weeks" role="group" aria-label={t("nutritionPlans.weekTabs")}>
          {[1, 2, 3].map((number) => (
            <button key={number} type="button" aria-pressed={week === number}
              onClick={() => setSelected((number - 1) * 7 + 1)}>
              {t("nutritionPlans.week", { number })}
            </button>
          ))}
        </div>
        <div className="plan-day-chips" role="group" aria-label={t("nutritionPlans.dayChoice", { number: week })}>
          {days.slice((week - 1) * 7, week * 7).map((item) => {
            const calories = dayTotals(item).caloriesKcal;
            return (
              <button key={item.dayNumber} type="button" aria-pressed={item.dayNumber === selected}
                onClick={() => setSelected(item.dayNumber)}>
                <strong>{t("nutritionPlans.day", { number: item.dayNumber })}</strong>
                {Number.isFinite(calories) && <span className="hl-num">{format(calories)} kcal</span>}
              </button>
            );
          })}
        </div>
      </div>

      <section className="hl-card plan-day" aria-labelledby="plan-day-title">
        <header className="plan-day-header">
          <h3 id="plan-day-title">{t("nutritionPlans.day", { number: selected })}</h3>
          <span className="plan-day-nav">
            <button type="button" className="hl-icon-btn" aria-label={t("nutritionPlans.previousDay")}
              disabled={selected === 1} onClick={() => setSelected((value) => value - 1)}>
              <DashboardIcon name="chevron-left" />
            </button>
            <button type="button" className="hl-icon-btn" aria-label={t("nutritionPlans.nextDay")}
              disabled={selected === 21} onClick={() => setSelected((value) => value + 1)}>
              <DashboardIcon name="chevron-right" />
            </button>
          </span>
        </header>
        {day.meals.length ? (
          <div className="plan-table-scroll">
            <table className="plan-table hl-num">
              <thead>
                <tr>
                  <th scope="col">{t("nutritionPlans.meal")}</th>
                  <th scope="col">{t("nutritionPlans.dish")}</th>
                  {valueColumns.map(([field, label]) => <th key={field} scope="col" className="plan-number">{t(label)}</th>)}
                </tr>
              </thead>
              <tbody>
                {day.meals.map((meal, index) => (
                  <tr key={index}>
                    <td className="plan-meal-type">{t(`calendar.mealTypes.${meal.mealType}`)}</td>
                    <td>
                      <span className="plan-dish">{meal.title}</span>
                      {meal.description && <span className="plan-dish-detail">{meal.description}</span>}
                      {meal.portionDescription && (
                        <span className="plan-dish-detail">{t("nutritionPlans.portion")} · {meal.portionDescription}</span>
                      )}
                    </td>
                    {valueColumns.map(([field, , unit]) => (
                      <td key={field} className="plan-number">
                        {Number.isFinite(meal[field]) ? `${format(meal[field])}${field === "caloriesKcal" ? " kcal" : unit}` : "—"}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
              <tfoot>
                <tr>
                  <th scope="row" colSpan={2}>{t("nutritionPlans.total")}</th>
                  {valueColumns.map(([field, , unit]) => (
                    <td key={field} className="plan-number">
                      {Number.isFinite(totals[field]) ? `${format(totals[field])}${field === "caloriesKcal" ? " kcal" : unit}` : "—"}
                    </td>
                  ))}
                </tr>
              </tfoot>
            </table>
          </div>
        ) : <p className="plan-empty">{t("nutritionPlans.noMeals")}</p>}
      </section>
    </div>
  );
}
