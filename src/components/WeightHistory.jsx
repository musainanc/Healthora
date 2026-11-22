import { useState } from "react";
import { useTranslation } from "react-i18next";
import { formatDashboardNumber, parseApiMeasurement } from "../services/dashboardGoals";
import { getLocale } from "../services/i18n";

function localDateTime(date) {
  const local = new Date(date.getTime() - date.getTimezoneOffset() * 60_000);
  return local.toISOString().slice(0, 16);
}

export default function WeightHistory({ measurements, accountEdits }) {
  const { t, i18n } = useTranslation();
  const [editing, setEditing] = useState(null);
  const [weightInput, setWeightInput] = useState("");
  const [dateInput, setDateInput] = useState("");
  const [feedback, setFeedback] = useState(null);
  const locale = getLocale(i18n.resolvedLanguage);
  const dateFormat = new Intl.DateTimeFormat(locale, { dateStyle: "medium", timeStyle: "short" });
  const { saveWeight, deleteWeight } = accountEdits;
  const disabled = accountEdits.disabled || measurements === null;

  function reset() {
    setEditing(null);
    setWeightInput("");
    setDateInput("");
  }

  async function submit(event) {
    event.preventDefault();
    if (disabled) return;
    const weightKg = parseApiMeasurement(weightInput);
    if (!Number.isFinite(weightKg)) {
      setFeedback({ error: "invalidWeight" });
      return;
    }
    const originalDateInput = editing ? localDateTime(new Date(editing.measuredAt)) : "";
    let measuredAt;
    if (dateInput !== originalDateInput) {
      const date = new Date(dateInput);
      if (!Number.isFinite(date.getTime()) || date.getTime() > Date.now() || localDateTime(date) !== dateInput) {
        setFeedback({ error: "invalidDate" });
        return;
      }
      measuredAt = date.toISOString();
    }
    setFeedback(null);
    try {
      await saveWeight({ id: editing?.id, weightKg, measuredAt });
      setFeedback({ status: editing ? "weightUpdated" : "weightAdded" });
      reset();
    } catch {
      setFeedback({ error: "weightError" });
    }
  }

  async function remove(measurement) {
    if (disabled || !window.confirm(t("accountEdits.confirmDelete"))) return;
    setFeedback(null);
    try {
      await deleteWeight(measurement.id);
      if (editing?.id === measurement.id) reset();
      setFeedback({ status: "weightDeleted" });
    } catch {
      setFeedback({ error: "weightError" });
    }
  }

  return (
    <section className="account-edit-section" aria-labelledby="weight-history-title">
      <h3 id="weight-history-title">{t("accountEdits.weightHistory")}</h3>
      <form onSubmit={submit} noValidate>
        <fieldset className="account-edit-fields" disabled={disabled} onChange={() => setFeedback(null)}>
          <div className="form-group">
            <label className="form-label" htmlFor="measurement-kg">{t("accountEdits.measurement")}</label>
            <input id="measurement-kg" className="form-input" inputMode="decimal" required value={weightInput}
              aria-invalid={feedback?.error === "invalidWeight"}
              onChange={(event) => setWeightInput(event.target.value)} />
          </div>
          <div className="form-group">
            <label className="form-label" htmlFor="measurement-date">{t("accountEdits.measurementDate")}</label>
            <input id="measurement-date" className="form-input" type="datetime-local" value={dateInput}
              required={Boolean(editing)} aria-invalid={feedback?.error === "invalidDate"}
              onChange={(event) => setDateInput(event.target.value)} />
          </div>
          <div className="account-edit-actions">
            <button type="submit" className="auth-submit-btn goal-save-button">
              {t(editing ? "accountEdits.saveWeightEdit" : "accountEdits.addWeight")}
            </button>
            {editing && <button type="button" className="auth-secondary-btn" onClick={() => {
              reset();
              setFeedback(null);
            }}>{t("accountEdits.cancel")}</button>}
          </div>
        </fieldset>
      </form>
      {feedback?.error && <p className="status-alert error" role="alert">{t(`accountEdits.${feedback.error}`)}</p>}
      {feedback?.status && <p className="goal-save-status" role="status">{t(`accountEdits.${feedback.status}`)}</p>}
      {measurements?.length ? <div className="account-history-scroll">
        <table className="account-history-table" aria-labelledby="weight-history-title">
          <thead><tr>
            <th scope="col">{t("accountEdits.measurementDate")}</th>
            <th scope="col">{t("accountEdits.measurement")}</th>
            <th scope="col">{t("accountEdits.actions")}</th>
          </tr></thead>
          <tbody>
            {measurements.slice().reverse().map((measurement) => (
              <tr key={measurement.id}>
                <td><time dateTime={measurement.measuredAt}>{dateFormat.format(new Date(measurement.measuredAt))}</time></td>
                <td>{formatDashboardNumber(measurement.weightKg, 2, locale)}</td>
                <td>
                  <div className="account-edit-actions">
                    <button type="button" className="auth-secondary-btn" disabled={disabled} onClick={() => {
                      setEditing(measurement);
                      setWeightInput(String(measurement.weightKg));
                      setDateInput(localDateTime(new Date(measurement.measuredAt)));
                      setFeedback(null);
                      document.getElementById("measurement-kg")?.focus();
                    }}>{t("accountEdits.edit")}</button>
                    <button type="button" className="auth-secondary-btn" disabled={disabled} onClick={() => remove(measurement)}>
                      {t("accountEdits.delete")}
                    </button>
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div> : measurements && <p className="dashboard-muted">{t("accountEdits.noWeights")}</p>}
    </section>
  );
}
