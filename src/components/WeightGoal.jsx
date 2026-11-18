import { useState } from "react";
import HeightForm from "./HeightForm";
import DashboardIcon from "./DashboardIcon";
import {
  formatDashboardNumber,
  getTargetCaloriesKcal,
  goalOptions,
  isMeasurementInRange,
  parsePositiveDecimal,
  strategyOptions,
  validateWeightGoal,
  weightRangeKg,
} from "../services/dashboardGoals";

function initialWeightInput(weightKg, hasSavedWeights) {
  return hasSavedWeights && isMeasurementInRange(weightKg, weightRangeKg) ? String(weightKg) : "";
}

export default function WeightGoal({ profile, goal, isMock, hasSavedWeights, onApplyGoal, savedHeightCm, onApplyHeight }) {
  const [weightKgInput, setWeightKgInput] = useState(() => initialWeightInput(profile.weightKg, hasSavedWeights));
  const [goalType, setGoalType] = useState(() => goalOptions.some(({ value }) => value === goal?.type) ? goal.type : "");
  const [targetWeightKgInput, setTargetWeightKgInput] = useState(() => initialWeightInput(goal?.targetWeightKg, hasSavedWeights));
  const [strategy, setStrategy] = useState(goal?.strategy ?? strategyOptions[0].value);
  const [error, setError] = useState(null);
  const [status, setStatus] = useState("");
  const isMaintaining = goalType === "maintain";
  const goalInvalid = error?.field === "goal";
  const currentWeightInvalid = error?.field === "current";
  const targetWeightInvalid = error?.field === "target";
  const targetCaloriesKcal = getTargetCaloriesKcal(profile.maintenanceCaloriesKcal, goalType, strategy);
  const selectedGoal = goalOptions.find((option) => option.value === goalType);
  const selectedStrategy = strategyOptions.find((option) => option.value === strategy);
  const calorieAdjustmentKcal = targetCaloriesKcal === null ? null : targetCaloriesKcal - profile.maintenanceCaloriesKcal;

  const clearFeedback = () => {
    setError(null);
    setStatus("");
  };

  const handleGoalChange = (value) => {
    setGoalType(value);
    clearFeedback();
  };

  const handleSubmit = (event) => {
    event.preventDefault();
    setStatus("");
    if (!selectedGoal) {
      setError({ field: "goal", message: "Devam etmek için bir kilo hedefi seçin." });
      return;
    }

    const weightKg = parsePositiveDecimal(weightKgInput);
    const targetWeightKg = isMaintaining ? weightKg : parsePositiveDecimal(targetWeightKgInput);
    const validationError = validateWeightGoal(weightKg, targetWeightKg, goalType);
    if (validationError) {
      setError({ field: isMeasurementInRange(weightKg, weightRangeKg) ? "target" : "current", message: validationError });
      return;
    }
    if (targetCaloriesKcal === null) {
      setError({ field: "strategy", message: "Kalori hedefi için geçerli bir strateji seçin." });
      return;
    }

    setError(null);
    onApplyGoal({ weightKg, goal: { type: goalType, targetWeightKg, strategy } });
    setStatus("Kilo ve hedef bu oturum için güncellendi. Sayfa yenilendiğinde değişiklikler sıfırlanır.");
  };

  return (
    <section id="weight-goal" aria-labelledby="weight-goal-title" className="dashboard-card weight-goal-section">
      <div className="dashboard-section-heading">
        <div>
          <div className="dashboard-eyebrow">SANA AİT BİR YOLCULUK</div>
          <h2 id="weight-goal-title">Kilo hedefini belirle</h2>
          <p className="dashboard-muted">
            Hedefini seç, günlük enerji görünümünü birlikte düzenleyelim.
          </p>
        </div>
        <span className="dashboard-icon-tile"><DashboardIcon name="target" /></span>
      </div>
      <HeightForm savedHeightCm={savedHeightCm} onApplyHeight={onApplyHeight} />
      <form onSubmit={handleSubmit} noValidate className="weight-goal-layout">
        <div className="weight-goal-fields">
          <fieldset className="goal-options" aria-describedby={goalInvalid ? "weight-goal-error" : undefined}>
            <legend className="form-label">Lütfen hedefinizi seçin</legend>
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
                    <strong>{option.label}</strong>
                    <small>{option.description}</small>
                    <span className="goal-option-check"><DashboardIcon name="check" /></span>
                  </span>
                </label>
              ))}
            </div>
            {goalInvalid && <p id="weight-goal-error" className="error-message" role="alert">{error.message}</p>}
          </fieldset>
          <div className="goal-input-grid">
            <div className="form-group">
              <label className="form-label" htmlFor="current-weight-kg">
                Mevcut kilo <span className="dashboard-sr-only">(kg)</span>
              </label>
              <div className="goal-input-wrapper">
                <input
                  id="current-weight-kg"
                  className={`form-input ${currentWeightInvalid ? "has-error" : ""}`}
                  type="text"
                  inputMode="decimal"
                  placeholder="Mevcut kilonuzu girin"
                  value={weightKgInput}
                  onChange={(event) => {
                    const value = event.target.value;
                    setWeightKgInput(value);
                    clearFeedback();
                  }}
                  required
                  aria-invalid={currentWeightInvalid}
                  aria-describedby={currentWeightInvalid ? "weight-goal-error" : undefined}
                />
                <span aria-hidden="true">kg</span>
              </div>
            </div>
            <div className="form-group">
              <label className="form-label" htmlFor="target-weight-kg">
                Hedef kilo <span className="dashboard-sr-only">(kg)</span>
              </label>
              <div className="goal-input-wrapper">
                <input
                  id="target-weight-kg"
                  className={`form-input ${targetWeightInvalid ? "has-error" : ""}`}
                  type="text"
                  inputMode="decimal"
                  placeholder="Hedef kilonuzu girin"
                  value={isMaintaining ? weightKgInput : targetWeightKgInput}
                  readOnly={isMaintaining}
                  onChange={(event) => {
                    setTargetWeightKgInput(event.target.value);
                    clearFeedback();
                  }}
                  required
                  aria-invalid={targetWeightInvalid}
                  aria-describedby={targetWeightInvalid ? "weight-goal-error target-weight-hint" : "target-weight-hint"}
                />
                <span aria-hidden="true">kg</span>
              </div>
              <span id="target-weight-hint" className="dashboard-muted goal-field-hint">
                {isMaintaining && "Kiloyu koruma modunda hedef kilo, mevcut kiloyu izler."}
              </span>
            </div>
          </div>
          <div className="form-group">
            <label className="form-label" htmlFor="goal-strategy">Hedef stratejisi</label>
            <select
              id="goal-strategy"
              className="form-input"
              value={strategy}
              onChange={(event) => {
                setStrategy(event.target.value);
                clearFeedback();
              }}
              disabled={isMaintaining}
              aria-invalid={error?.field === "strategy"}
              aria-describedby={error?.field === "strategy" ? "weight-goal-error" : undefined}
            >
              {strategyOptions.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label} · örnek {option.adjustmentKcal} kcal/gün fark
                </option>
              ))}
            </select>
            <span className="dashboard-muted goal-field-hint">
              {isMaintaining
                ? "Kiloyu korurken enerji farkı uygulanmaz."
                : "Strateji değerleri yalnızca arayüz önizlemesi içindir."}
            </span>
          </div>
          {error && !goalInvalid && <p id="weight-goal-error" className="error-message" role="alert">{error.message}</p>}
          <div className="goal-save-row">
            <button type="submit" className="auth-submit-btn goal-save-button">
              Kiloyu ve Hedefi Uygula <DashboardIcon name="arrow" />
            </button>
            <span className="dashboard-muted">Yalnızca bu oturum için</span>
          </div>
          {status && (
            <p className="goal-save-status" role="status">
              <DashboardIcon name="check" />{status}
            </p>
          )}
        </div>
        <aside className="goal-preview" aria-label="Hedef önizlemesi">
          <span className="goal-preview-badge">
            <DashboardIcon name="leaf" />
            {isMock ? "Örnek hedef önizlemesi" : "Hedef önizlemesi"}
          </span>
          <h3>Her gün, hedefine<br />bir adım daha.</h3>
          <p className="dashboard-muted">Günlük kalori hedefi</p>
          <p className="goal-preview-calories">
            <output htmlFor="goal-strategy" aria-live="polite">
              {formatDashboardNumber(targetCaloriesKcal)}
            </output>
            <span>kcal/gün</span>
          </p>
          <dl className="goal-preview-breakdown">
            <div>
              <dt>Koruma değeri</dt>
              <dd>{formatDashboardNumber(profile.maintenanceCaloriesKcal)} kcal{isMock && " · örnek"}</dd>
            </div>
            <div>
              <dt>Strateji farkı</dt>
              <dd>
                {calorieAdjustmentKcal > 0 ? "+" : ""}
                {formatDashboardNumber(calorieAdjustmentKcal)} kcal
              </dd>
            </div>
            <div><dt>Seçilen hedef</dt><dd>{selectedGoal?.label || "—"}</dd></div>
            <div><dt>Strateji</dt><dd>{isMaintaining ? "Denge" : selectedStrategy?.label || "—"}</dd></div>
          </dl>
          <p id="goal-preview-note" className="goal-preview-note">
            <DashboardIcon name="info" />
            Bu önizleme kişisel beslenme önerisi veya tıbbi teşhis değildir.
          </p>
        </aside>
      </form>
    </section>
  );
}
