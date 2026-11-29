import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { getLocale } from "../services/i18n";
import AccountMenu from "./AccountMenu";
import AssistantChat from "./AssistantChat";
import DashboardCalendar from "./DashboardCalendar";
import DashboardIcon from "./DashboardIcon";
import LoadingScreen from "./LoadingScreen";
import NutritionPlans from "./NutritionPlans";
import Overview from "./Overview";
import ProfileEditDialog from "./ProfileEditDialog";
import WeightGoal from "./WeightGoal";
import { getCalendarToday, watchCalendarDay } from "./calendarDates";
import { claimViewEntry } from "../services/viewSession";
import "./dashboard.css";

const dashboardLinks = [
  { id: "dashboard-main", labelKey: "dashboard.overview", icon: "activity" },
  { id: "calendar", labelKey: "calendar.navigation", icon: "calendar" },
  { id: "nutrition-plans", labelKey: "nutritionPlans.title", icon: "meals" },
  { id: "weight-goal", labelKey: "dashboard.myGoal", icon: "target" },
  { id: "assistant", labelKey: "chat.title", icon: "assistant" },
];

function DashboardHeader({ userName, activeView, accountMenu }) {
  const { t } = useTranslation();
  return (
    <header className="dashboard-header">
      <div className="dashboard-header-inner">
        <a href="#dashboard-main" className="dashboard-brand" aria-label={t("dashboard.home")}>
          <span className="dashboard-brand-mark" aria-hidden="true"><DashboardIcon name="leaf" /></span>
          <span className="dashboard-brand-name" aria-hidden="true">Healthora</span>
        </a>
        <nav className="dashboard-nav" aria-label={t("dashboard.navigation")}>
          {dashboardLinks.map(({ id, labelKey, icon }) => (
            <a key={id} href={`#${id}`} aria-current={activeView === id ? "page" : undefined}>
              <DashboardIcon name={icon} className="dashboard-nav-icon" />
              <span>{t(labelKey)}</span>
            </a>
          ))}
        </nav>
        <AccountMenu userName={userName} {...accountMenu} />
      </div>
    </header>
  );
}

export default function Dashboard(props) {
  return <DashboardSession key={props.user?.uid} {...props} />;
}

