import { useState } from "react";
import { useTranslation } from "react-i18next";
import { getLocale } from "../services/i18n";
import DashboardIcon from "./DashboardIcon";
import ProfileOnboarding from "./auth/ProfileOnboarding";
import WeightHistory from "./WeightHistory";
import WeightTrend from "./WeightTrend";
import {
  apiGoalTypes,
  formatDashboardNumber,
  goalOptions,
  parseApiMeasurement,
} from "../services/dashboardGoals";

export default function WeightGoal({
  profile, goal, savedTargetCaloriesKcal, accountEdits, measurements, showWeightTrend,
}) {
  const { t, i18n } = useTranslation();
  const formatNumber = (value, digits = 0) => formatDashboardNumber(value, digits, getLocale(i18n.resolvedLanguage));
  const [draftGoalType, setGoalType] = useState(null);
  const [draftTargetWeightKg, setTargetWeightKgInput] = useState(null);
  const [error, setError] = useState(null);
  const [status, setStatus] = useState("");
  const goalDisabled = accountEdits.disabled || accountEdits.goalUnavailable;
  const savedGoalType = goalOptions.find(({ value }) => apiGoalTypes[value] === goal?.goalType)?.value;
  const savedTargetWeightKg = goal?.targetWeightKg;
  const weightKgInput = String(profile.weightKg ?? "");
  const goalType = draftGoalType ?? savedGoalType ?? "";
  const targetWeightKgInput = draftTargetWeightKg ?? String(savedTargetWeightKg ?? "");
  const goalInvalid = error?.field === "goal";
  const targetWeightInvalid = error?.field === "target";
  const hasMaintenance = Number.isFinite(profile.maintenanceCaloriesKcal) && profile.maintenanceCaloriesKcal > 0;
  const selectedGoal = goalOptions.find((option) => option.value === goalType);
  const matchesSavedGoal = selectedGoal && goalType === savedGoalType && (draftTargetWeightKg === null
    || (draftTargetWeightKg.trim() ? parseApiMeasurement(draftTargetWeightKg) : null) === savedTargetWeightKg);
  const targetCaloriesKcal = matchesSavedGoal && Number.isFinite(savedTargetCaloriesKcal)
    ? savedTargetCaloriesKcal
    : null;

  const clearFeedback = () => {
    setError(null);
    setStatus("");
  };

  const handleGoalChange = (value) => {
    setGoalType(value);
    clearFeedback();
  };

  const handleSubmit = async (event) => {
    event.preventDefault();
    setStatus("");
    if (!selectedGoal) {
      setError({ field: "goal", messageKey: "validation.goalType" });
      return;
    }

    if (goalDisabled) return;
    const targetWeightKg = targetWeightKgInput.trim() ? parseApiMeasurement(targetWeightKgInput) : null;
    let messageKey;
    if (Number.isNaN(targetWeightKg)) messageKey = "accountEdits.invalidWeight";
    if (targetWeightKg !== null && Number.isFinite(profile.weightKg)) {
      if (goalType === "lose" && targetWeightKg >= profile.weightKg) messageKey = "validation.loseWeight";
      if (goalType === "gain" && targetWeightKg <= profile.weightKg) messageKey = "validation.gainWeight";
    }
    if (messageKey) {
      setError({ field: "target", messageKey });
      return;
    }
    setError(null);
    try {
      await accountEdits.saveGoal({ goalType: apiGoalTypes[goalType], targetWeightKg });
      setGoalType(null);
      setTargetWeightKgInput(null);
      setStatus("accountEdits.goalSaved");
    } catch {
      setError({ messageKey: "accountEdits.goalError" });
    }
  };

  return (
    <section id="weight-goal" aria-labelledby="weight-goal-title" className="dashboard-card weight-goal-section">
      <div className="dashboard-section-heading">
        <div>
          <div className="dashboard-eyebrow">{t("goals.eyebrow")}</div>
          <h2 id="weight-goal-title">{t("goals.title")}</h2>
          <p className="dashboard-muted">
            {t("goals.subtitle")}
          </p>
        </div>
        <span className="dashboard-icon-tile"><DashboardIcon name="target" /></span>
      </div>
      <div className="account-edit-section">
        <h3>{t("accountEdits.profileTitle")}</h3>
        <ProfileOnboarding profile={profile} onSave={accountEdits.saveProfile} disabled={accountEdits.disabled} editing />
      </div>
      <form onSubmit={handleSubmit} noValidate className="weight-goal-layout">
        <div className="weight-goal-fields">
          <fieldset className="goal-options" disabled={goalDisabled}
            aria-describedby={goalInvalid ? "weight-goal-error" : undefined}>
            <legend className="form-label">{t("goals.chooseGoal")}</legend>
            <div className="goal-options-grid">
              {goalOptions.map((option) => (
                <label
                  key={option.value}
                  className={`goal-option ${goalType === option.value ? "is-selected" : ""}`}
                >
                  <input
                    type="radio"
                    name="weight-goal-type"
                    value={option.value}
                    checked={goalType === option.value}
                    required
                    aria-invalid={goalInvalid}
                    onChange={() => handleGoalChange(option.value)}
                  />
                  <span className="goal-option-body">
                    <DashboardIcon name={option.icon} />
                    <strong>{t(option.labelKey)}</strong>
                    <small>{t(option.descriptionKey)}</small>
                    <span className="goal-option-check"><DashboardIcon name="check" /></span>
                  </span>
                </label>
              ))}
            </div>
            {goalInvalid && <p id="weight-goal-error" className="error-message" role="alert">{t(error.messageKey)}</p>}
          </fieldset>
          <div className="goal-input-grid">
            <div className="form-group">
              <label className="form-label" htmlFor="current-weight-kg">
                {t("goals.currentWeight")} <span className="dashboard-sr-only">(kg)</span>
              </label>
              <div className="goal-input-wrapper">
                <input
                  id="current-weight-kg"
                  className="form-input"
                  type="text"
                  inputMode="decimal"
                  placeholder={t("goals.currentPlaceholder")}
                  value={weightKgInput}
                  readOnly
                />
                <span aria-hidden="true">kg</span>
              </div>
            </div>
            <div className="form-group">
              <label className="form-label" htmlFor="target-weight-kg">
                {t("goals.targetWeight")} <span className="dashboard-sr-only">(kg)</span>
              </label>
              <div className="goal-input-wrapper">
                <input
                  id="target-weight-kg"
                  className={`form-input ${targetWeightInvalid ? "has-error" : ""}`}
                  type="text"
                  inputMode="decimal"
                  placeholder={t("goals.targetPlaceholder")}
                  value={targetWeightKgInput}
                  disabled={goalDisabled}
                  onChange={(event) => {
                    setTargetWeightKgInput(event.target.value);
                    clearFeedback();
                  }}
                  aria-invalid={targetWeightInvalid}
                  aria-describedby={targetWeightInvalid ? "weight-goal-error target-weight-hint" : "target-weight-hint"}
                />
                <span aria-hidden="true">kg</span>
              </div>
              <span id="target-weight-hint" className="dashboard-muted goal-field-hint">
                {t("accountEdits.targetOptional")}
              </span>
            </div>
          </div>
          {error && !goalInvalid && <p id="weight-goal-error" className="error-message" role="alert">{t(error.messageKey)}</p>}
          <div className="goal-save-row">
            <button type="submit" className="auth-submit-btn goal-save-button" disabled={goalDisabled}>
              {t("accountEdits.saveGoal")} <DashboardIcon name="arrow" />
            </button>
          </div>
          {status && (
            <p className="goal-save-status" role="status">
              <DashboardIcon name="check" />{t(status)}
            </p>
          )}
        </div>
        <aside className="goal-preview" aria-label={t("goals.preview")}>
          <span className="goal-preview-badge">
            <DashboardIcon name="leaf" />
            {t("goals.preview")}
          </span>
          <h3>{t("goals.previewTitle")}</h3>
          <p className="dashboard-muted">{t("metrics.calorieTarget")}</p>
          <p className="goal-preview-calories">
            <output htmlFor="target-weight-kg" aria-live="polite">
              {formatNumber(targetCaloriesKcal)}
            </output>
            {targetCaloriesKcal !== null && <span>{t("common.kcalPerDay")}</span>}
          </p>
          <dl className="goal-preview-breakdown">
            <div>
              <dt>{t("goals.maintenance")}</dt>
              <dd>{hasMaintenance ? `${formatNumber(profile.maintenanceCaloriesKcal)} kcal` : t("common.unavailable")}</dd>
            </div>
            <div><dt>{t("goals.selectedGoal")}</dt><dd>{selectedGoal ? t(selectedGoal.labelKey) : "—"}</dd></div>
          </dl>
          <p id="goal-preview-note" className="goal-preview-note">
            <DashboardIcon name="info" />
            {t("goals.disclaimer")}
          </p>
        </aside>
      </form>
      {showWeightTrend && (
        <WeightTrend measurements={measurements} currentWeightKg={profile.weightKg} goal={goal}
          historyFailed={accountEdits.historyFailed} />
      )}
      <WeightHistory measurements={measurements} accountEdits={accountEdits} />
    </section>
  );
}
