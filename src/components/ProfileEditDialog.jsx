import { useEffect, useId, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { apiGoalTypes, parseApiMeasurement } from "../services/dashboardGoals";
import DashboardIcon from "./DashboardIcon";
import { activityOptions, sexOptions } from "../services/profileOptions";
import { GoalChoice, SexChoice } from "./auth/ProfileFields";
import { getCalendarToday } from "./calendarDates";

const goalKeyByApi = Object.fromEntries(Object.entries(apiGoalTypes).map(([key, value]) => [value, key]));

function draftFrom(profile, goal) {
  return {
    birthDate: profile.birthDate ?? "",
    sexForCalculation: profile.sexForCalculation ?? "",
    heightCm: profile.heightCm == null ? "" : String(profile.heightCm),
    weightKg: profile.weightKg == null ? "" : String(profile.weightKg),
    activityLevel: profile.activityLevel ?? "",
    goalType: goalKeyByApi[goal?.goalType] ?? "",
    targetWeightKg: goal?.targetWeightKg == null ? "" : String(goal.targetWeightKg),
  };
}

// Edits the details asked during sign-up. A changed weight is saved as a new measurement first,
// so a changed goal records it as its starting weight; profile and goal fields follow in one write.
export default function ProfileEditDialog({ profile, goal, accountEdits, onClose }) {
  const { t } = useTranslation();
  const titleId = useId();
  const descriptionId = useId();
  const dialog = useRef(null);
  const [draft, setDraft] = useState(() => draftFrom(profile, goal));
  const [errors, setErrors] = useState({});
  const [saving, setSaving] = useState(false);
  const [failed, setFailed] = useState(false);
  const saved = draftFrom(profile, goal);
  const needsTarget = draft.goalType === "lose" || draft.goalType === "gain";
  const busy = saving || accountEdits.disabled;

  useEffect(() => {
    const previous = document.activeElement;
    dialog.current?.querySelector("form input, form select")?.focus();
    const { overflow } = document.body.style;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = overflow;
      if (previous instanceof HTMLElement) previous.focus();
    };
  }, []);

  function onKeyDown(event) {
    if (event.key === "Escape" && !saving) {
      event.stopPropagation();
      onClose();
      return;
    }
    if (event.key !== "Tab") return;
    const focusable = [...dialog.current.querySelectorAll("input, select, button, [href]")]
      .filter((element) => !element.disabled && element.offsetParent !== null);
    if (!focusable.length) return;
    const first = focusable[0];
    const last = focusable.at(-1);
    if (event.shiftKey && document.activeElement === first) {
      event.preventDefault();
      last.focus();
    } else if (!event.shiftKey && document.activeElement === last) {
      event.preventDefault();
      first.focus();
    }
  }

  function edit(event) {
    const { name, value } = event.target;
    setDraft((current) => ({ ...current, [name]: value }));
    setErrors((current) => ({ ...current, [name]: undefined }));
    setFailed(false);
  }

  async function submit(event) {
    event.preventDefault();
    if (busy) return;
    const heightCm = parseApiMeasurement(draft.heightCm);
    const weightKg = draft.weightKg.trim() ? parseApiMeasurement(draft.weightKg) : null;
    const targetWeightKg = needsTarget && draft.targetWeightKg.trim() ? parseApiMeasurement(draft.targetWeightKg) : null;
    const found = {};
    if (!draft.birthDate) found.birthDate = "onboardingSteps.birthDateError";
    if (!Number.isFinite(heightCm)) found.heightCm = "onboarding.heightError";
    if (Number.isNaN(weightKg) || (weightKg === null && saved.weightKg)) found.weightKg = "accountEdits.invalidWeight";
    if (!activityOptions.includes(draft.activityLevel)) found.activityLevel = "onboardingSteps.activityRequired";
    if (needsTarget) {
      if (!draft.targetWeightKg.trim()) found.targetWeightKg = "onboardingSteps.targetRequired";
      else if (!Number.isFinite(targetWeightKg)) found.targetWeightKg = "accountEdits.invalidWeight";
      else if (Number.isFinite(weightKg) && draft.goalType === "lose" && targetWeightKg >= weightKg) {
        found.targetWeightKg = "validation.loseWeight";
      } else if (Number.isFinite(weightKg) && draft.goalType === "gain" && targetWeightKg <= weightKg) {
        found.targetWeightKg = "validation.gainWeight";
      }
    }
    setErrors(found);
    const firstError = Object.keys(found)[0];
    if (firstError) {
      event.currentTarget.querySelector(`[name="${firstError}"]`)?.focus();
      return;
    }

    const values = {
      birthDate: draft.birthDate,
      heightCm,
      activityLevel: draft.activityLevel,
      sexForCalculation: sexOptions.includes(draft.sexForCalculation) ? draft.sexForCalculation : null,
      goalType: draft.goalType ? apiGoalTypes[draft.goalType] : null,
      targetWeightKg,
    };
    const savedValues = {
      birthDate: profile.birthDate ?? "",
      heightCm: profile.heightCm ?? null,
      activityLevel: profile.activityLevel ?? "",
      sexForCalculation: profile.sexForCalculation ?? null,
      goalType: goal?.goalType ?? null,
      targetWeightKg: goal?.targetWeightKg ?? null,
    };
    const changes = Object.fromEntries(Object.entries(values).filter(([key, value]) => value !== savedValues[key]));
    const weightChanged = weightKg !== null && weightKg !== profile.weightKg;
    if (!Object.keys(changes).length && !weightChanged) {
      onClose();
      return;
    }

    setSaving(true);
    setFailed(false);
    try {
      if (weightChanged) await accountEdits.saveWeight({ weightKg });
      if (Object.keys(changes).length) await accountEdits.saveProfile(changes);
      onClose(true);
    } catch {
      setFailed(true);
      setSaving(false);
    }
  }

  const errorText = (field) => errors[field] && (
    <span id={`profile-edit-${field}-error`} className="error-message" role="alert">{t(errors[field])}</span>
  );
  const describe = (field) => errors[field] ? `profile-edit-${field}-error` : undefined;

  return (
    // The backdrop is presentational: clicking outside is a mouse shortcut for the close
    // button and the Escape key, which keyboard and screen reader users already have.
    <div className="hl-dialog-backdrop" role="presentation" onMouseDown={(event) => {
      if (event.target === event.currentTarget && !saving) onClose();
    }}>
      <div ref={dialog} className="hl-dialog" role="dialog" aria-modal="true" aria-labelledby={titleId}
        aria-describedby={descriptionId} onKeyDown={onKeyDown}>
        <header className="hl-dialog-header">
          <div>
            <h2 id={titleId}>{t("profileEdit.title")}</h2>
            <p id={descriptionId}>{t("profileEdit.description")}</p>
          </div>
          <button type="button" className="hl-icon-btn hl-dialog-close" aria-label={t("profileEdit.close")}
            onClick={() => onClose()} disabled={saving}>
            <DashboardIcon name="x" />
          </button>
        </header>
        <form className="hl-dialog-body" onSubmit={submit} noValidate aria-busy={saving}>
          <fieldset className="hl-fieldset profile-edit-section" disabled={busy}>
            <legend className="profile-edit-legend">{t("profileEdit.body")}</legend>
            <div className="profile-edit-grid">
              <div className="form-group">
                <label className="form-label" htmlFor="profile-birth-date">{t("onboarding.birthDate")}</label>
                <input id="profile-birth-date" name="birthDate" type="date" className="form-input" value={draft.birthDate}
                  max={getCalendarToday().toISOString().slice(0, 10)} aria-invalid={Boolean(errors.birthDate)}
                  aria-describedby={describe("birthDate")} onChange={edit} />
                {errorText("birthDate")}
              </div>
              <SexChoice name="sexForCalculation" value={draft.sexForCalculation} onChange={edit} />
              <div className="form-group">
                <label className="form-label" htmlFor="heightCm">{t("onboarding.height")}</label>
                <div className="hl-unit-input">
                  <input id="heightCm" name="heightCm" className="form-input" inputMode="decimal" value={draft.heightCm}
                    aria-invalid={Boolean(errors.heightCm)} aria-describedby={describe("heightCm")} onChange={edit} />
                  <span aria-hidden="true">cm</span>
                </div>
                {errorText("heightCm")}
              </div>
              <div className="form-group">
                <label className="form-label" htmlFor="profile-weight">{t("profileEdit.currentWeight")}</label>
                <div className="hl-unit-input">
                  <input id="profile-weight" name="weightKg" className="form-input" inputMode="decimal" value={draft.weightKg}
                    aria-invalid={Boolean(errors.weightKg)} aria-describedby={describe("weightKg") ?? "profile-weight-note"}
                    onChange={edit} />
                  <span aria-hidden="true">kg</span>
                </div>
                {errorText("weightKg")}
              </div>
            </div>
            <p id="profile-weight-note" className="form-hint">{t("profileEdit.weightNote")}</p>
            <div className="form-group">
              <label className="form-label" htmlFor="activityLevel">{t("onboarding.activityLevel")}</label>
              <select id="activityLevel" name="activityLevel" className="form-input" value={draft.activityLevel}
                aria-invalid={Boolean(errors.activityLevel)} aria-describedby={describe("activityLevel")} onChange={edit}>
                {!draft.activityLevel && <option value="">{t("onboarding.select")}</option>}
                {activityOptions.map((option) => (
                  <option key={option} value={option}>
                    {t(`onboarding.activity.${option}`)} — {t(`activityHints.${option}`)}
                  </option>
                ))}
              </select>
              {errorText("activityLevel")}
            </div>
          </fieldset>
          <fieldset className="hl-fieldset profile-edit-section" disabled={busy}>
            <legend className="profile-edit-legend">{t("profileEdit.goal")}</legend>
            <GoalChoice name="goalType" value={draft.goalType} onChange={edit} />
            {needsTarget && (
              <div className="form-group profile-edit-half">
                <label className="form-label" htmlFor="target-weight-kg">{t("goals.targetWeight")} (kg)</label>
                <div className="hl-unit-input">
                  <input id="target-weight-kg" name="targetWeightKg" className="form-input" inputMode="decimal"
                    value={draft.targetWeightKg} aria-invalid={Boolean(errors.targetWeightKg)}
                    aria-describedby={describe("targetWeightKg")} onChange={edit} />
                  <span aria-hidden="true">kg</span>
                </div>
                {errorText("targetWeightKg")}
              </div>
            )}
          </fieldset>
          {failed && <p className="status-alert error" role="alert">{t("profileEdit.error")}</p>}
          <footer className="hl-dialog-footer">
            <button type="button" className="hl-btn hl-btn-secondary" onClick={() => onClose()} disabled={saving}>
              {t("profileEdit.cancel")}
            </button>
            <button type="submit" className="hl-btn hl-btn-primary" disabled={busy}>
              {t(saving ? "auth.saving" : "profileEdit.save")}
            </button>
          </footer>
        </form>
      </div>
    </div>
  );
}
