import { useEffect, useLayoutEffect, useRef, useState } from "react";
import DailySummary from "./DailySummary";
import HealthMetrics from "./HealthMetrics";
import WeightGoal from "./WeightGoal";
import DashboardCalendar from "./DashboardCalendar";
import { getCalendarToday, watchCalendarDay } from "./calendarDates";
import DashboardIcon from "./DashboardIcon";
import { mockDashboardData } from "../services/dashboardData";
import { getTargetCaloriesKcal, withUpdatedMeasurements } from "../services/dashboardGoals";
import "./auth/auth.css";
import "./dashboard.css";

const dashboardLinks = [
  { id: "dashboard-main", label: "Genel Bakış" },
  { id: "calendar", label: "Takvim" },
  { id: "weight-goal", label: "Hedefim" },
  { id: "upcoming-features", label: "Yakında" },
];

const futureFeatures = [
  {
    title: "Beslenme & Öğünler",
    description: "Öğünlerini ve besin değerlerini tek bir yerde takip et.",
    icon: "meals",
  },
  {
    title: "İlerleme",
    description: "Zaman içindeki değişimini ve alışkanlıklarını keşfet.",
    icon: "progress",
  },
  {
    title: "Kan Sonuçları",
    description: "Tahlil kayıtlarını düzenli ve anlaşılır bir görünümde incele.",
    icon: "blood",
  },
  {
    title: "AI Sağlık Asistanı",
    description: "Sağlıklı yaşam soruların için bilgilendirici destek al.",
    icon: "assistant",
  },
];

function FutureFeatures() {
  return (
    <section id="upcoming-features" aria-labelledby="upcoming-features-title">
      <div className="dashboard-section-heading">
        <div>
          <h2 id="upcoming-features-title">Yolculuğunun sıradaki adımları</h2>
          <p className="dashboard-muted">Healthora ile daha fazlası yakında burada.</p>
        </div>
        <span className="dashboard-muted">Birlikte büyüyoruz</span>
      </div>
      <div className="future-features-grid">
        {futureFeatures.map((feature) => (
          <article key={feature.title} className="dashboard-card future-feature-card">
            <div className="future-feature-top">
              <span className="dashboard-icon-tile">
                <DashboardIcon name={feature.icon} />
              </span>
              <span className="coming-soon-badge">Coming Soon</span>
            </div>
            <h3>{feature.title}</h3>
            <p className="dashboard-muted">{feature.description}</p>
            <span className="future-feature-footer">
              Yakında <DashboardIcon name="arrow" />
            </span>
          </article>
        ))}
      </div>
    </section>
  );
}

function DashboardHeader({ userName, onLogout, isLoggingOut, activeView }) {
  return (
    <header className="dashboard-header">
      <div className="dashboard-header-inner">
        <a href="#dashboard-main" className="dashboard-brand" aria-label="Healthora ana sayfa">
          <span className="brand-badge">
            <DashboardIcon name="leaf" />Healthora
          </span>
        </a>
        <nav className="dashboard-nav" aria-label="Ana menü">
          {dashboardLinks.map(({ id, label }) => (
            <a key={id} href={`#${id}`} aria-current={activeView === id ? "page" : undefined}>
              {label}
            </a>
          ))}
        </nav>
        <div className="dashboard-account">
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
            <span>{isLoggingOut ? "Çıkılıyor…" : "Çıkış Yap"}</span>
          </button>
        </div>
      </div>
    </header>
  );
}

