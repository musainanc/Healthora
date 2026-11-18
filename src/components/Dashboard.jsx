import { useState } from "react";
import { Trans, useTranslation } from "react-i18next";
import LanguageSwitcher from "./LanguageSwitcher";
import { getLocale } from "../services/i18n";
import DailySummary from "./DailySummary";
import HealthMetrics from "./HealthMetrics";
import WeightGoal from "./WeightGoal";
import DashboardIcon from "./DashboardIcon";
import { mockDashboardData } from "../services/dashboardData";
import { getTargetCaloriesKcal } from "../services/dashboardGoals";
import "./auth/auth.css";
import "./dashboard.css";

const futureFeatures = [
  { id: "meals", icon: "meals" },
  { id: "progress", icon: "progress" },
  { id: "blood", icon: "blood" },
  { id: "assistant", icon: "assistant" },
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

function DashboardHeader({ userName, onLogout, isLoggingOut }) {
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
          <a href="#dashboard-main" aria-current="page">{t("dashboard.overview")}</a>
          <a href="#weight-goal">{t("dashboard.myGoal")}</a>
          <a href="#upcoming-features">{t("common.comingSoon")}</a>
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

export default function Dashboard({ user, onLogout, data = mockDashboardData }) {
  const { t, i18n } = useTranslation();
  const [goal, setGoal] = useState(data.goal);
  const [isLoggingOut, setIsLoggingOut] = useState(false);
  const [logoutError, setLogoutError] = useState("");
  const [today] = useState(() => new Date());
  const userName = user?.displayName?.trim() || user?.email?.split("@")[0] || t("common.member");
  const targetCaloriesKcal = getTargetCaloriesKcal(data.profile.maintenanceCaloriesKcal, goal.type, goal.strategy);
  const dateLabel = new Intl.DateTimeFormat(getLocale(i18n.resolvedLanguage), {
    day: "numeric", month: "long", year: "numeric", timeZone: "Europe/Istanbul",
  }).format(today);
  const dateIso = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Europe/Istanbul", year: "numeric", month: "2-digit", day: "2-digit",
  }).format(today);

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

  return (
    <div className="dashboard-page">
      <a className="dashboard-skip-link" href="#dashboard-main">{t("dashboard.skip")}</a>
      <DashboardHeader userName={userName} onLogout={handleLogout} isLoggingOut={isLoggingOut} />
      <main id="dashboard-main" className="dashboard-main" tabIndex={-1}>
        {logoutError && <div className="status-alert error" role="alert">{t(logoutError)}</div>}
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
        {data.isMock && (
          <div className="dashboard-demo-notice" role="note">
            <DashboardIcon name="info" />
            <p>
              <strong>{t("dashboard.mockTitle")}</strong>{" "}{t("dashboard.mockDescription")}
            </p>
            <span className="dashboard-demo-badge">{t("common.demo")}</span>
          </div>
        )}
        <DailySummary dailySummary={data.dailySummary} targetCaloriesKcal={targetCaloriesKcal} />
        <HealthMetrics profile={data.profile} targetCaloriesKcal={targetCaloriesKcal} />
        <WeightGoal
          profile={data.profile}
          goal={goal}
          isMock={data.isMock}
          onApplyGoal={setGoal}
        />
        <FutureFeatures />
        <footer className="dashboard-footer">
          <span><DashboardIcon name="leaf" />{t("dashboard.footer")}</span>
          <p>{t("dashboard.disclaimer")}</p>
        </footer>
      </main>
    </div>
  );
}
