import { useTranslation } from "react-i18next";
import { getLocale } from "../services/i18n";
import DashboardIcon from "./DashboardIcon";
import "./dashboardProgress.css";

const statusLabels = {
  yes: "adherence.followed",
  no: "adherence.missed",
  unanswered: "calendar.checkIn.unanswered",
  upcoming: "progress.upcoming",
  noPlan: "progress.noPlan",
};

function adherenceStatus(day) {
  if (!day?.planId) return "noPlan";
  if (day.followedPlan === null) return "unanswered";
  return day.followedPlan ? "yes" : "no";
}

// The current plan cycle as three weeks of day markers, with the share of answered days followed.
export default function AdherenceTracker({ today, history = [], activePlan, streakCount = 0 }) {
  const { t, i18n } = useTranslation();
  const locale = getLocale(i18n.resolvedLanguage);
  const fullDate = new Intl.DateTimeFormat(locale, { dateStyle: "long", timeZone: "UTC" });
  const dayUnit = (count) => new Intl.NumberFormat(locale, { style: "unit", unit: "day", unitDisplay: "long" }).format(count);
  const hasCycle = Boolean(today?.planId && today.dayNumber);
  const daysByDate = new Map(history.map((day) => [day.date, day]));
  const planChangeDate = activePlan?.id === today?.planId ? null : activePlan?.activeFrom ?? today?.date;

  const cycle = hasCycle ? Array.from({ length: 21 }, (_, index) => {
    const day = new Date(`${today.date}T00:00:00Z`);
    day.setUTCDate(day.getUTCDate() - (today.dayNumber - 1) + index);
    const date = day.toISOString().slice(0, 10);
    const entry = daysByDate.get(date);
    let status = "noPlan";
    if (entry?.planId === today.planId) status = adherenceStatus(entry);
    if (date > today.date && (!planChangeDate || date < planChangeDate)) status = "upcoming";
    return { date, number: index + 1, status, isToday: date === today.date, label: fullDate.format(day) };
  }) : [];
  const answered = cycle.filter(({ status }) => status === "yes" || status === "no");
  const followed = answered.filter(({ status }) => status === "yes").length;
  const rate = answered.length ? Math.round((100 * followed) / answered.length) : null;
  // The plan repeats, so the count runs to the day the cycle starts over at its first day.
  const remaining = hasCycle ? 22 - today.dayNumber : null;

  return (
    <section className="hl-card adherence-card" aria-labelledby="adherence-tracker-title">
      <div className="adherence-summary">
        <h2 id="adherence-tracker-title">{t("progress.adherence")}</h2>
        <p className="adherence-rate hl-num">{rate === null ? "—" : new Intl.NumberFormat(locale, { style: "percent" }).format(rate / 100)}</p>
        <p className="adherence-caption">
          {answered.length ? t("adherence.rate", { followed, answered: answered.length }) : t(hasCycle ? "adherence.noAnswers" : "progress.noCycle")}
        </p>
        <dl className="adherence-facts hl-num">
          <div className="adherence-fact-green"><dt>{t("adherence.streak")}</dt><dd>{dayUnit(streakCount)}</dd></div>
          {remaining !== null && <div><dt>{t("adherence.remaining")}</dt><dd>{dayUnit(remaining)}</dd></div>}
        </dl>
      </div>
      {hasCycle && (
        <div className="adherence-weeks">
          <section aria-label={t("progress.cycle")}>
            {[0, 1, 2].map((week) => (
              <div key={week} className="adherence-week">
                <span className="adherence-week-label">{t("adherence.week", { number: week + 1 })}</span>
                <ol className="adherence-days" role="list">
                  {cycle.slice(week * 7, week * 7 + 7).map((day) => (
                    <li key={day.date} className="adherence-day" data-status={day.status}
                      aria-current={day.isToday ? "date" : undefined}>
                      <span className="adherence-day-cell" aria-hidden="true">
                        {day.status === "yes" ? <DashboardIcon name="check" />
                          : day.status === "no" ? <DashboardIcon name="x" /> : day.number}
                      </span>
                      <span className="hl-sr-only">{t("adherence.dayStatus", {
                        day: day.number, date: day.label,
                        status: t(statusLabels[day.status]),
                      })}</span>
                    </li>
                  ))}
                </ol>
              </div>
            ))}
          </section>
          <ul className="adherence-legend" aria-label={t("adherence.legend")}>
            <li data-status="yes"><span aria-hidden="true" />{t("adherence.followed")}</li>
            <li data-status="no"><span aria-hidden="true" />{t("adherence.missed")}</li>
            <li data-status="today"><span aria-hidden="true" />{t("adherence.today")}</li>
            <li data-status="upcoming"><span aria-hidden="true" />{t("progress.upcoming")}</li>
          </ul>
        </div>
      )}
    </section>
  );
}
