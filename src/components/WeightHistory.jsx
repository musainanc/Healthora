import { useState } from "react";
import { useTranslation } from "react-i18next";
import { formatDashboardNumber } from "../services/dashboardGoals";
import { getLocale } from "../services/i18n";
import DashboardIcon from "./DashboardIcon";
import WeightTrend from "./WeightTrend";

const shownByDefault = 5;

// The weight chart and the saved measurements, newest first, with edit and delete actions.
export default function WeightHistory({ measurements, goal, accountEdits, showTrend, editingId, onEdit, onFeedback }) {
  const { t, i18n } = useTranslation();
  const [showAll, setShowAll] = useState(false);
  const locale = getLocale(i18n.resolvedLanguage);
  const dateFormat = new Intl.DateTimeFormat(locale, { dateStyle: "medium", timeStyle: "short" });
  const disabled = accountEdits.disabled || measurements === null;
  const newestFirst = measurements?.slice().reverse() ?? [];
  const visible = showAll ? newestFirst : newestFirst.slice(0, shownByDefault);

  async function remove(measurement) {
    if (disabled || !window.confirm(t("accountEdits.confirmDelete"))) return;
    onFeedback(null);
    try {
      await accountEdits.deleteWeight(measurement.id);
      onFeedback({ status: "weightDeleted", deletedId: measurement.id });
    } catch {
      onFeedback({ error: "weightError" });
    }
  }

  return (
    <section className="hl-card weight-history" aria-labelledby="weight-history-title">
      <div className="weight-history-chart">
        <div className="weight-history-heading">
          <h2 id="weight-history-title">{t("accountEdits.weightHistory")}</h2>
          <span className="hl-muted">{t("progress.weightTrend")}</span>
        </div>
        {showTrend && <WeightTrend measurements={measurements} goal={goal} historyFailed={accountEdits.historyFailed} />}
      </div>
      <div className="weight-history-list">
        <h3>{t("goalView.measurements")}</h3>
        {newestFirst.length ? (
          <ul className="weight-history-items hl-num">
            {visible.map((measurement) => {
              const index = newestFirst.indexOf(measurement);
              const previous = newestFirst[index + 1];
              const delta = previous ? measurement.weightKg - previous.weightKg : null;
              const date = dateFormat.format(new Date(measurement.measuredAt));
              return (
                <li key={measurement.id} className={editingId === measurement.id ? "is-editing" : undefined}>
                  <time dateTime={measurement.measuredAt}>{date}</time>
                  {Number.isFinite(delta) && delta !== 0 && (
                    <span className="weight-delta" data-direction={delta < 0 ? "down" : "up"}>
                      {delta < 0 ? "−" : "+"}{formatDashboardNumber(Math.abs(delta), 2, locale)}
                    </span>
                  )}
                  <strong>{formatDashboardNumber(measurement.weightKg, 2, locale)} kg</strong>
                  <span className="weight-history-actions">
                    <button type="button" className="hl-icon-btn hl-icon-btn-quiet" disabled={disabled}
                      aria-label={t("goalView.editWeight", { date })} onClick={() => onEdit(measurement)}>
                      <DashboardIcon name="pencil" />
                    </button>
                    <button type="button" className="hl-icon-btn hl-icon-btn-quiet" disabled={disabled}
                      aria-label={t("goalView.deleteWeight", { date })} onClick={() => remove(measurement)}>
                      <DashboardIcon name="trash" />
                    </button>
                  </span>
                </li>
              );
            })}
          </ul>
        ) : measurements && <p className="hl-muted">{t("accountEdits.noWeights")}</p>}
        {newestFirst.length > shownByDefault && (
          <button type="button" className="hl-link-btn" onClick={() => setShowAll((value) => !value)}>
            {t(showAll ? "goalView.showFewer" : "goalView.showAll")}
          </button>
        )}
      </div>
    </section>
  );
}
