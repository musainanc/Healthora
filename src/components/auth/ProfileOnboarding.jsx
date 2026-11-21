import { useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { parsePositiveDecimal } from "../../services/dashboardGoals.js";
import { getCalendarToday } from "../calendarDates.js";

const activityOptions = ["sedentary", "lightly_active", "moderately_active", "very_active", "extremely_active"];
const sexOptions = ["female", "male"];

function ProfileSelect({ id, label, value, options, labelGroup, required }) {
  const { t } = useTranslation();
  return (
    <div className="form-group">
      <label className="form-label" htmlFor={id}>{label}</label>
      <select id={id} name={id} className="form-input" defaultValue={value ?? ""} required={required}>
        <option value="" disabled={required}>{t(required ? "onboarding.select" : "onboarding.preferNotToSay")}</option>
        {value && !options.includes(value) && <option value={value}>{value}</option>}
        {options.map((option) => <option key={option} value={option}>{t(`${labelGroup}.${option}`)}</option>)}
      </select>
    </div>
  );
}

export default function ProfileOnboarding({ profile, onSave, disabled }) {
  const { t } = useTranslation();
  const [saving, setSaving] = useState(false);
  const [heightInvalid, setHeightInvalid] = useState(false);
  const [saveFailed, setSaveFailed] = useState(false);
  const pending = useRef(null);

  useEffect(() => () => pending.current?.abort(), []);

  async function submit(event) {
    event.preventDefault();
    if (disabled || pending.current) return;

    setSaveFailed(false);
    const fields = new FormData(event.currentTarget);
    const heightCm = parsePositiveDecimal(fields.get("heightCm"));
    const invalidHeight = !/^\d{1,3}(?:\.\d{1,2})?$/.test(String(heightCm));
    setHeightInvalid(invalidHeight);
    if (invalidHeight) {
      event.currentTarget.elements.heightCm.focus();
      return;
    }

    const controller = new AbortController();
    pending.current = controller;
    setSaving(true);
    try {
      await onSave({
        birthDate: fields.get("birthDate"),
        heightCm,
        activityLevel: fields.get("activityLevel"),
        sexForCalculation: fields.get("sexForCalculation") || null,
      }, controller.signal);
    } catch {
      if (!controller.signal.aborted) setSaveFailed(true);
    } finally {
      pending.current = null;
      if (!controller.signal.aborted) setSaving(false);
    }
  }

  return (
    <>
      <div className="auth-header">
        <h1 className="auth-title">{t("onboarding.title")}</h1>
        <p className="auth-subtitle">{t("onboarding.description")}</p>
      </div>
      {saveFailed && <p className="status-alert error" role="alert">{t("onboarding.saveError")}</p>}
      <form className="auth-form" onSubmit={submit} aria-busy={saving}>
        <fieldset className="auth-form onboarding-fields" disabled={saving || disabled}>
          <div className="form-group">
            <label className="form-label" htmlFor="birthDate">{t("onboarding.birthDate")}</label>
            <input id="birthDate" name="birthDate" className="form-input" type="date" autoComplete="bday"
              max={getCalendarToday().toISOString().slice(0, 10)} defaultValue={profile?.birthDate ?? ""} required />
          </div>
          <div className="form-group">
            <label className="form-label" htmlFor="heightCm">{t("onboarding.height")}</label>
            <input id="heightCm" name="heightCm" className={`form-input${heightInvalid ? " has-error" : ""}`}
              inputMode="decimal" defaultValue={profile?.heightCm ?? ""} required
              aria-invalid={heightInvalid} aria-describedby={heightInvalid ? "onboarding-height-error" : undefined}
              onChange={() => setHeightInvalid(false)} />
            {heightInvalid && <span id="onboarding-height-error" role="alert" className="error-message">
              {t("onboarding.heightError")}
            </span>}
          </div>
          <ProfileSelect id="activityLevel" label={t("onboarding.activityLevel")} value={profile?.activityLevel}
            options={activityOptions} labelGroup="onboarding.activity" required />
          <ProfileSelect id="sexForCalculation" label={t("onboarding.sexForCalculation")} value={profile?.sexForCalculation}
            options={sexOptions} labelGroup="onboarding.sex" />
          <button type="submit" className="auth-submit-btn">
            {t(saving ? "auth.saving" : "onboarding.save")}
          </button>
        </fieldset>
      </form>
    </>
  );
}
