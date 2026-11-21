import { useState } from "react";
import { useTranslation } from "react-i18next";
import { heightRangeCm, isMeasurementInRange, parsePositiveDecimal } from "../services/dashboardGoals";

export default function HeightForm({ savedHeightCm, onApplyHeight }) {
  const { t } = useTranslation();
  const [draftHeight, setHeightInput] = useState(null);
  const [feedback, setFeedback] = useState(null);
  const heightInput = draftHeight ?? (isMeasurementInRange(savedHeightCm, heightRangeCm) ? String(savedHeightCm) : "");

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
          <label id="height-form-label" className="form-label" htmlFor="height-cm">{t("height.label")}</label>
          <input
            id="height-cm"
            className={`form-input ${invalid ? "has-error" : ""}`}
            type="text"
            inputMode="decimal"
            placeholder={t("height.placeholder")}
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
        <button type="submit" className="auth-submit-btn goal-save-button">{t("height.apply")}</button>
      </div>
      {invalid && (
        <p id="height-form-error" className="error-message" role="alert">
          {t("height.rangeError", { min: heightRangeCm.min, max: heightRangeCm.max })}
        </p>
      )}
      <p id="height-form-note" className="dashboard-muted">{t("height.sessionNote")}</p>
      {feedback === "success" && <p className="goal-save-status" role="status">{t("height.applied")}</p>}
    </form>
  );
}
