import { useState } from "react";
import { useTranslation } from "react-i18next";
import { getLocale } from "../services/i18n";
import DashboardIcon from "./DashboardIcon";
import {
  formatDashboardNumber,
  getTargetCaloriesKcal,
  goalOptions,
  strategyOptions,
  validateWeightGoal,
} from "../services/dashboardGoals";

export default function WeightGoal({ profile, goal, isMock, onApplyGoal }) {
  const { t, i18n } = useTranslation();
  const formatNumber = (value, digits = 0) => formatDashboardNumber(value, digits, getLocale(i18n.resolvedLanguage));
  const [goalType, setGoalType] = useState(goal.type);
  const [targetWeightKgInput, setTargetWeightKgInput] = useState(String(goal.targetWeightKg));
  const [strategy, setStrategy] = useState(goal.strategy);
  const [error, setError] = useState("");
  const [status, setStatus] = useState("");
  const isMaintaining = goalType === "maintain";
  const targetWeightKg = isMaintaining
    ? profile.weightKg
    : targetWeightKgInput.trim() === "" ? NaN : Number(targetWeightKgInput);
  const targetCaloriesKcal = getTargetCaloriesKcal(profile.maintenanceCaloriesKcal, goalType, strategy);
  const selectedGoal = goalOptions.find((option) => option.value === goalType);
  const selectedStrategy = strategyOptions.find((option) => option.value === strategy);
  const calorieAdjustmentKcal = targetCaloriesKcal === null ? null : targetCaloriesKcal - profile.maintenanceCaloriesKcal;

  const clearFeedback = () => {
    setError("");
    setStatus("");
  };

  const handleGoalChange = (value) => {
    setGoalType(value);
    clearFeedback();
  };

  const handleSubmit = (event) => {
    event.preventDefault();
    setStatus("");
    const validationError = validateWeightGoal(profile.weightKg, targetWeightKg, goalType);
    if (validationError || targetCaloriesKcal === null) {
      setError(validationError || "validation.strategy");
      return;
    }
    setError("");
    onApplyGoal({ type: goalType, targetWeightKg, strategy });
    setStatus("goals.saved");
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
      <form onSubmit={handleSubmit} noValidate className="weight-goal-layout">
        <div className="weight-goal-fields">
          <fieldset className="goal-options">
            <legend className="form-label">{t("goals.goal")}</legend>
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
                  value={formatNumber(profile.weightKg, 1)}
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
                  className={`form-input ${error ? "has-error" : ""}`}
                  type="number"
                  inputMode="decimal"
                  min="0.1"
                  step="0.1"
                  value={isMaintaining ? profile.weightKg : targetWeightKgInput}
                  onChange={(event) => {
                    setTargetWeightKgInput(event.target.value);
                    clearFeedback();
                  }}
                  readOnly={isMaintaining}
                  required
                  aria-invalid={Boolean(error)}
                  aria-describedby={error ? "weight-goal-error goal-preview-note" : "goal-preview-note"}
                />
                <span aria-hidden="true">kg</span>
              </div>
            </div>
          </div>
          <div className="form-group">
            <label className="form-label" htmlFor="goal-strategy">{t("goals.strategy")}</label>
            <select
              id="goal-strategy"
              className="form-input"
              value={strategy}
              onChange={(event) => {
                setStrategy(event.target.value);
                clearFeedback();
              }}
              disabled={isMaintaining}
            >
              {strategyOptions.map((option) => (
                <option key={option.value} value={option.value}>
                  {t("goals.strategyOption", { label: t(option.labelKey), adjustment: formatNumber(option.adjustmentKcal), unit: t("common.kcalPerDay") })}
                </option>
              ))}
            </select>
            <span className="dashboard-muted goal-field-hint">
              {isMaintaining
                ? t("goals.maintainHint")
                : t("goals.strategyHint")}
            </span>
          </div>
          {error && <p id="weight-goal-error" className="error-message" role="alert">{t(error)}</p>}
          <div className="goal-save-row">
            <button type="submit" className="auth-submit-btn goal-save-button">
              {t("goals.save")} <DashboardIcon name="arrow" />
            </button>
            <span className="dashboard-muted">{t("goals.sessionOnly")}</span>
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
            {t(isMock ? "goals.mockPreview" : "goals.preview")}
          </span>
          <h3>{t("goals.previewTitle")}</h3>
          <p className="dashboard-muted">{t("metrics.calorieTarget")}</p>
          <p className="goal-preview-calories">
            <output htmlFor="goal-strategy" aria-live="polite">
              {formatNumber(targetCaloriesKcal)}
            </output>
            <span>{t("common.kcalPerDay")}</span>
          </p>
          <dl className="goal-preview-breakdown">
            <div>
              <dt>{t("goals.maintenance")}</dt>
              <dd>{formatNumber(profile.maintenanceCaloriesKcal)} kcal</dd>
            </div>
            <div>
              <dt>{t("goals.adjustment")}</dt>
              <dd>
                {calorieAdjustmentKcal > 0 ? "+" : ""}
                {formatNumber(calorieAdjustmentKcal)} kcal
              </dd>
            </div>
            <div><dt>{t("goals.selectedGoal")}</dt><dd>{selectedGoal ? t(selectedGoal.labelKey) : "—"}</dd></div>
            <div><dt>{t("goals.selectedStrategy")}</dt><dd>{isMaintaining ? t("goals.balance") : selectedStrategy ? t(selectedStrategy.labelKey) : "—"}</dd></div>
          </dl>
          <p id="goal-preview-note" className="goal-preview-note">
            <DashboardIcon name="info" />
            {t("goals.disclaimer")}
          </p>
        </aside>
      </form>
    </section>
  );
}