export default function Dashboard({ user, onLogout, data = mockDashboardData }) {
  const [hash, setHash] = useState(() => globalThis.window?.location.hash ?? "");
  const mainRef = useRef(null);
  const activeView = dashboardLinks.find(({ id }) => hash === `#${id}`)?.id ?? "dashboard-main";
  const [appliedWeightGoal, setWeightGoal] = useState(null);
  const [appliedHeightCm, setHeightCm] = useState(null);
  const savedHeightCm = appliedHeightCm ?? (data.isMock ? null : data.profile.heightCm);
  const savedGoal = appliedWeightGoal?.goal ?? (data.isMock ? null : data.goal);
  const calorieGoal = savedGoal ?? data.goal;
  const profile = withUpdatedMeasurements(
    data.profile,
    appliedWeightGoal?.weightKg ?? data.profile.weightKg,
    savedHeightCm ?? data.profile.heightCm,
  );
  const [isLoggingOut, setIsLoggingOut] = useState(false);
  const [logoutError, setLogoutError] = useState("");
  const [today, setToday] = useState(getCalendarToday);
  const userName = user?.displayName?.trim() || user?.email?.split("@")[0] || "Healthora üyesi";
  const targetCaloriesKcal = calorieGoal
    ? getTargetCaloriesKcal(profile.maintenanceCaloriesKcal, calorieGoal.type, calorieGoal.strategy)
    : profile.maintenanceCaloriesKcal;
  const dateLabel = new Intl.DateTimeFormat("tr-TR", {
    day: "numeric", month: "long", year: "numeric", timeZone: "UTC",
  }).format(today);
  const dateIso = today.toISOString().slice(0, 10);

  useEffect(() => watchCalendarDay((day) => {
    setToday((previous) => previous.getTime() === day.getTime() ? previous : day);
  }), []);

  useEffect(() => {
    function syncHash() {
      setHash(window.location.hash);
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
  }, [hash, activeView]);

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
      setLogoutError("Çıkış yapılamadı. Lütfen tekrar deneyin.");
      setIsLoggingOut(false);
    }
  };

  return (
    <div className="dashboard-page" lang="tr">
      <a className="dashboard-skip-link" href="#dashboard-main" onClick={skipToContent}>İçeriğe geç</a>
      <DashboardHeader userName={userName} onLogout={handleLogout} isLoggingOut={isLoggingOut} activeView={activeView} />
      <main id="dashboard-main" className="dashboard-main" tabIndex={-1} ref={mainRef}>
        {logoutError && <div className="status-alert error" role="alert">{logoutError}</div>}
        <div data-dashboard-view="dashboard-main" hidden={activeView !== "dashboard-main"}>
          <section className="dashboard-card dashboard-welcome" aria-labelledby="dashboard-welcome-title">
            <div className="dashboard-welcome-content">
              <div className="dashboard-eyebrow">KENDİNE İYİ BAKMANIN TAM ZAMANI</div>
              <h1 id="dashboard-welcome-title">
                Merhaba, <span>{userName}</span>{" "}
                <span className="welcome-wave" aria-hidden="true">☀</span>
              </h1>
              <p>
                Sağlıklı yaşam yolculuğuna hoş geldin.<br />
                Günlük dengeni takip et, hedeflerine küçük adımlarla yaklaş.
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
              <span className="welcome-art-caption">Daha dengeli bir sen.</span>
            </div>
          </section>
          {data.isMock && (
            <div className="dashboard-demo-notice" role="note">
              <DashboardIcon name="info" />
              <p>
                <strong>Örnek verilerle önizleme.</strong> Sağlık ölçümleri ve günlük kayıtlar
                sana ait değildir. Boy, kilo ve hedef değişiklikleri yalnızca bu oturumda uygulanır.
              </p>
              <span className="dashboard-demo-badge">Demo</span>
            </div>
          )}
          <DailySummary dailySummary={data.dailySummary} targetCaloriesKcal={targetCaloriesKcal} />
          <HealthMetrics profile={profile} targetCaloriesKcal={targetCaloriesKcal} />
        </div>
        <div data-dashboard-view="calendar" hidden={activeView !== "calendar"}>
          <DashboardCalendar today={today} onRefreshToday={() => setToday(getCalendarToday())} />
        </div>
        <div data-dashboard-view="weight-goal" hidden={activeView !== "weight-goal"}>
          <WeightGoal
            profile={profile}
            goal={savedGoal}
            isMock={data.isMock}
            hasSavedWeights={!data.isMock || appliedWeightGoal !== null}
            onApplyGoal={setWeightGoal}
            savedHeightCm={savedHeightCm}
            onApplyHeight={setHeightCm}
          />
        </div>
        <div data-dashboard-view="upcoming-features" hidden={activeView !== "upcoming-features"}>
          <FutureFeatures />
        </div>
        <footer className="dashboard-footer">
          <span><DashboardIcon name="leaf" />Healthora · Sağlıklı alışkanlıklar, her gün.</span>
          <p>Bu panel bilgilendirme amaçlıdır; tıbbi teşhis değildir.</p>
        </footer>
      </main>
    </div>
  );
}
