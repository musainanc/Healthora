import { useCallback, useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { getLocale } from "../services/i18n";
import DashboardIcon from "./DashboardIcon";
import { getCalendarToday, getMonthDays, shiftMonth } from "./calendarDates";
import { formatDashboardNumber } from "../services/dashboardGoals";
import { apiClient } from "../services/apiClient";
import "./dashboardCalendar.css";

function checkInStatus(followedPlan) {
  if (followedPlan === true) return "yes";
  if (followedPlan === false) return "no";
  return "unanswered";
}

const checkInSymbols = { yes: "✓", no: "×", unanswered: "–" };

function NutritionValues({ calories, protein, locale }) {
  const { t } = useTranslation();
  if (!Number.isFinite(calories) && !Number.isFinite(protein)) return null;

  return (
    <dl className="dashboard-calendar-metrics">
      {Number.isFinite(calories) && (
        <div>
          <dt>{t("calendar.plannedCalories")}</dt>
          <dd>{formatDashboardNumber(calories, 2, locale)} kcal</dd>
        </div>
      )}
      {Number.isFinite(protein) && (
        <div>
          <dt>{t("calendar.plannedProtein")}</dt>
          <dd>{formatDashboardNumber(protein, 2, locale)} g</dd>
        </div>
      )}
    </dl>
  );
}

function DayPlan({ day, locale }) {
  const { t } = useTranslation();
  if (!day?.planId) return <p className="dashboard-calendar-empty">{t("calendar.noPlan")}</p>;

  return (
    <div className="dashboard-calendar-plan">
      <h4>{t("calendar.programDay", { count: day.dayNumber })}</h4>
      <NutritionValues calories={day.calorieTargetKcal} protein={day.proteinTargetG} locale={locale} />
      <h5>{t("calendar.meals")}</h5>
      <ul className="dashboard-calendar-meals">
        {day.meals.map((meal, index) => (
          <li key={index}>
            <p className="dashboard-muted">{t(`calendar.mealTypes.${meal.mealType}`)}</p>
            <strong>{meal.title}</strong>
            {meal.description && <p>{meal.description}</p>}
            {meal.portionDescription && <p>{meal.portionDescription}</p>}
            <NutritionValues calories={meal.caloriesKcal} protein={meal.proteinG} locale={locale} />
          </li>
        ))}
      </ul>
    </div>
  );
}

export default function DashboardCalendar({ today, onRefreshToday, onCheckInSaved, summaries, isVisible = false }) {
  const { t, i18n } = useTranslation();
  const locale = getLocale(i18n.resolvedLanguage);
  const monthFormat = new Intl.DateTimeFormat(locale, { month: "long", year: "numeric", timeZone: "UTC" });
  const dayFormat = new Intl.DateTimeFormat(locale, { dateStyle: "full", timeZone: "UTC" });
  const weekdayFormat = new Intl.DateTimeFormat(locale, { weekday: "short", timeZone: "UTC" });
  const weekdays = Array.from({ length: 7 }, (_, index) => weekdayFormat.format(new Date(Date.UTC(2024, 0, 1 + index))));
  const [chosenDay, setChosenDay] = useState(null);
  const [request, setRequest] = useState(null);
  const [attempt, setAttempt] = useState(0);
  const [checkInWrite, setCheckInWrite] = useState(null);
  const savingCheckIn = checkInWrite?.saving === true;
  const selectedDay = chosenDay ?? today;
  const visibleMonth = selectedDay;
  const from = shiftMonth(visibleMonth, 0).toISOString().slice(0, 10);
  const to = new Date(shiftMonth(visibleMonth, 1).getTime() - 1).toISOString().slice(0, 10);
  const range = `from=${from}&to=${to}`;
  const monthRequest = request?.range === range && request.attempt === attempt ? request : null;
  const selectedDate = selectedDay.toISOString().slice(0, 10);
  const todayDate = today.toISOString().slice(0, 10);
  const selectedPlanDay = monthRequest?.days?.get(selectedDate);
  const selectedStatus = checkInStatus(selectedPlanDay?.followedPlan);
  const weightKg = summaries?.[selectedDate]?.weightKg;
  const hasRecords = summaries && Object.values(summaries).some((summary) => Number.isFinite(summary?.weightKg));

  useEffect(() => {
    if (!isVisible || savingCheckIn) return;
    const controller = new AbortController();

    async function loadMonth() {
      try {
        const { days } = await apiClient.request(`/calendar?${range}`, { signal: controller.signal });
        if (!Array.isArray(days)) throw new Error("Invalid calendar response");
        if (!controller.signal.aborted) {
          setRequest({ range, attempt, days: new Map(days.map((day) => [day.date, day])) });
        }
      } catch {
        if (!controller.signal.aborted) {
          setRequest((previous) => ({
            range, attempt, failed: true, days: previous?.range === range ? previous.days : undefined,
          }));
        }
      }
    }

    void loadMonth();
    return () => controller.abort();
  }, [range, isVisible, attempt, todayDate, savingCheckIn]);

  const refreshMonth = useCallback(() => {
    setAttempt((previous) => previous + 1);
  }, []);

  useEffect(() => {
    if (!isVisible) return;

    function revalidateOnReturn() {
      if (!document.hidden) refreshMonth();
    }

    window.addEventListener("focus", revalidateOnReturn);
    document.addEventListener("visibilitychange", revalidateOnReturn);
    return () => {
      window.removeEventListener("focus", revalidateOnReturn);
      document.removeEventListener("visibilitychange", revalidateOnReturn);
    };
  }, [isVisible, refreshMonth]);

  function returnToToday() {
    onRefreshToday();
    setChosenDay(null);
    refreshMonth();
  }

  function selectDay(day) {
    setChosenDay(day);
    refreshMonth();
  }

  async function saveCheckIn(followedPlan) {
    if (savingCheckIn) return;
    if (selectedDate !== getCalendarToday().toISOString().slice(0, 10)) {
      returnToToday();
      return;
    }

    const expected = { checkDate: selectedDate, planId: selectedPlanDay.planId };
    setCheckInWrite({ date: selectedDate, saving: true });
    try {
      const { checkIn } = await apiClient.request("/check-ins/today", {
        method: "PUT", body: { followedPlan, expected },
      });
      if (checkIn?.checkDate !== expected.checkDate || checkIn.planId !== expected.planId ||
        checkIn.followedPlan !== followedPlan) {
        throw new Error("Invalid check-in response");
      }
      setRequest((previous) => {
        const day = previous?.days?.get(checkIn.checkDate);
        if (!day || day.planId !== checkIn.planId || day.dayNumber !== checkIn.planDayNumber) return previous;
        const days = new Map(previous.days);
        days.set(day.date, { ...day, followedPlan: checkIn.followedPlan });
        return { ...previous, days };
      });
      setCheckInWrite(null);
      onCheckInSaved?.();
    } catch (error) {
      const errorKey = error?.code === "CHECK_IN_CONTEXT_CHANGED" ? "contextChanged" : "saveError";
      setCheckInWrite({ date: selectedDate, errorKey });
    }
  }

  return (
    <section id="calendar" aria-labelledby="calendar-title">
      <div className="dashboard-section-heading">
        <h2 id="calendar-title">{t("calendar.title")}</h2>
      </div>
      <div className="dashboard-calendar-layout">
        <div className="dashboard-card dashboard-calendar-card">
          <div className="dashboard-calendar-toolbar">
            <h3 aria-live="polite">{monthFormat.format(visibleMonth)}</h3>
            <div className="dashboard-calendar-controls">
              <button type="button" className="dashboard-calendar-today" onClick={returnToToday}>
                {t("calendar.today")}
              </button>
              <button type="button" aria-label={t("calendar.previousMonth")} onClick={() => setChosenDay((day) => shiftMonth(day ?? today, -1))}>
                <DashboardIcon name="chevron-left" />
              </button>
              <button type="button" aria-label={t("calendar.nextMonth")} onClick={() => setChosenDay((day) => shiftMonth(day ?? today, 1))}>
                <DashboardIcon name="chevron-right" />
              </button>
            </div>
          </div>
          <div className="dashboard-calendar-grid" aria-hidden="true">
            {weekdays.map((day) => <span key={day}>{day}</span>)}
          </div>
          <div className="dashboard-calendar-grid" role="group" aria-label={t("calendar.daySelection")}>
            {getMonthDays(visibleMonth).map((day, index) => {
              if (!day) return <span key={index} aria-hidden="true" />;

              const date = day.toISOString().slice(0, 10);
              const planDay = monthRequest?.days?.get(date);
              const programDay = planDay?.dayNumber;
              const hasSummary = Number.isFinite(summaries?.[date]?.weightKg);
              const status = planDay?.planId && date <= todayDate ? checkInStatus(planDay.followedPlan) : null;

              const label = [hasSummary ? t("calendar.recordDate", { date: dayFormat.format(day) }) : dayFormat.format(day)];
              if (programDay) label.push(t("calendar.programDay", { count: programDay }));
              if (status) label.push(t(`calendar.checkIn.${status}`));

              return (
                <button
                  key={date}
                  type="button"
                  aria-label={label.join(", ")}
                  aria-current={day.getTime() === today.getTime() ? "date" : undefined}
                  aria-pressed={date === selectedDate}
                  onClick={() => selectDay(day)}
                >
                  <span>{day.getUTCDate()}</span>
                  {programDay && (
                    <span className="dashboard-calendar-cycle" aria-hidden="true">
                      {t("calendar.shortProgramDay", { count: programDay })}
                    </span>
                  )}
                  {status && (
                    <span className="dashboard-calendar-check-in-mark" data-status={status} aria-hidden="true">
                      {checkInSymbols[status]}
                    </span>
                  )}
                  {hasSummary && <span className="dashboard-calendar-record-dot" aria-hidden="true" />}
                </button>
              );
            })}
          </div>
          <ul className="dashboard-calendar-legend dashboard-muted" aria-label={t("calendar.legend")}>
            {hasRecords && <li><span className="dashboard-calendar-record-dot" aria-hidden="true" />{t("calendar.record")}</li>}
            <li className="dashboard-calendar-legend-today">{t("calendar.todayLegend")}</li>
            <li><span className="dashboard-calendar-legend-selected" aria-hidden="true" />{t("calendar.selectedDay")}</li>
          </ul>
        </div>
        <section className="dashboard-card dashboard-calendar-selection" aria-labelledby="calendar-summary-title">
          <h3 id="calendar-summary-title">{t("calendar.summary")}</h3>
          <div aria-live="polite" aria-atomic="true">
            <time dateTime={selectedDate}>{dayFormat.format(selectedDay)}</time>
            {isVisible && !monthRequest && <p className="dashboard-calendar-empty">{t("calendar.loading")}</p>}
            {isVisible && monthRequest?.failed && (
              <p className="dashboard-calendar-empty">{t(monthRequest.days ? "calendar.refreshError" : "calendar.loadError")}</p>
            )}
            {monthRequest?.days && <DayPlan day={selectedPlanDay} locale={locale} />}
            {Number.isFinite(weightKg) ? (
              <dl className="dashboard-calendar-metrics">
                <div>
                  <dt><DashboardIcon name="scale" />{t("calendar.weight")}</dt>
                  <dd>{formatDashboardNumber(weightKg, 1, locale)} kg</dd>
                </div>
              </dl>
            ) : !isVisible || (monthRequest?.days && !monthRequest.days.get(selectedDate)?.planId) ? (
              <p className="dashboard-muted">{t("calendar.empty")}</p>
            ) : null}
          </div>
          {selectedPlanDay?.planId && selectedDate <= todayDate && (
            <div className="dashboard-calendar-check-in">
              <p aria-live="polite">
                {t("calendar.checkIn.label")}{" "}
                <strong className="dashboard-calendar-check-in-status" data-status={selectedStatus}>
                  {t(`calendar.checkIn.${selectedStatus}`)}
                </strong>
              </p>
              {selectedDate === todayDate && (
                <div className="dashboard-calendar-check-in-controls" role="group" aria-label={t("calendar.checkIn.label")}>
                  <button type="button" disabled={savingCheckIn} aria-pressed={selectedStatus === "yes"} onClick={() => saveCheckIn(true)}>
                    {t("calendar.checkIn.yes")}
                  </button>
                  <button type="button" disabled={savingCheckIn} aria-pressed={selectedStatus === "no"} onClick={() => saveCheckIn(false)}>
                    {t("calendar.checkIn.no")}
                  </button>
                </div>
              )}
            </div>
          )}
          {checkInWrite?.date === selectedDate && savingCheckIn && <p role="status">{t("calendar.checkIn.saving")}</p>}
          {checkInWrite?.date === selectedDate && checkInWrite.errorKey && (
            <p role="alert">{t(`calendar.checkIn.${checkInWrite.errorKey}`)}</p>
          )}
          {isVisible && monthRequest?.failed && (
            <button className="dashboard-calendar-retry" type="button" onClick={refreshMonth}>
              {t("calendar.retry")}
            </button>
          )}
        </section>
      </div>
    </section>
  );
}
