import { useTranslation } from "react-i18next";
import { getLocale } from "../services/i18n";
import "./dashboardProgress.css";

const states = {
  yes: ["✓", "calendar.checkIn.yes"],
  no: ["×", "calendar.checkIn.no"],
  unanswered: [null, "calendar.checkIn.unanswered"],
  upcoming: [null, "progress.upcoming"],
  noPlan: [null, "progress.noPlan"],
};

function adherenceStatus(day) {
  if (!day?.planId) return "noPlan";
  if (day.followedPlan === null) return "unanswered";
  return day.followedPlan ? "yes" : "no";
}

function AdherenceDay({ date, label, status, today, fullDate, cycleDay = false }) {
  const { t } = useTranslation();
  const [symbol, message] = states[status];
  return (
    <li className="adherence-day" data-status={status} aria-current={date === today ? "date" : undefined}>
      <time dateTime={date}>
        <span aria-hidden={!cycleDay}>{label}</span>
        <span className="dashboard-sr-only">{cycleDay && ", "}{fullDate}</span>
      </time>
      <span className="adherence-day-status">
        {symbol && <span aria-hidden="true">{symbol} </span>}{t(message)}
      </span>
    </li>
  );
}

export default function AdherenceTracker({ today, history, activePlan }) {
  const { t, i18n } = useTranslation();
  const locale = getLocale(i18n.resolvedLanguage);
  const fullDate = new Intl.DateTimeFormat(locale, { dateStyle: "long", timeZone: "UTC" });
  const shortDate = new Intl.DateTimeFormat(locale, { day: "numeric", month: "short", timeZone: "UTC" });
  const cycleStart = new Date(`${today.date}T00:00:00Z`);
  cycleStart.setUTCDate(cycleStart.getUTCDate() - (today.dayNumber - 1));
  const daysByDate = new Map(history.map((day) => [day.date, day]));
  const planChangeDate = activePlan?.id === today.planId ? null : activePlan?.activeFrom ?? today.date;

  return (
    <section className="dashboard-card adherence-tracker" aria-labelledby="adherence-tracker-title">
      <h2 id="adherence-tracker-title">{t("progress.adherence")}</h2>
      <section aria-labelledby="adherence-week-title">
        <h3 id="adherence-week-title">{t("progress.week")}</h3>
        <ol className="adherence-days" role="list">
          {history.slice(-7).map((day) => (
            <AdherenceDay key={day.date} date={day.date} label={shortDate.format(new Date(day.date))}
              status={adherenceStatus(day)} today={today.date} fullDate={fullDate.format(new Date(day.date))} />
          ))}
        </ol>
      </section>
      <section aria-labelledby="adherence-cycle-title">
        <h3 id="adherence-cycle-title">{t("progress.cycle")}</h3>
        {today.planId && today.dayNumber ? (
          <ol className="adherence-days" role="list">
            {Array.from({ length: 21 }, (_, index) => {
              const day = new Date(cycleStart);
              day.setUTCDate(day.getUTCDate() + index);
              const date = day.toISOString().slice(0, 10);
              const entry = daysByDate.get(date);
              let status = "noPlan";
              if (entry?.planId === today.planId) status = adherenceStatus(entry);
              if (date > today.date && (!planChangeDate || date < planChangeDate)) status = "upcoming";
              return <AdherenceDay key={date} date={date} label={t("progress.cycleDay", { day: index + 1 })}
                status={status} today={today.date} fullDate={fullDate.format(day)} cycleDay />;
            })}
          </ol>
        ) : <p className="dashboard-muted">{t("progress.noCycle")}</p>}
      </section>
    </section>
  );
}