function DashboardSession({ user, viewSession, onLogout, data, status = "ready", accountEdits, loadError, onOverviewChange }) {
  const { t, i18n } = useTranslation();
  const [hash, setHash] = useState(() => (viewSession ? claimViewEntry(viewSession) : globalThis.window?.location.hash ?? ""));
  const mainRef = useRef(null);
  const activeView = dashboardLinks.find(({ id }) => hash === `#${id}`)?.id ?? "dashboard-main";
  const [openedAssistant, setOpenedAssistant] = useState(activeView === "assistant");
  const [openedPlans, setOpenedPlans] = useState(activeView === "nutrition-plans");
  const [planChangeRequest, setPlanChangeRequest] = useState(null);
  const [editingProfile, setEditingProfile] = useState(false);
  const [profileSaved, setProfileSaved] = useState(false);
  const profile = data?.profile ?? {};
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
    weekday: "long", day: "numeric", month: "long", year: "numeric", timeZone: "UTC",
  }).format(new Date(dateIso + "T00:00:00Z"));
  const canEditProfile = ready && Boolean(accountEdits?.saveProfile) && Boolean(data?.profile);

  useEffect(() => watchCalendarDay((day) => {
    setToday((previous) => previous.getTime() === day.getTime() ? previous : day);
  }), []);

  useEffect(() => {
    if (previousCalendarDate.current === calendarDate) return;
    previousCalendarDate.current = calendarDate;
    onOverviewChange?.();
  }, [calendarDate, onOverviewChange]);

  useEffect(() => {
    let syncedHash;

    function syncHash() {
      // Back or Forward can reach an entry from an earlier session, which opens the overview instead.
      syncedHash = viewSession ? claimViewEntry(viewSession) : window.location.hash;
      setHash(syncedHash);
      if (syncedHash === "#assistant") setOpenedAssistant(true);
      if (syncedHash === "#nutrition-plans") setOpenedPlans(true);
    }

    function syncSameFragmentEntry() {
      // Fragment changes finish with hashchange, after the browser's own focus handling.
      // Traversal between entries with an identical fragment only fires popstate.
      if (window.location.hash === syncedHash) syncHash();
    }

    window.addEventListener("popstate", syncSameFragmentEntry);
    window.addEventListener("hashchange", syncHash);
    syncHash();
    return () => {
      window.removeEventListener("popstate", syncSameFragmentEntry);
      window.removeEventListener("hashchange", syncHash);
    };
  }, [viewSession]);

  useLayoutEffect(() => {
    if (hash !== `#${activeView}`) return;

    // Each view opens at the top of the page. The browser scrolls to the fragment's element
    // when a menu link is followed, so the page is returned to the top and focus moves to the view.
    mainRef.current.focus({ preventScroll: true });
    const page = document.scrollingElement ?? document.documentElement;
    if (page) page.scrollTop = 0;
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
    mainRef.current.scrollIntoView?.();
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

  const openProfileEditor = canEditProfile ? () => {
    setProfileSaved(false);
    setEditingProfile(true);
  } : undefined;

  const dashboardAlert = dataError && (
    <div className="status-alert error">
      <p role="alert">{t(dataError)}</p>
      {accountEdits?.retry && (
        <button type="button" className="hl-btn hl-btn-secondary" disabled={accountEdits.retryDisabled} onClick={accountEdits.retry}>
          {t("onboarding.retry")}
        </button>
      )}
    </div>
  );

  return (
    <div className="dashboard-page">
      <a className="dashboard-skip-link" href="#dashboard-main" onClick={skipToContent}>{t("dashboard.skip")}</a>
      <DashboardHeader userName={userName} activeView={activeView} accountMenu={{
        onEditProfile: openProfileEditor,
        editDisabled: !openProfileEditor,
        onLogout: handleLogout,
        isLoggingOut,
        logoutError,
      }} />
      <main id="dashboard-main" className="dashboard-main" tabIndex={-1} ref={mainRef}>
        {status === "loading" && <LoadingScreen inline message={t("dashboard.loading")} />}
        {!showErrorNearCards && dashboardAlert}
        {profileSaved && (
          <p className="status-alert success dashboard-toast" role="status">
            <span><DashboardIcon name="check" /> {t("profileEdit.saved")}</span>
            <button type="button" className="hl-icon-btn hl-icon-btn-quiet" aria-label={t("profileEdit.close")}
              onClick={() => setProfileSaved(false)}><DashboardIcon name="x" /></button>
          </p>
        )}
        <div data-dashboard-view="dashboard-main" hidden={activeView !== "dashboard-main"}>
          {showErrorNearCards && dashboardAlert}
          {status !== "loading" && status !== "error" && (
            <Overview userName={userName} dateIso={dateIso} dateLabel={dateLabel} data={ready ? data : null} />
          )}
        </div>
        <div data-dashboard-view="calendar" hidden={activeView !== "calendar"}>
          {ready && <DashboardCalendar
            today={today}
            onRefreshToday={() => setToday(getCalendarToday())}
            summaries={data?.calendarSummaries}
            checkInStatus={data?.adherence?.todayStatus}
            isVisible={activeView === "calendar"}
          />}
        </div>
        <div data-dashboard-view="nutrition-plans" hidden={activeView !== "nutrition-plans"}>
          {ready && (openedPlans || activeView === "nutrition-plans") && (
            <NutritionPlans onPlanActivated={onOverviewChange} planChangeRequest={planChangeRequest} today={data?.today} />
          )}
        </div>
        <div data-dashboard-view="weight-goal" hidden={!ready || activeView !== "weight-goal"}>
          {ready && accountEdits && <WeightGoal
            profile={profile}
            goal={data?.goal}
            savedTargetCaloriesKcal={data?.targetCaloriesKcal}
            accountEdits={accountEdits}
            measurements={data?.measurements}
            showWeightTrend={activeView === "weight-goal"}
            today={data?.today}
            adherence={data?.adherence}
            activePlan={data?.activePlan}
            onCheckInSaved={onOverviewChange}
            onEditProfile={openProfileEditor}
          />}
        </div>
        <div data-dashboard-view="assistant" hidden={activeView !== "assistant"}>
          {ready && (openedAssistant || activeView === "assistant") && (
            <AssistantChat visible={activeView === "assistant"} onPlanChangeRequest={openPlanChange} />
          )}
        </div>
        <footer className="dashboard-footer">
          <span><DashboardIcon name="leaf" />{t("dashboard.footer")}</span>
        </footer>
      </main>
      {editingProfile && canEditProfile && (
        <ProfileEditDialog profile={profile} goal={data?.goal} accountEdits={accountEdits} onClose={(saved) => {
          setEditingProfile(false);
          if (saved) setProfileSaved(true);
        }} />
      )}
    </div>
  );
}
