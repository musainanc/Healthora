import { useState } from "react";
import { heightRangeCm, isMeasurementInRange, parsePositiveDecimal } from "../services/dashboardGoals";

export default function HeightForm({ savedHeightCm, onApplyHeight }) {
  const [heightInput, setHeightInput] = useState(() =>
    isMeasurementInRange(savedHeightCm, heightRangeCm) ? String(savedHeightCm) : ""
  );
  const [feedback, setFeedback] = useState(null);

  function handleSubmit(event) {
    event.preventDefault();
    const heightCm = parsePositiveDecimal(heightInput);
    if (!isMeasurementInRange(heightCm, heightRangeCm)) {
      setFeedback("error");
      return;
    }

    onApplyHeight(heightCm);
    setFeedback("success");
  }

  const invalid = feedback === "error";

  return (
    <form className="height-form" aria-labelledby="height-form-label" onSubmit={handleSubmit} noValidate>
      <div className="height-form-fields">
        <div className="form-group">
          <label id="height-form-label" className="form-label" htmlFor="height-cm">Boy (cm)</label>
          <input
            id="height-cm"
            className={`form-input ${invalid ? "has-error" : ""}`}
            type="text"
            inputMode="decimal"
            placeholder="Boyunuzu cm cinsinden girin"
            value={heightInput}
            onChange={(event) => {
              setHeightInput(event.target.value);
              setFeedback(null);
            }}
            required
            aria-invalid={invalid}
            aria-describedby={invalid ? "height-form-error height-form-note" : "height-form-note"}
          />
        </div>
        <button type="submit" className="auth-submit-btn goal-save-button">Boyu Uygula</button>
      </div>
      {invalid && (
        <p id="height-form-error" className="error-message" role="alert">
          Boy için {heightRangeCm.min}–{heightRangeCm.max} cm arasında bir değer girin.
        </p>
      )}
      <p id="height-form-note" className="dashboard-muted">Boy bilgisi bu oturum için geçerlidir. Sayfa yenilendiğinde sıfırlanır.</p>
      {feedback === "success" && <p className="goal-save-status" role="status">Boy bilgisi bu oturum için güncellendi.</p>}
    </form>
  );
}
