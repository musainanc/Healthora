import { Trans, useTranslation } from "react-i18next";
import { getLocale } from "../services/i18n";
import { formatDashboardNumber } from "../services/dashboardGoals";
import DashboardIcon from "./DashboardIcon";
import MealList, { DayTotals } from "./MealList";

const classificationKeys = {
  "Düşük kilolu": "metrics.underweight",
  "Normal aralık": "metrics.normalRange",
  "Fazla kilolu": "metrics.overweight",
  "Obezite aralığı": "metrics.obesityRange",
};

function StatTile({ icon, label, value, unit, note, accent = false, noteTone }) {
  return (
    <article className={`overview-stat${accent ? " overview-stat-accent" : ""}`} aria-label={label}>
      <span className="overview-stat-label"><DashboardIcon name={icon} />{label}</span>
      <span className="overview-stat-value hl-num">{value}{unit && <small> {unit}</small>}</span>
      {note && <span className={`overview-stat-note${noteTone ? ` overview-stat-note-${noteTone}` : ""}`}>{note}</span>}
    </article>
  );
}

function CheckInSummary({ adherence, today, locale }) {
  const { t } = useTranslation();
  if (!adherence) return null;
  const streak = new Intl.NumberFormat(locale, { style: "unit", unit: "day", unitDisplay: "long" })
    .format(adherence.streakCount);
  return (
    <a href="#weight-goal" className="overview-checkin">
      <span className="overview-checkin-text">
        <span className="overview-checkin-label">{t("overview.checkInLabel")}</span>
        <strong>{t(`calendar.checkIn.${adherence.todayStatus}`)}</strong>
        <span className="overview-checkin-streak">{t("summary.streak", { streak })}</span>
      </span>
      <span className="overview-checkin-action">
        {t(adherence.todayStatus === "unanswered" && today?.planId ? "overview.checkInAction" : "overview.checkInOpen")}
        <DashboardIcon name="arrow" />
      </span>
    </a>
  );
}

export default function Overview({ userName, dateIso, dateLabel, data }) {
  const { t, i18n } = useTranslation();
  const locale = getLocale(i18n.resolvedLanguage);
  const format = (value, digits = 0) => formatDashboardNumber(value, digits, locale);
  const profile = data?.profile ?? {};
  const today = data?.today;
  const activePlan = data?.activePlan;
  const goal = data?.goal;
  const target = data?.targetCaloriesKcal;
  const maintenance = profile.maintenanceCaloriesKcal;
  const classificationKey = classificationKeys[profile.bmiClassification];
  const hasWeight = Number.isFinite(profile.weightKg);
  const weightChange = goal?.weightChangeKg;
  const planDay = today?.planId && Number.isFinite(today.dayNumber) ? today.dayNumber : null;

  return (
    <>
      <section className="overview-hero" aria-labelledby="dashboard-welcome-title">
        <div className="overview-hero-text">
          <time dateTime={dateIso} className="dashboard-date">{dateLabel}</time>
          <h1 id="dashboard-welcome-title">
            <Trans i18nKey="dashboard.greeting" values={{ name: userName }} components={{ user: <span /> }} />
          </h1>
          <p>{planDay ? t("overview.greetingDay", { day: planDay }) : t("overview.greetingNoPlan")}</p>
        </div>
        <CheckInSummary adherence={data?.adherence} today={today} locale={locale} />
      </section>

      {(!data?.profile || data.profileComplete === false) && (
        <p className="status-alert error">{t("dashboard.profileIncomplete")}</p>
      )}

      <section className="overview-stats" aria-label={t("overview.metricsLabel")}>
        <StatTile accent icon="flame" label={t("metrics.calorieTarget")}
          value={format(target)} unit={Number.isFinite(target) ? "kcal" : null}
          note={!Number.isFinite(target) ? t("overview.calorieMissing")
            : Number.isFinite(maintenance) ? `${t("goalView.maintenance")}: ${format(maintenance)} kcal`
            : t("overview.calorieHint")} />
        <StatTile icon="scale" label={t("summary.latestWeight")}
          value={hasWeight ? format(profile.weightKg, 2) : "—"} unit={hasWeight ? "kg" : null}
          note={!hasWeight ? t("summary.noWeight") : Number.isFinite(weightChange) && weightChange !== 0
            ? t("overview.weightChange", { value: `${weightChange > 0 ? "+" : "−"}${format(Math.abs(weightChange), 2)}` })
            : null}
          noteTone={hasWeight ? "green" : undefined} />
        <StatTile icon="target" label={t("metrics.bmi")} value={format(profile.bmiKgPerM2, 1)}
          note={classificationKey ? t(classificationKey) : t("metrics.bmiMissing")} />
        <StatTile icon="activity" label={t("metrics.bmr")} value={format(profile.bmrKcal)}
          unit={Number.isFinite(profile.bmrKcal) ? "kcal" : null} note={t("overview.bmrHint")} />
      </section>

      <section className="hl-card overview-meals" aria-labelledby="today-meals-title">
        <header className="overview-meals-header">
          <div className="overview-meals-title">
            <span className="hl-tile-icon" aria-hidden="true"><DashboardIcon name="meals" /></span>
            <div>
              <h2 id="today-meals-title">{t("summary.todayMeals")}</h2>
              {activePlan ? (
                <p>{planDay
                  ? t("overview.planDay", { title: activePlan.title || t("summary.planActive"), day: planDay })
                  : activePlan.title || t("summary.planActive")}</p>
              ) : <p>{t("summary.noPlan")}</p>}
            </div>
          </div>
          {activePlan
            ? <a href="#calendar" className="hl-link-btn">{t("overview.viewCalendar")} <DashboardIcon name="arrow" /></a>
            : <a href="#nutrition-plans" className="hl-link-btn">{t("overview.openPlans")} <DashboardIcon name="arrow" /></a>}
        </header>
        {today?.planId ? (
          <>
            <DayTotals day={today} meals={today.meals} />
            {today.meals.length
              ? <MealList meals={today.meals} />
              : <p className="overview-empty">{t("summary.noMeals")}</p>}
          </>
        ) : today && <p className="overview-empty">{t("calendar.noPlan")}</p>}
      </section>
    </>
  );
}
