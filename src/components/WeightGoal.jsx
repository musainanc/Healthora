import { useState } from "react";
import { useTranslation } from "react-i18next";
import { getLocale } from "../services/i18n";
import { apiGoalTypes, formatDashboardNumber, goalOptions, parseApiMeasurement } from "../services/dashboardGoals";
import AdherenceTracker from "./AdherenceTracker";
import DailyCheckIn from "./DailyCheckIn";
import DashboardIcon from "./DashboardIcon";
import WeightHistory from "./WeightHistory";

function localDateTime(date) {
  const local = new Date(date.getTime() - date.getTimezoneOffset() * 60_000);
  return local.toISOString().slice(0, 16);
}

function goalProgress(goal, currentWeightKg) {
  const start = goal?.goalStartWeightKg;
  const target = goal?.targetWeightKg;
  if (!["weight_loss", "weight_gain"].includes(goal?.goalType) || !Number.isFinite(start) ||
      !Number.isFinite(target) || !Number.isFinite(currentWeightKg) || start === target) return null;
  if (goal.goalReached) return 100;
  const done = (start - currentWeightKg) / (start - target);
  return Math.round(100 * Math.min(1, Math.max(0, done)));
}

function MeasurementForm({ profile, accountEdits, measurements, editing, onDone, feedback, onFeedback }) {
  const { t, i18n } = useTranslation();
  const locale = getLocale(i18n.resolvedLanguage);
  const [weightInput, setWeightInput] = useState(editing ? String(editing.weightKg) : "");
  const [dateInput, setDateInput] = useState(editing ? localDateTime(new Date(editing.measuredAt)) : "");
  const [showTime, setShowTime] = useState(Boolean(editing));
  const disabled = accountEdits.disabled || measurements === null;

  async function submit(event) {
    event.preventDefault();
    if (disabled) return;
    const weightKg = parseApiMeasurement(weightInput);
    if (!Number.isFinite(weightKg)) {
      onFeedback({ error: "invalidWeight" });
      return;
    }
    const originalDateInput = editing ? localDateTime(new Date(editing.measuredAt)) : "";
    let measuredAt;
    if (dateInput !== originalDateInput) {
      const date = new Date(dateInput);
      if (!Number.isFinite(date.getTime()) || date.getTime() > Date.now() || localDateTime(date) !== dateInput) {
        onFeedback({ error: "invalidDate" });
        return;
      }
      measuredAt = date.toISOString();
    }
    onFeedback(null);
    try {
      await accountEdits.saveWeight({ id: editing?.id, weightKg, measuredAt });
      onFeedback({ status: editing ? "weightUpdated" : "weightAdded" });
      setWeightInput("");
      setDateInput("");
      setShowTime(false);
      onDone();
    } catch {
      onFeedback({ error: "weightError" });
    }
  }

  return (
    <form className="measurement-form" onSubmit={submit} noValidate>
      <fieldset className="hl-fieldset" disabled={disabled} onChange={() => onFeedback(null)}>
        <legend className="measurement-legend">{t(editing ? "goalView.editMeasurement" : "goalView.addMeasurement")}</legend>
        <div className="measurement-row">
          <div className="form-group measurement-weight">
            <label className="hl-sr-only" htmlFor="measurement-kg">{t("accountEdits.measurement")}</label>
            <div className="hl-unit-input">
              <input id="measurement-kg" className="form-input" inputMode="decimal" required value={weightInput}
                placeholder={Number.isFinite(profile.weightKg) ? formatDashboardNumber(profile.weightKg, 2, locale) : ""}
                aria-invalid={feedback?.error === "invalidWeight"} aria-describedby="measurement-hint"
                onChange={(event) => setWeightInput(event.target.value)} />
              <span aria-hidden="true">kg</span>
            </div>
          </div>
          {!showTime && (
            <button type="button" className="hl-btn hl-btn-secondary measurement-time-toggle"
              aria-label={t("goalView.changeTime")} onClick={() => setShowTime(true)}>
              <DashboardIcon name="calendar" />{t("goalView.now")}
            </button>
          )}
          <button type="submit" className="hl-btn hl-btn-primary">
            {t(editing ? "accountEdits.saveWeightEdit" : "goalView.save")}
          </button>
          {editing && (
            <button type="button" className="hl-btn hl-btn-ghost" onClick={() => {
              onFeedback(null);
              onDone();
            }}>{t("accountEdits.cancel")}</button>
          )}
        </div>
        {showTime && (
          <div className="form-group measurement-time">
            <label className="form-label" htmlFor="measurement-date">{t("accountEdits.measurementDate")}</label>
            <input id="measurement-date" className="form-input" type="datetime-local" value={dateInput}
              required={Boolean(editing)} aria-invalid={feedback?.error === "invalidDate"}
              onChange={(event) => setDateInput(event.target.value)} />
          </div>
        )}
        <p id="measurement-hint" className="form-hint">{t("goalView.measurementHint")}</p>
      </fieldset>
    </form>
  );
}

