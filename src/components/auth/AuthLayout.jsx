import { useTranslation } from "react-i18next";
import DashboardIcon from "../DashboardIcon";
import "./auth.css";

const stepKeys = [
  ["steps.account", "steps.accountDetail"],
  ["steps.body", "steps.bodyDetail"],
  ["steps.goal", "steps.goalDetail"],
];

function BrandMark() {
  return (
    <span className="auth-brand">
      <span className="auth-brand-mark"><DashboardIcon name="leaf" /></span>
      <span className="auth-brand-name">Healthora</span>
    </span>
  );
}

function SignUpSteps({ current }) {
  const { t } = useTranslation();
  return (
    <ol className="auth-steps" aria-label={t("steps.label")}>
      {stepKeys.map(([title, detail], index) => {
        const number = index + 1;
        const state = number < current ? "done" : number === current ? "current" : "upcoming";
        return (
          <li key={title} className="auth-step" data-state={state} aria-current={state === "current" ? "step" : undefined}>
            <span className="auth-step-marker" aria-hidden="true">
              <span className="auth-step-dot">{state === "done" ? <DashboardIcon name="check" /> : number}</span>
              {number < stepKeys.length && <span className="auth-step-line" />}
            </span>
            <span className="auth-step-text">
              <strong>{t(title)}{state === "done" && <span className="hl-sr-only"> ({t("steps.completed")})</span>}</strong>
              <small>{t(detail)}</small>
            </span>
          </li>
        );
      })}
    </ol>
  );
}

function BrandFeatures() {
  const { t } = useTranslation();
  return (
    <div className="auth-brand-story">
      <p className="auth-brand-headline">{t("brand.tagline")}</p>
      <ul className="auth-brand-features">
        <li><span aria-hidden="true"><DashboardIcon name="calendar" /></span>{t("brand.featurePlan")}</li>
        <li><span aria-hidden="true"><DashboardIcon name="sparkles" /></span>{t("brand.featureAssistant")}</li>
        <li><span aria-hidden="true"><DashboardIcon name="file" /></span>{t("brand.featurePdf")}</li>
      </ul>
    </div>
  );
}

// The split sign-in layout: a brand panel with features or sign-up progress beside the form.
export default function AuthLayout({ step, children, wide = false }) {
  const { t } = useTranslation();
  return (
    <div className="auth-page">
      <aside className="auth-brand-panel">
        <svg className="auth-brand-rings" viewBox="0 0 400 400" aria-hidden="true">
          <circle cx="200" cy="200" r="190" />
          <circle cx="200" cy="200" r="140" />
          <circle cx="200" cy="200" r="90" className="auth-brand-core" />
        </svg>
        <BrandMark />
        {step ? (
          <div className="auth-brand-story">
            <SignUpSteps current={step} />
            <p className="auth-brand-note">{t("steps.intro")}</p>
          </div>
        ) : <BrandFeatures />}
        <p className="auth-brand-disclaimer">{t("brand.disclaimer")}</p>
      </aside>
      <main className={`auth-main${wide ? " auth-main-wide" : ""}`}>
        <div className="auth-content">{children}</div>
      </main>
    </div>
  );
}
