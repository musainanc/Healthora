import { useState } from "react";
import { useTranslation } from "react-i18next";
import { apiClient } from "../services/apiClient";
import { getLocale } from "../services/i18n";
import DashboardIcon from "./DashboardIcon";
import { getCalendarToday } from "./calendarDates";

// Today's plan check-in. The answer is sent with the plan and date the user saw, so the
// server rejects it if the active plan or the Istanbul date changed in the meantime.
export default function DailyCheckIn({ today, status, onSaved }) {
  const { t, i18n } = useTranslation();
  const [write, setWrite] = useState(null);
  const saving = write?.saving === true;
  const date = today?.date;
  const confirmed = write?.answer && write.date === date && write.planId === today?.planId ? write.answer : null;
  const current = confirmed ?? status ?? "unanswered";
  const hasPlan = Boolean(today?.planId && today.dayNumber);
  const dateLabel = date && new Intl.DateTimeFormat(getLocale(i18n.resolvedLanguage), {
    day: "numeric", month: "long", timeZone: "UTC",
  }).format(new Date(`${date}T00:00:00Z`));

  async function answer(followedPlan) {
    if (saving || !hasPlan) return;
    if (date !== getCalendarToday().toISOString().slice(0, 10)) {
      onSaved?.();
      return;
    }
    const expected = { checkDate: date, planId: today.planId };
    setWrite({ saving: true, date, planId: today.planId });
    try {
      const { checkIn } = await apiClient.request("/check-ins/today", { method: "PUT", body: { followedPlan, expected } });
      if (checkIn?.checkDate !== expected.checkDate || checkIn.planId !== expected.planId ||
          checkIn.followedPlan !== followedPlan) {
        throw new Error("Invalid check-in response");
      }
      setWrite({ date, planId: today.planId, answer: followedPlan ? "yes" : "no" });
      onSaved?.();
    } catch (error) {
      const errorKey = error?.code === "CHECK_IN_CONTEXT_CHANGED" ? "contextChanged" : "saveError";
      setWrite({ date, planId: today.planId, errorKey });
      if (errorKey === "contextChanged") onSaved?.();
    }
  }

  return (
    <section className="checkin-card" aria-labelledby="checkin-title">
      <div className="checkin-top">
        {hasPlan && <span className="checkin-day">{t("checkIn.day", { day: today.dayNumber, date: dateLabel })}</span>}
        <span className="checkin-status" data-status={current} aria-live="polite">
          <span className="hl-sr-only">{t("calendar.checkIn.label")}: </span>{t(`calendar.checkIn.${current}`)}
        </span>
      </div>
      <h2 id="checkin-title">{t("checkIn.title")}</h2>
      {hasPlan ? (
        <>
          <div className="checkin-actions" role="group" aria-label={t("calendar.checkIn.label")}>
            <button type="button" className="checkin-yes" disabled={saving} aria-pressed={current === "yes"}
              onClick={() => answer(true)}>
              <DashboardIcon name="check" />{t("checkIn.yes")}
            </button>
            <button type="button" className="checkin-no" disabled={saving} aria-pressed={current === "no"}
              onClick={() => answer(false)}>
              <DashboardIcon name="x" />{t("checkIn.no")}
            </button>
          </div>
          {saving && <p className="checkin-note" role="status">{t("calendar.checkIn.saving")}</p>}
          {write?.errorKey && <p className="checkin-error" role="alert">{t(`calendar.checkIn.${write.errorKey}`)}</p>}
          {!saving && !write?.errorKey && <p className="checkin-note">{t("checkIn.hint")}</p>}
        </>
      ) : (
        <p className="checkin-note">
          {t("checkIn.noPlan")} <a href="#nutrition-plans">{t("nutritionPlans.title")}</a>
        </p>
      )}
    </section>
  );
}
