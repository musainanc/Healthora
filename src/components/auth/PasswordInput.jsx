import { useState } from "react";
import { useTranslation } from "react-i18next";

export default function PasswordInput({
  id,
  autoComplete,
  value,
  onChange,
  disabled,
  descriptionId,
  error,
  isConfirmation = false,
}) {
  const { t } = useTranslation();
  const [isVisible, setIsVisible] = useState(false);
  const buttonLabel = t(isConfirmation
    ? isVisible ? "auth.hideConfirmationPassword" : "auth.showConfirmationPassword"
    : isVisible ? "auth.hidePassword" : "auth.showPassword");

  return (
    <div className="password-input">
      <input
        id={id}
        type={isVisible ? "text" : "password"}
        autoComplete={autoComplete}
        className={`form-input ${error ? "has-error" : ""}`}
        aria-invalid={Boolean(error)}
        aria-describedby={error ? `${id}-error` : descriptionId}
        value={value}
        onChange={onChange}
        disabled={disabled}
      />
      <button
        type="button"
        className="password-toggle"
        aria-label={buttonLabel}
        aria-controls={id}
        onClick={() => setIsVisible((visible) => !visible)}
        disabled={disabled}
      >
        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor"
          strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12Z" />
          <circle cx="12" cy="12" r="3" />
          {isVisible && <path d="m3 3 18 18" />}
        </svg>
      </button>
    </div>
  );
}