export default function WeightGoal({
  profile, goal, savedTargetCaloriesKcal, accountEdits, measurements, showWeightTrend,
  today, adherence, activePlan, onCheckInSaved, onEditProfile,
}) {
  const { t, i18n } = useTranslation();
  const locale = getLocale(i18n.resolvedLanguage);
  const format = (value, digits = 0) => formatDashboardNumber(value, digits, locale);
  const [editing, setEditing] = useState(null);
  const [feedback, setFeedback] = useState(null);
  const goalOption = goalOptions.find(({ value }) => apiGoalTypes[value] === goal?.goalType);
  const currentWeightKg = profile.weightKg;
  const targetWeightKg = goal?.targetWeightKg;
  const progress = goalProgress(goal, currentWeightKg);
  const latest = measurements?.at(-1);
  const maintenance = profile.maintenanceCaloriesKcal;
  const target = savedTargetCaloriesKcal;
  const difference = Number.isFinite(target) && Number.isFinite(maintenance) ? target - maintenance : null;
  const lastMeasured = latest && new Intl.DateTimeFormat(locale, { dateStyle: "medium", timeStyle: "short" })
    .format(new Date(latest.measuredAt));
  const deletedEditing = feedback?.deletedId && feedback.deletedId === editing?.id;
  const activeEdit = deletedEditing ? null : editing;

  return (
    <section id="weight-goal" aria-labelledby="weight-goal-title" className="goal-view">
      <div className="view-heading">
        <div>
          <h1 id="weight-goal-title">{t("goalView.title")}</h1>
          <p>{t("goalView.subtitle")}</p>
        </div>
        <button type="button" className="goal-badge" onClick={onEditProfile} disabled={!onEditProfile || accountEdits.disabled}>
          <DashboardIcon name={goalOption?.icon ?? "target"} />
          {goalOption ? t("goalView.goalBadge", { goal: t(goalOption.labelKey) }) : t("goalView.setGoal")}
          <DashboardIcon name="pencil" className="goal-badge-edit" />
        </button>
      </div>

      <div className="goal-grid">
        <section className="hl-card weight-card" aria-labelledby="weight-card-title">
          <div className="weight-card-top">
            <div className="weight-current">
              <h2 id="weight-card-title">{t("goals.currentWeight")}</h2>
              <p className="weight-current-value hl-num">
                {Number.isFinite(currentWeightKg) ? <>{format(currentWeightKg, 2)}<small> kg</small></> : "—"}
              </p>
              <p className="hl-muted weight-current-note">
                {lastMeasured ? t("goalView.lastMeasured", { date: lastMeasured }) : t("summary.noWeight")}
              </p>
            </div>
            <div className="weight-target">
              <span className="weight-target-label">{t("goals.targetWeight")}</span>
              <span className="weight-target-value hl-num">
                {Number.isFinite(targetWeightKg) ? `${format(targetWeightKg, 2)} kg` : "—"}
              </span>
              {Number.isFinite(goal?.remainingWeightKg) && (
                <span className="hl-muted">
                  {goal.goalReached ? t("goalView.reached") : t("goalView.remaining", { value: format(goal.remainingWeightKg, 2) })}
                </span>
              )}
            </div>
          </div>
          {progress !== null && (
            <div className="goal-progress">
              <div className="goal-progress-track" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={progress}
                aria-label={t("goalView.progressLabel", { percent: progress })}>
                <span style={{ width: `${progress}%` }} />
              </div>
              <div className="goal-progress-labels hl-num">
                <span>{t("goalView.start", { value: format(goal.goalStartWeightKg, 2) })}</span>
                <span className="goal-progress-percent">{t("goalView.progress", { percent: progress })}</span>
                <span>{t("goalView.target", { value: format(targetWeightKg, 2) })}</span>
              </div>
            </div>
          )}
          <MeasurementForm key={activeEdit?.id ?? "new"} profile={profile} accountEdits={accountEdits}
            measurements={measurements} editing={activeEdit} onDone={() => setEditing(null)}
            feedback={feedback} onFeedback={setFeedback} />
          {feedback?.error && <p className="status-alert error" role="alert">{t(`accountEdits.${feedback.error}`)}</p>}
          {feedback?.status && (
            <p className="status-alert success" role="status"><DashboardIcon name="check" />{t(`accountEdits.${feedback.status}`)}</p>
          )}
        </section>

        <div className="goal-side">
          <DailyCheckIn today={today} status={adherence?.todayStatus} onSaved={onCheckInSaved} />
          <section className="hl-card energy-card" aria-labelledby="energy-title">
            <h2 id="energy-title">{t("goalView.energy")}</h2>
            <p className="energy-value hl-num">
              {Number.isFinite(target) ? <>{format(target)}<small> {t("goalView.targetKcal")}</small></> : "—"}
            </p>
            <dl className="energy-facts hl-num">
              <div><dt>{t("goalView.maintenance")}</dt><dd>{Number.isFinite(maintenance) ? `${format(maintenance)} kcal` : "—"}</dd></div>
              <div><dt>{t("goalView.difference")}</dt><dd>{Number.isFinite(difference)
                ? `${difference > 0 ? "+" : difference < 0 ? "−" : ""}${format(Math.abs(difference))} kcal` : "—"}</dd></div>
            </dl>
            <p className="energy-note"><DashboardIcon name="info" />{t("goalView.energyNote")}</p>
          </section>
        </div>
      </div>

      <AdherenceTracker today={today} history={adherence?.history} activePlan={activePlan}
        streakCount={adherence?.streakCount ?? 0} />

      <WeightHistory measurements={measurements} goal={goal} accountEdits={accountEdits} showTrend={showWeightTrend}
        editingId={activeEdit?.id} onEdit={(measurement) => {
          setFeedback(null);
          setEditing(measurement);
          requestAnimationFrame(() => document.getElementById("measurement-kg")?.focus());
        }}
        onFeedback={setFeedback} />
    </section>
  );
}
