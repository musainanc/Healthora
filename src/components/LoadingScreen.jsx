import { useTranslation } from "react-i18next";
import DashboardIcon from "./DashboardIcon";
import "./loadingScreen.css";

// A centered progress screen. The message is the only live text, so assistive technology
// announces exactly what is loading. Optional children hold a way out, such as signing out.
export default function LoadingScreen({ message, children, inline = false }) {
  const { t } = useTranslation();
  const content = (
    <section className="loading-screen-body">
      <div className="loading-mark" aria-hidden="true">
        <svg viewBox="0 0 120 120">
          <circle className="loading-track" cx="60" cy="60" r="54" />
          <circle className="loading-arc" cx="60" cy="60" r="54" />
        </svg>
        <span className="loading-leaf"><DashboardIcon name="leaf" /></span>
      </div>
      <div className="loading-text">
        <h1 className="loading-title">{t("shell.loadingTitle")}</h1>
        <p role="status" className="loading-message">{message}</p>
      </div>
      <div className="loading-bar" aria-hidden="true"><span /></div>
      {children && <div className="loading-actions">{children}</div>}
    </section>
  );
  if (inline) return <div className="loading-screen loading-screen-inline">{content}</div>;
  return <main className="loading-screen">{content}</main>;
}
