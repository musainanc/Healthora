import { useTranslation } from "react-i18next";
import { goalOptions } from "../../services/dashboardGoals.js";
import { sexOptions } from "../../services/profileOptions.js";
import DashboardIcon from "../DashboardIcon";

export function SexChoice({ name, value, onChange, invalid, describedBy }) {
  const { t } = useTranslation();
  return (
    <fieldset className="hl-fieldset form-group" aria-invalid={invalid || undefined} aria-describedby={describedBy}>
      <legend className="form-label hl-legend-inline">{t("onboardingSteps.sex")}</legend>
      <div className="hl-segmented">
        {sexOptions.map((option) => (
          <label key={option}>
            <input type="radio" name={name} value={option} checked={value === option} onChange={onChange} />
            {t(`onboarding.sex.${option}`)}
          </label>
        ))}
      </div>
    </fieldset>
  );
}

export function GoalChoice({ name, value, onChange, disabled }) {
  const { t } = useTranslation();
  return (
    <div className="hl-choice-grid">
      {goalOptions.map((option) => (
        <label key={option.value} className="hl-choice">
          <input type="radio" name={name} value={option.value} checked={value === option.value}
            disabled={disabled} onChange={onChange} />
          <span className="hl-choice-check" aria-hidden="true"><DashboardIcon name="check" /></span>
          <span className="hl-choice-icon" aria-hidden="true"><DashboardIcon name={option.icon} /></span>
          <strong>{t(option.labelKey)}</strong>
          <small>{t(option.descriptionKey)}</small>
        </label>
      ))}
    </div>
  );
}
