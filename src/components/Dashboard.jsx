import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { Trans, useTranslation } from "react-i18next";
import LanguageSwitcher from "./LanguageSwitcher";
import { getLocale } from "../services/i18n";
import DailySummary from "./DailySummary";
import AdherenceTracker from "./AdherenceTracker";
import HealthMetrics from "./HealthMetrics";
import WeightGoal from "./WeightGoal";
import DashboardCalendar from "./DashboardCalendar";
import NutritionPlans from "./NutritionPlans";
import AssistantChat from "./AssistantChat";
import { getCalendarToday, watchCalendarDay } from "./calendarDates";
import DashboardIcon from "./DashboardIcon";
import { withUpdatedMeasurements } from "../services/dashboardGoals";
import "./auth/auth.css";
import "./dashboard.css";

const dashboardLinks = [
  { id: "dashboard-main", labelKey: "dashboard.overview" },
  { id: "calendar", labelKey: "calendar.navigation" },
  { id: "nutrition-plans", labelKey: "nutritionPlans.title" },
  { id: "weight-goal", labelKey: "dashboard.myGoal" },
  { id: "assistant", labelKey: "chat.title" },
  { id: "upcoming-features", labelKey: "common.comingSoon" },
];

const futureFeatures = [
  { id: "meals", icon: "meals" },
  { id: "progress", icon: "progress" },
  { id: "blood", icon: "blood" },
];

function FutureFeatures() {
  const { t } = useTranslation();
  return (
    <section id="upcoming-features" aria-labelledby="upcoming-features-title">
      <div className="dashboard-section-heading">
        <div>
          <h2 id="upcoming-features-title">{t("dashboard.futureTitle")}</h2>
          <p className="dashboard-muted">{t("dashboard.futureSubtitle")}</p>
        </div>
        <span className="dashboard-muted">{t("dashboard.growing")}</span>
      </div>
      <div className="future-features-grid">
        {futureFeatures.map((feature) => (
          <article key={feature.id} className="dashboard-card future-feature-card">
            <div className="future-feature-top">
              <span className="dashboard-icon-tile">
                <DashboardIcon name={feature.icon} />
              </span>
              <span className="coming-soon-badge">{t("common.comingSoon")}</span>
            </div>
            <h3>{t(`dashboard.features.${feature.id}.title`)}</h3>
            <p className="dashboard-muted">{t(`dashboard.features.${feature.id}.description`)}</p>
            <span className="future-feature-footer">
              {t("common.comingSoon")} <DashboardIcon name="arrow" />
            </span>
          </article>
        ))}
      </div>
    </section>
  );
}

function DashboardHeader({ userName, onLogout, isLoggingOut, activeView }) {
  const { t } = useTranslation();
  return (
    <header className="dashboard-header">
      <div className="dashboard-header-inner">
        <a href="#dashboard-main" className="dashboard-brand" aria-label={t("dashboard.home")}>
          <span className="brand-badge">
            <DashboardIcon name="leaf" />Healthora
          </span>
        </a>
        <nav className="dashboard-nav" aria-label={t("dashboard.navigation")}>
          {dashboardLinks.map(({ id, labelKey }) => (
            <a key={id} href={`#${id}`} aria-current={activeView === id ? "page" : undefined}>
              {t(labelKey)}
            </a>
          ))}
        </nav>
        <div className="dashboard-account">
          <LanguageSwitcher />
          <span className="dashboard-avatar" aria-hidden="true">
            {userName.slice(0, 1).toLocaleUpperCase("tr-TR")}
          </span>
          <span className="dashboard-account-name">{userName}</span>
          <button
            type="button"
            className="dashboard-logout"
            onClick={onLogout}
            disabled={isLoggingOut}
          >
            <DashboardIcon name="logout" />
            <span>{t(isLoggingOut ? "common.loggingOut" : "common.logout")}</span>
          </button>
        </div>
      </div>
    </header>
  );
}

export default function Dashboard(props) {
  return <DashboardSession key={props.user?.uid} {...props} />;
}

