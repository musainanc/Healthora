import { useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { apiGoalTypes, goalOptions, parseApiMeasurement } from "../../services/dashboardGoals.js";
import DashboardIcon from "../DashboardIcon";
import { activityOptions, sexOptions } from "../../services/profileOptions.js";
import { GoalChoice, SexChoice } from "./ProfileFields";
import { getCalendarToday } from "../calendarDates.js";

const goalKeyByApi = Object.fromEntries(Object.entries(apiGoalTypes).map(([key, value]) => [value, key]));

function initialDraft(profile, currentWeightKg) {
  return {
    birthDate: profile?.birthDate ?? "",
    sexForCalculation: profile?.sexForCalculation ?? "",
    heightCm: profile?.heightCm == null ? "" : String(profile.heightCm),
    weightKg: currentWeightKg == null ? "" : String(currentWeightKg),
    activityLevel: profile?.activityLevel ?? "",
    goalType: goalKeyByApi[profile?.goalType] ?? "",
    targetWeightKg: profile?.targetWeightKg == null ? "" : String(profile.targetWeightKg),
  };
}

// Sign-up steps 2 and 3. Body details come first, then the weight goal. Nothing is saved until
// the final step, so the dashboard opens only with a complete profile, weight and goal.
export default function ProfileOnboarding({ profile, currentWeightKg = null, onSave, disabled }) {
  const { t } = useTranslation();
  const [step, setStep] = useState(2);
  const [draft, setDraft] = useState(() => initialDraft(profile, currentWeightKg));
  const [errors, setErrors] = useState({});
  const [saving, setSaving] = useState(false);
  const [saveFailed, setSaveFailed] = useState(false);
  const pending = useRef(null);
  const heading = useRef(null);
  const saved = initialDraft(profile, currentWeightKg);
  const needsTarget = draft.goalType === "lose" || draft.goalType === "gain";

  useEffect(() => () => pending.current?.abort(), []);

  useEffect(() => {
    if (step === 3) heading.current?.focus();
  }, [step]);

  function edit(event) {
    const { name, value } = event.target;
    setDraft((current) => ({ ...current, [name]: value }));
    setErrors((current) => ({ ...current, [name]: undefined }));
    setSaveFailed(false);
  }

  function bodyErrors() {
    const found = {};
    if (!draft.birthDate) found.birthDate = "onboardingSteps.birthDateError";
    if (!sexOptions.includes(draft.sexForCalculation)) found.sexForCalculation = "onboardingSteps.sexRequired";
    if (!Number.isFinite(parseApiMeasurement(draft.heightCm))) found.heightCm = "onboarding.heightError";
    if (!Number.isFinite(parseApiMeasurement(draft.weightKg))) found.weightKg = "accountEdits.invalidWeight";
    if (!activityOptions.includes(draft.activityLevel)) found.activityLevel = "onboardingSteps.activityRequired";
    return found;
  }

  function focusFirst(form, found) {
    const first = ["birthDate", "sexForCalculation", "heightCm", "weightKg", "activityLevel", "goalType", "targetWeightKg"]
      .find((field) => found[field]);
    const control = first && form.elements.namedItem(first);
    // Radio groups come back as a node list; focus their first option.
    const target = control && !control.tagName && "length" in control ? control[0] : control;
    target?.focus();
  }

  function continueToGoal(event) {
    event.preventDefault();
    const found = bodyErrors();
    setErrors(found);
    if (Object.keys(found).length) {
      focusFirst(event.currentTarget, found);
      return;
    }
    setStep(3);
  }

  async function finish(event) {
    event.preventDefault();
    if (disabled || pending.current) return;
    const form = event.currentTarget;
    const weightKg = parseApiMeasurement(draft.weightKg);
    const found = {};
    if (!goalOptions.some(({ value }) => value === draft.goalType)) found.goalType = "validation.goalType";
    let targetWeightKg = null;
    if (needsTarget) {
      targetWeightKg = parseApiMeasurement(draft.targetWeightKg);
      if (!draft.targetWeightKg.trim()) found.targetWeightKg = "onboardingSteps.targetRequired";
      else if (!Number.isFinite(targetWeightKg)) found.targetWeightKg = "accountEdits.invalidWeight";
      else if (draft.goalType === "lose" && targetWeightKg >= weightKg) found.targetWeightKg = "validation.loseWeight";
      else if (draft.goalType === "gain" && targetWeightKg <= weightKg) found.targetWeightKg = "validation.gainWeight";
    }
    setErrors(found);
    if (Object.keys(found).length) {
      focusFirst(form, found);
      return;
    }

    const inputs = {
      birthDate: draft.birthDate,
      heightCm: parseApiMeasurement(draft.heightCm),
      activityLevel: draft.activityLevel,
      sexForCalculation: draft.sexForCalculation,
      goalType: apiGoalTypes[draft.goalType],
      targetWeightKg,
    };
    const changes = Object.fromEntries(Object.entries(inputs).filter(([key, value]) => value !== (profile?.[key] ?? null)));
    const weightChanged = draft.weightKg !== saved.weightKg || currentWeightKg == null;

    const controller = new AbortController();
    pending.current = controller;
    setSaving(true);
    setSaveFailed(false);
    try {
      await onSave(inputs, controller.signal, changes, { weightKg: weightChanged ? weightKg : null });
    } catch {
      if (!controller.signal.aborted) setSaveFailed(true);
    } finally {
      pending.current = null;
      if (!controller.signal.aborted) setSaving(false);
    }
  }

  const errorText = (field) => errors[field] && (
    <span id={`onboarding-${field}-error`} role="alert" className="error-message">{t(errors[field])}</span>
  );
  const describe = (field) => errors[field] ? `onboarding-${field}-error` : undefined;

  if (step === 2) {
    return (
      <>
        <div className="auth-header">
          <p className="auth-step-counter">{t("steps.counter", { current: 2, total: 3 })}</p>
          <h1 className="auth-title">{t("onboarding.title")}</h1>
          <p className="auth-subtitle">{t("onboarding.description")}</p>
        </div>
        <form className="auth-form" onSubmit={continueToGoal} noValidate>
          <fieldset className="hl-fieldset auth-form" disabled={disabled}>
            <div className="auth-grid-2">
              <div className="form-group">
                <label className="form-label" htmlFor="birthDate">{t("onboarding.birthDate")}</label>
                <input id="birthDate" name="birthDate" className="form-input" type="date" autoComplete="bday"
                  max={getCalendarToday().toISOString().slice(0, 10)} value={draft.birthDate} required
                  aria-invalid={Boolean(errors.birthDate)} aria-describedby={describe("birthDate")} onChange={edit} />
                {errorText("birthDate")}
              </div>
              <div className="form-group">
                <SexChoice name="sexForCalculation" value={draft.sexForCalculation} onChange={edit}
                  invalid={Boolean(errors.sexForCalculation)} describedBy={describe("sexForCalculation")} />
                {errorText("sexForCalculation")}
              </div>
              <div className="form-group">
                <label className="form-label" htmlFor="heightCm">{t("onboarding.height")}</label>
                <div className="hl-unit-input">
                  <input id="heightCm" name="heightCm" className="form-input" inputMode="decimal" value={draft.heightCm}
                    required aria-invalid={Boolean(errors.heightCm)} aria-describedby={describe("heightCm")} onChange={edit} />
                  <span aria-hidden="true">cm</span>
                </div>
                {errorText("heightCm")}
              </div>
              <div className="form-group">
                <label className="form-label" htmlFor="onboarding-weight">{t("onboardingSteps.weight")}</label>
                <div className="hl-unit-input">
                  <input id="onboarding-weight" name="weightKg" className="form-input" inputMode="decimal" value={draft.weightKg}
                    required aria-invalid={Boolean(errors.weightKg)} aria-describedby={describe("weightKg")} onChange={edit} />
                  <span aria-hidden="true">kg</span>
                </div>
                {errorText("weightKg")}
              </div>
            </div>
            <fieldset className="hl-fieldset" aria-describedby={describe("activityLevel")}>
              <legend className="hl-legend">{t("onboarding.activityLevel")}</legend>
              <div className="hl-radio-list">
                {activityOptions.map((option) => (
                  <label key={option} className="hl-radio-row">
                    <input type="radio" name="activityLevel" value={option} checked={draft.activityLevel === option}
                      onChange={edit} />
                    <span>
                      <strong>{t(`onboarding.activity.${option}`)}</strong>
                      <small>{t(`activityHints.${option}`)}</small>
                    </span>
                  </label>
                ))}
              </div>
              {errorText("activityLevel")}
            </fieldset>
            <div className="auth-actions">
              <button type="submit" className="hl-btn hl-btn-primary hl-btn-lg">
                {t("onboardingSteps.continue")} <DashboardIcon name="arrow" />
              </button>
            </div>
          </fieldset>
        </form>
      </>
    );
  }

  return (
    <>
      <div className="auth-header">
        <p className="auth-step-counter">{t("steps.counter", { current: 3, total: 3 })}</p>
        <h1 className="auth-title" tabIndex={-1} ref={heading}>{t("onboardingSteps.goalTitle")}</h1>
        <p className="auth-subtitle">{t("onboardingSteps.goalDescription")}</p>
      </div>
      {saveFailed && <p className="status-alert error" role="alert">{t("onboarding.saveError")}</p>}
      <form className="auth-form" onSubmit={finish} noValidate aria-busy={saving}>
        <fieldset className="hl-fieldset auth-form" disabled={saving || disabled}>
          <fieldset className="hl-fieldset" aria-describedby={describe("goalType")}>
            <legend className="hl-legend">{t("goals.chooseGoal")}</legend>
            <GoalChoice name="goalType" value={draft.goalType} onChange={edit} />
            {errorText("goalType")}
          </fieldset>
          {needsTarget && (
            <div className="auth-grid-2">
              <div className="form-group">
                <label className="form-label" htmlFor="onboarding-target">{t("goals.targetWeight")} (kg)</label>
                <div className="hl-unit-input">
                  <input id="onboarding-target" name="targetWeightKg" className="form-input" inputMode="decimal"
                    value={draft.targetWeightKg} aria-invalid={Boolean(errors.targetWeightKg)}
                    aria-describedby={describe("targetWeightKg") ?? "onboarding-target-hint"} onChange={edit} />
                  <span aria-hidden="true">kg</span>
                </div>
                {errorText("targetWeightKg")}
              </div>
              <p id="onboarding-target-hint" className="form-hint auth-grid-note">{t("onboardingSteps.targetWeightHint")}</p>
            </div>
          )}
          <div className="auth-actions">
            <button type="button" className="hl-btn hl-btn-secondary hl-btn-lg" onClick={() => setStep(2)}>
              <DashboardIcon name="chevron-left" /> {t("onboardingSteps.back")}
            </button>
            <button type="submit" className="hl-btn hl-btn-primary hl-btn-lg">
              {t(saving ? "auth.saving" : "onboardingSteps.finish")} {!saving && <DashboardIcon name="arrow" />}
            </button>
          </div>
        </fieldset>
      </form>
    </>
  );
}
