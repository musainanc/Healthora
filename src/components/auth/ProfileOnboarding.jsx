import { useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { parseApiMeasurement } from "../../services/dashboardGoals.js";
import { getCalendarToday } from "../calendarDates.js";

const activityOptions = ["sedentary", "lightly_active", "moderately_active", "very_active", "extremely_active"];
const sexOptions = ["female", "male"];

function ProfileSelect({ id, label, value, options, labelGroup, required, onChange }) {
  const { t } = useTranslation();
  return (
    <div className="form-group">
      <label className="form-label" htmlFor={id}>{label}</label>
      <select id={id} name={id} className="form-input" value={value} required={required} onChange={onChange}>
        <option value="" disabled={required}>{t(required ? "onboarding.select" : "onboarding.preferNotToSay")}</option>
        {value && !options.includes(value) && <option value={value}>{value}</option>}
        {options.map((option) => <option key={option} value={option}>{t(`${labelGroup}.${option}`)}</option>)}
      </select>
    </div>
  );
}

export default function ProfileOnboarding({ profile, onSave, disabled, editing = false }) {
  const { t } = useTranslation();
  const [saving, setSaving] = useState(false);
  const [heightInvalid, setHeightInvalid] = useState(false);
  const [saveFailed, setSaveFailed] = useState(false);
  const [saved, setSaved] = useState(false);
  const [draft, setDraft] = useState({});
  const pending = useRef(null);
  const preferences = profile?.dietaryPreferences;
  const exclusions = Array.isArray(preferences) ? preferences : preferences?.exclusions;
  const exclusionList = Array.isArray(exclusions) ? exclusions : [];
  const exclusionText = exclusionList.filter((item) => typeof item === "string").join("\n");

  useEffect(() => () => pending.current?.abort(), []);

  function editField(event) {
    const { name, value } = event.target;
    setDraft((current) => ({ ...current, [name]: value }));
    setSaved(false);
    setSaveFailed(false);
    if (name === "heightCm") setHeightInvalid(false);
  }

  async function submit(event) {
    event.preventDefault();
    if (disabled || pending.current) return;

    setSaveFailed(false);
    setSaved(false);
    const fields = new FormData(event.currentTarget);
    const heightCm = parseApiMeasurement(fields.get("heightCm"));
    const invalidHeight = !Number.isFinite(heightCm);
    setHeightInvalid(invalidHeight);
    if (invalidHeight) {
      event.currentTarget.elements.heightCm.focus();
      return;
    }

    const controller = new AbortController();
    pending.current = controller;
    setSaving(true);
    try {
      const inputs = {
        birthDate: fields.get("birthDate"),
        heightCm,
        activityLevel: fields.get("activityLevel"),
        sexForCalculation: fields.get("sexForCalculation") || null,
      };
      const changes = Object.fromEntries(Object.entries(inputs).filter(([key, value]) => (
        Object.hasOwn(draft, key) && value !== (profile?.[key] ?? null)
      )));
      if (editing) {
        if (Object.hasOwn(draft, "exclusions") && draft.exclusions !== exclusionText) {
          changes.exclusions = draft.exclusions.split("\n").map((item) => item.trim()).filter(Boolean);
        }
        await onSave(changes, controller.signal);
        if (!controller.signal.aborted) {
          setDraft({});
          setSaved(true);
        }
      } else {
        await onSave(inputs, controller.signal, changes);
      }
    } catch {
      if (!controller.signal.aborted) setSaveFailed(true);
    } finally {
      pending.current = null;
      if (!controller.signal.aborted) setSaving(false);
    }
  }

  return (
    <>
      {!editing && <div className="auth-header">
        <h1 className="auth-title">{t("onboarding.title")}</h1>
        <p className="auth-subtitle">{t("onboarding.description")}</p>
      </div>}
      {saveFailed && <p className="status-alert error" role="alert">{t("onboarding.saveError")}</p>}
      {saved && <p className="goal-save-status" role="status">{t("accountEdits.profileSaved")}</p>}
      <form className="auth-form" onSubmit={submit} aria-busy={saving}>
        <fieldset className="auth-form onboarding-fields" disabled={saving || disabled}>
          <div className="form-group">
            <label className="form-label" htmlFor="birthDate">{t("onboarding.birthDate")}</label>
            <input id="birthDate" name="birthDate" className="form-input" type="date" autoComplete="bday"
              max={getCalendarToday().toISOString().slice(0, 10)} value={draft.birthDate ?? profile?.birthDate ?? ""}
              onChange={editField} required />
          </div>
          <div className="form-group">
            <label className="form-label" htmlFor="heightCm">{t("onboarding.height")}</label>
            <input id="heightCm" name="heightCm" className={`form-input${heightInvalid ? " has-error" : ""}`}
              inputMode="decimal" value={draft.heightCm ?? profile?.heightCm ?? ""} required
              aria-invalid={heightInvalid} aria-describedby={heightInvalid ? "onboarding-height-error" : undefined}
              onChange={editField} />
            {heightInvalid && <span id="onboarding-height-error" role="alert" className="error-message">
              {t("onboarding.heightError")}
            </span>}
          </div>
          <ProfileSelect id="activityLevel" label={t("onboarding.activityLevel")}
            value={draft.activityLevel ?? profile?.activityLevel ?? ""} onChange={editField}
            options={activityOptions} labelGroup="onboarding.activity" required />
          <ProfileSelect id="sexForCalculation" label={t("onboarding.sexForCalculation")}
            value={draft.sexForCalculation ?? profile?.sexForCalculation ?? ""} onChange={editField}
            options={sexOptions} labelGroup="onboarding.sex" />
          {editing && <div className="form-group">
            <label className="form-label" htmlFor="profile-exclusions">{t("accountEdits.exclusions")}</label>
            <textarea id="profile-exclusions" name="exclusions" className="form-input" rows={3}
              value={draft.exclusions ?? exclusionText} onChange={editField} aria-describedby="profile-exclusions-hint" />
            <span id="profile-exclusions-hint" className="dashboard-muted">{t("accountEdits.exclusionsHint")}</span>
          </div>}
          <button type="submit" className="auth-submit-btn">
            {t(saving ? "auth.saving" : "onboarding.save")}
          </button>
        </fieldset>
      </form>
    </>
  );
}