function DashboardSession({ user, onLogout, data, status = "ready", accountEdits, loadError, onOverviewChange }) {
  const { t, i18n } = useTranslation();
  const [hash, setHash] = useState(() => globalThis.window?.location.hash ?? "");
  const mainRef = useRef(null);
  const activeView = dashboardLinks.find(({ id }) => hash === `#${id}`)?.id ?? "dashboard-main";
  const [openedAssistant, setOpenedAssistant] = useState(activeView === "assistant");
  const [openedPlans, setOpenedPlans] = useState(activeView === "nutrition-plans");
  const [planChangeRequest, setPlanChangeRequest] = useState(null);
  const [appliedWeightKg, setWeightKg] = useState(null);
  const [appliedHeightCm, setHeightCm] = useState(null);
  const suppliedProfile = data?.profile ?? {};
  const savedHeightCm = appliedHeightCm ?? suppliedProfile.heightCm;
  const weightKg = appliedWeightKg ?? suppliedProfile.weightKg;
  const profile = accountEdits ? suppliedProfile : {
    ...withUpdatedMeasurements(suppliedProfile, weightKg, savedHeightCm),
    weightKg,
    heightCm: savedHeightCm,
  };
  const ready = status === "ready";
  const refreshFailed = ready && Boolean(loadError);
  const showErrorNearCards = refreshFailed && activeView === "dashboard-main";
  const historyFailed = activeView === "weight-goal" && accountEdits?.historyFailed;
  const dataError = (status === "error" && (loadError ?? "dashboard.loadError"))
    || (refreshFailed && "dashboard.refreshError")
    || (historyFailed && "accountEdits.historyUnavailable");
  const [isLoggingOut, setIsLoggingOut] = useState(false);
  const [logoutError, setLogoutError] = useState("");
  const [today, setToday] = useState(getCalendarToday);
  const userName = user?.displayName?.trim() || t("common.member");
  const calendarDate = today.toISOString().slice(0, 10);
  const dateIso = data?.today?.date ?? calendarDate;
  const previousCalendarDate = useRef(calendarDate);
  const dateLabel = new Intl.DateTimeFormat(getLocale(i18n.resolvedLanguage), {
    day: "numeric", month: "long", year: "numeric", timeZone: "UTC",
  }).format(new Date(dateIso + "T00:00:00Z"));

  useEffect(() => watchCalendarDay((day) => {
    setToday((previous) => previous.getTime() === day.getTime() ? previous : day);
  }), []);

  useEffect(() => {
    if (previousCalendarDate.current === calendarDate) return;
    previousCalendarDate.current = calendarDate;
    onOverviewChange?.();
  }, [calendarDate, onOverviewChange]);

  useEffect(() => {
    function syncHash() {
      setHash(window.location.hash);
      if (window.location.hash === "#assistant") setOpenedAssistant(true);
      if (window.location.hash === "#nutrition-plans") setOpenedPlans(true);
    }

    window.addEventListener("hashchange", syncHash);
    syncHash();
    return () => window.removeEventListener("hashchange", syncHash);
  }, []);

  useLayoutEffect(() => {
    if (hash !== `#${activeView}`) return;

    // The fragment target may have been hidden when the browser followed the link.
    mainRef.current.focus({ preventScroll: true });
    document.getElementById(activeView)?.scrollIntoView();
  }, [hash, activeView, ready]);

  // The assistant hands a clear plan change to the plan view, which prepares a preview for approval.
  function openPlanChange(changeRequest) {
    setPlanChangeRequest({ id: globalThis.crypto.randomUUID(), changeRequest });
    setOpenedPlans(true);
    window.location.hash = "#nutrition-plans";
  }

  function skipToContent(event) {
    event.preventDefault();
    mainRef.current.focus();
    mainRef.current.scrollIntoView();
  }

  const handleLogout = async () => {
    setIsLoggingOut(true);
    setLogoutError("");
    try {
      await onLogout();
    } catch {
      setLogoutError("auth.logoutFailed");
      setIsLoggingOut(false);
    }
  };

  const dashboardAlert = dataError && (
    <div className="status-alert error">
      <p role="alert">{t(dataError)}</p>
      {accountEdits?.retry && (
        <button type="button" className="auth-secondary-btn" disabled={accountEdits.retryDisabled} onClick={accountEdits.retry}>
          {t("onboarding.retry")}
        </button>
      )}
    </div>
  );

  return (
    <div className="dashboard-page">
      <a className="dashboard-skip-link" href="#dashboard-main" onClick={skipToContent}>{t("dashboard.skip")}</a>
      <DashboardHeader userName={userName} onLogout={handleLogout} isLoggingOut={isLoggingOut} activeView={activeView} />
      <main id="dashboard-main" className="dashboard-main" tabIndex={-1} ref={mainRef}>
        {logoutError && <div className="status-alert error" role="alert">{t(logoutError)}</div>}
        {status === "loading" && <p className="dashboard-card dashboard-data-status" role="status">{t("dashboard.loading")}</p>}
        {!showErrorNearCards && dashboardAlert}
        <div data-dashboard-view="dashboard-main" hidden={activeView !== "dashboard-main"}>
          <section className="dashboard-card dashboard-welcome" aria-labelledby="dashboard-welcome-title">
            <div className="dashboard-welcome-content">
              <div className="dashboard-eyebrow">{t("dashboard.eyebrow")}</div>
              <h1 id="dashboard-welcome-title">
                <Trans i18nKey="dashboard.greeting" values={{ name: userName }} components={{ user: <span /> }} />{" "}
                <span className="welcome-wave" aria-hidden="true">☀</span>
              </h1>
              <p>
                {t("dashboard.welcome")}<br />
                {t("dashboard.subtitle")}
              </p>
              <time dateTime={dateIso} className="dashboard-date">
                <DashboardIcon name="calendar" />{dateLabel}
              </time>
            </div>
            <div className="dashboard-welcome-art" aria-hidden="true">
              <div className="welcome-orbit welcome-orbit--outer" />
              <div className="welcome-orbit welcome-orbit--inner" />
              <div className="welcome-leaf"><DashboardIcon name="leaf" /></div>
              <span className="welcome-art-dot welcome-art-dot--one" />
              <span className="welcome-art-dot welcome-art-dot--two" />
              <span className="welcome-art-caption">{t("dashboard.artCaption")}</span>
            </div>
          </section>
          {showErrorNearCards && dashboardAlert}
          {ready && (
            <>
              {(!data?.profile || data.profileComplete === false) && (
                <p className="dashboard-card dashboard-data-status">{t("dashboard.profileIncomplete")}</p>
              )}
              <DailySummary weightKg={profile.weightKg} activePlan={data?.activePlan}
                goal={data?.goal} today={data?.today} adherence={data?.adherence} />
              {activeView === "dashboard-main" && data?.adherence?.history && (
                <AdherenceTracker today={data.today} history={data.adherence.history} activePlan={data.activePlan} />
              )}
              <HealthMetrics profile={profile} targetCaloriesKcal={data?.targetCaloriesKcal} />
            </>
          )}
        </div>
        <div data-dashboard-view="calendar" hidden={activeView !== "calendar"}>
          {ready && <DashboardCalendar
            today={today}
            onRefreshToday={() => setToday(getCalendarToday())}
            onCheckInSaved={onOverviewChange}
            summaries={data?.calendarSummaries}
            isVisible={activeView === "calendar"}
          />}
        </div>
        <div data-dashboard-view="nutrition-plans" hidden={activeView !== "nutrition-plans"}>
          {ready && (openedPlans || activeView === "nutrition-plans") && (
            <NutritionPlans onPlanActivated={onOverviewChange} planChangeRequest={planChangeRequest} />
          )}
        </div>
        <div data-dashboard-view="weight-goal" hidden={!ready || activeView !== "weight-goal"}>
          {(ready || !accountEdits) && <WeightGoal
            profile={ready ? suppliedProfile : {}}
            goal={ready ? data?.goal : null}
            savedTargetCaloriesKcal={ready ? data?.targetCaloriesKcal : null}
            onApplyWeight={setWeightKg}
            savedHeightCm={ready ? savedHeightCm : null}
            onApplyHeight={setHeightCm}
            accountEdits={accountEdits}
            measurements={data?.measurements}
            showWeightTrend={activeView === "weight-goal"}
          />}
        </div>
        <div data-dashboard-view="upcoming-features" hidden={activeView !== "upcoming-features"}>
          <FutureFeatures />
        </div>
        <div data-dashboard-view="assistant" hidden={activeView !== "assistant"}>
          {ready && (openedAssistant || activeView === "assistant") && (
            <AssistantChat visible={activeView === "assistant"} onPlanChangeRequest={openPlanChange} />
          )}
        </div>
        <footer className="dashboard-footer">
          <span><DashboardIcon name="leaf" />{t("dashboard.footer")}</span>
          <p>{t("dashboard.disclaimer")}</p>
        </footer>
      </main>
    </div>
  );
}
