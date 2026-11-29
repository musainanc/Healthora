import { useCallback, useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { getLocale } from "../services/i18n";
import DashboardIcon from "./DashboardIcon";
import { getMonthDays, shiftMonth } from "./calendarDates";
import { formatDashboardNumber } from "../services/dashboardGoals";
import { apiClient } from "../services/apiClient";
import MealList, { DayTotals } from "./MealList";
import "./dashboardCalendar.css";

function checkInStatus(followedPlan) {
  if (followedPlan === true) return "yes";
  if (followedPlan === false) return "no";
  return "unanswered";
}

function DayPlan({ day }) {
  const { t } = useTranslation();
  if (!day?.planId) return <p className="calendar-empty">{t("calendar.noPlan")}</p>;

  return (
    <div className="calendar-plan">
      <DayTotals day={day} meals={day.meals} compact />
      {day.meals.length ? <MealList meals={day.meals} compact /> : <p className="calendar-empty">{t("summary.noMeals")}</p>}
    </div>
  );
}

export default function DashboardCalendar({ today, onRefreshToday, summaries, checkInStatus: todayCheckIn, isVisible = false }) {
  const { t, i18n } = useTranslation();
  const locale = getLocale(i18n.resolvedLanguage);
  const monthFormat = new Intl.DateTimeFormat(locale, { month: "long", year: "numeric", timeZone: "UTC" });
  const dayFormat = new Intl.DateTimeFormat(locale, { dateStyle: "full", timeZone: "UTC" });
  const weekdayFormat = new Intl.DateTimeFormat(locale, { weekday: "short", timeZone: "UTC" });
  const weekdays = Array.from({ length: 7 }, (_, index) => weekdayFormat.format(new Date(Date.UTC(2024, 0, 1 + index))));
  const [chosenDay, setChosenDay] = useState(null);
  const [request, setRequest] = useState(null);
  const [attempt, setAttempt] = useState(0);
  const selectedDay = chosenDay ?? today;
  const visibleMonth = selectedDay;
  const from = shiftMonth(visibleMonth, 0).toISOString().slice(0, 10);
  const to = new Date(shiftMonth(visibleMonth, 1).getTime() - 1).toISOString().slice(0, 10);
  const range = `from=${from}&to=${to}`;
  const monthRequest = request?.range === range && request.attempt === attempt ? request : null;
  const selectedDate = selectedDay.toISOString().slice(0, 10);
  const todayDate = today.toISOString().slice(0, 10);
  const selectedPlanDay = monthRequest?.days?.get(selectedDate);
  const weightKg = summaries?.[selectedDate]?.weightKg;

  useEffect(() => {
    if (!isVisible) return;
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
  }, [range, isVisible, attempt, todayDate]);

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

  const selectedStatus = selectedDate === todayDate && todayCheckIn ? todayCheckIn : checkInStatus(selectedPlanDay?.followedPlan);

  return (
    <section id="calendar" aria-labelledby="calendar-title" className="calendar-view">
      <div className="view-heading">
        <div>
          <h1 id="calendar-title">{t("calendar.title")}</h1>
          <p>{t("calendar.subtitle")}</p>
        </div>
      </div>
      <div className="calendar-layout">
        <div className="hl-card calendar-card">
          <div className="calendar-toolbar">
            <h2 aria-live="polite">{monthFormat.format(visibleMonth)}</h2>
            <div className="calendar-controls">
              <button type="button" className="hl-btn hl-btn-secondary calendar-today-btn" onClick={returnToToday}>
                {t("calendar.today")}
              </button>
              <button type="button" className="hl-icon-btn" aria-label={t("calendar.previousMonth")}
                onClick={() => setChosenDay((day) => shiftMonth(day ?? today, -1))}>
                <DashboardIcon name="chevron-left" />
              </button>
              <button type="button" className="hl-icon-btn" aria-label={t("calendar.nextMonth")}
                onClick={() => setChosenDay((day) => shiftMonth(day ?? today, 1))}>
                <DashboardIcon name="chevron-right" />
              </button>
            </div>
          </div>
          <div className="calendar-grid calendar-weekdays" aria-hidden="true">
            {weekdays.map((day) => <span key={day}>{day}</span>)}
          </div>
          <div className="calendar-grid" role="group" aria-label={t("calendar.daySelection")}>
            {getMonthDays(visibleMonth).map((day, index) => {
              if (!day) return <span key={index} aria-hidden="true" />;

              const date = day.toISOString().slice(0, 10);
              const planDay = monthRequest?.days?.get(date);
              const programDay = planDay?.dayNumber;
              const hasSummary = Number.isFinite(summaries?.[date]?.weightKg);
              const status = planDay?.planId && date <= todayDate ? checkInStatus(planDay.followedPlan) : null;
              const isToday = day.getTime() === today.getTime();

              const label = [hasSummary ? t("calendar.recordDate", { date: dayFormat.format(day) }) : dayFormat.format(day)];
              if (programDay) label.push(t("calendar.programDay", { count: programDay }));
              if (status) label.push(t(`calendar.checkIn.${status}`));

              return (
                <button
                  key={date}
                  type="button"
                  className="calendar-day"
                  data-plan={programDay ? "true" : undefined}
                  aria-label={label.join(", ")}
                  aria-current={isToday ? "date" : undefined}
                  aria-pressed={date === selectedDate}
                  onClick={() => selectDay(day)}
                >
                  <span className="calendar-day-top">
                    <span className="calendar-day-number hl-num">{day.getUTCDate()}</span>
                    {isToday && <span className="calendar-today-badge" aria-hidden="true">{t("calendar.today")}</span>}
                  </span>
                  <span className="calendar-day-bottom" aria-hidden="true">
                    {programDay ? <span className="calendar-cycle">{t("calendar.shortProgramDay", { count: programDay })}</span> : <span />}
                    {(status === "yes" || status === "no") && (
                      <span className="calendar-mark" data-status={status}>
                        <DashboardIcon name={status === "yes" ? "check" : "x"} />
                      </span>
                    )}
                    {hasSummary && <span className="dashboard-calendar-record-dot" />}
                  </span>
                </button>
              );
            })}
          </div>
        </div>
        <section className="hl-card calendar-day-panel" aria-label={t("calendar.summary")}>
          <div className="calendar-day-panel-header" aria-live="polite" aria-atomic="true">
            <div className="calendar-day-panel-top">
              {selectedPlanDay?.planId
                ? <h3 className="calendar-program-day">{t("calendar.programDay", { count: selectedPlanDay.dayNumber })}</h3>
                : <span />}
              {selectedPlanDay?.planId && selectedDate <= todayDate && (
                selectedDate === todayDate ? (
                  <a href="#weight-goal" className="calendar-status-chip" data-status={selectedStatus}>
                    {t("calendar.checkIn.label")}: {t(`calendar.checkIn.${selectedStatus}`)}
                    <DashboardIcon name="arrow" />
                  </a>
                ) : (
                  <span className="calendar-status-chip" data-status={selectedStatus}>
                    {t("calendar.checkIn.label")}: {t(`calendar.checkIn.${selectedStatus}`)}
                  </span>
                )
              )}
            </div>
            <time className="calendar-day-title" dateTime={selectedDate}>{dayFormat.format(selectedDay)}</time>
          </div>
          <div className="calendar-day-panel-body">
            {isVisible && !monthRequest && <p className="calendar-empty" role="status">{t("calendar.loading")}</p>}
            {isVisible && monthRequest?.failed && (
              <p className="calendar-empty">{t(monthRequest.days ? "calendar.refreshError" : "calendar.loadError")}</p>
            )}
            {monthRequest?.days && <DayPlan day={selectedPlanDay} />}
            {Number.isFinite(weightKg) ? (
              <dl className="calendar-weight">
                <div>
                  <dt><DashboardIcon name="scale" />{t("calendar.weight")}</dt>
                  <dd>{formatDashboardNumber(weightKg, 1, locale)} kg</dd>
                </div>
              </dl>
            ) : !isVisible || (monthRequest?.days && !monthRequest.days.get(selectedDate)?.planId) ? (
              <p className="hl-muted calendar-empty">{t("calendar.empty")}</p>
            ) : null}
            {isVisible && monthRequest?.failed && (
              <button className="hl-btn hl-btn-secondary" type="button" onClick={refreshMonth}>
                {t("calendar.retry")}
              </button>
            )}
          </div>
        </section>
      </div>
    </section>
  );
}
