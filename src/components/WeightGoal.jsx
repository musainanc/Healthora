import { useState } from "react";
import DashboardIcon from "./DashboardIcon";
import {
  formatDashboardNumber,
  getTargetCaloriesKcal,
  goalOptions,
  strategyOptions,
  validateWeightGoal,
} from "../services/dashboardGoals";

export default function WeightGoal({ profile, goal, isMock, onApplyGoal }) {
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
      setError(validationError || "Kalori hedefi için geçerli bir strateji seçin.");
      return;
    }
    setError("");
    onApplyGoal({ type: goalType, targetWeightKg, strategy });
    setStatus("Hedef bu oturumda uygulandı. Kalıcı olarak kaydedilmedi; sayfa yenilendiğinde sıfırlanır.");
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
      <form onSubmit={handleSubmit} noValidate className="weight-goal-layout">
        <div className="weight-goal-fields">
          <fieldset className="goal-options">
            <legend className="form-label">Hedefin</legend>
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
                    <strong>{option.label}</strong>
                    <small>{option.description}</small>
                    <span className="goal-option-check"><DashboardIcon name="check" /></span>
                  </span>
                </label>
              ))}
            </div>
          </fieldset>
          <div className="goal-input-grid">
            <div className="form-group">
              <label className="form-label" htmlFor="current-weight-kg">
                Mevcut kilo <span className="dashboard-sr-only">(kg)</span>
              </label>
              <div className="goal-input-wrapper">
                <input
                  id="current-weight-kg"
                  className="form-input"
                  type="text"
                  value={formatDashboardNumber(profile.weightKg, 1)}
                  readOnly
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
          {error && <p id="weight-goal-error" className="error-message" role="alert">{error}</p>}
          <div className="goal-save-row">
            <button type="submit" className="auth-submit-btn goal-save-button">
              Hedefi Kaydet <DashboardIcon name="arrow" />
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
              <dd>{formatDashboardNumber(profile.maintenanceCaloriesKcal)} kcal</dd>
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
