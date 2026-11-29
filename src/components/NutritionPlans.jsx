import { useEffect, useId, useLayoutEffect, useRef, useState } from "react";
import { Trans, useTranslation } from "react-i18next";
import { apiClient } from "../services/apiClient";
import { formatDashboardNumber } from "../services/dashboardGoals";
import { getLocale, normalizeLanguage } from "../services/i18n";
import DashboardIcon from "./DashboardIcon";
import { planAverages } from "../services/nutritionTotals";
import NutritionPlanDetails from "./NutritionPlanDetails";
import PlanRenameDialog from "./PlanRenameDialog";
import { getCalendarToday } from "./calendarDates";
import "./nutritionPlans.css";

const errorLabels = {
  PLAN_DIET_UNVERIFIED: "dietError",
  AI_TIMEOUT: "timeout",
  AI_UNAVAILABLE: "unavailableAi",
  AI_RATE_LIMITED: "rateLimited",
  PLAN_RENAME_UNAVAILABLE: "renameUnavailable",
};
const progressLabels = {
  proposal: "generating", save: "saving", activate: "activating", detail: "opening", delete: "deleting",
  rename: "renaming",
};
const statusChips = { active: "hl-chip-green", saved: "hl-chip-gray", archived: "hl-chip-gray", draft: "hl-chip-amber" };
const maxTitleLength = 200;

function requestError(error, fallback) {
  if (error.status === 401) return "sessionError";
  return errorLabels[error.code] ?? fallback;
}

function planWithDays(plan) {
  if (typeof plan?.title !== "string" || !Array.isArray(plan.days) || plan.days.length !== 21 ||
      !plan.days.every((day) => Array.isArray(day?.meals))) {
    throw new Error("Invalid nutrition plan response.");
  }
  return plan;
}

// The user's own name replaces the generated title before the preview is shown or saved.
function withTitle(preview, title) {
  if (!title) return preview;
  return { ...preview, plan: { ...preview.plan, title } };
}

function StatusChip({ status }) {
  const { t } = useTranslation();
  return <span className={`hl-chip ${statusChips[status] ?? "hl-chip-gray"}`}>{t(`nutritionPlans.${status}`)}</span>;
}

function PlanActions({ plan, open, onToggle, onActivate, onRename, onDelete, disabled }) {
  const { t } = useTranslation();
  const menuId = useId();
  const root = useRef(null);
  const trigger = useRef(null);
  const menu = useRef(null);
  const [position, setPosition] = useState(null);

  // The list scrolls sideways on narrow screens, which would clip a menu inside it. The open menu
  // is placed against the viewport instead, opens upward when the space below is too small and
  // follows its button while the page scrolls.
  useLayoutEffect(() => {
    if (!open) return;
    function place() {
      const button = trigger.current.getBoundingClientRect();
      const height = menu.current.offsetHeight;
      const reserved = Number.parseFloat(getComputedStyle(menu.current).getPropertyValue("--hl-tab-bar-space")) || 0;
      const fitsBelow = button.bottom + 4 + height <= window.innerHeight - reserved;
      setPosition({
        top: fitsBelow ? button.bottom + 4 : Math.max(8, button.top - 4 - height),
        right: Math.max(8, document.documentElement.clientWidth - button.right),
      });
    }
    place();
    window.addEventListener("resize", place);
    window.addEventListener("scroll", place, true);
    return () => {
      window.removeEventListener("resize", place);
      window.removeEventListener("scroll", place, true);
    };
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const close = (event) => {
      if (event.type === "keydown" ? event.key === "Escape" : !root.current?.contains(event.target)) onToggle(false);
    };
    document.addEventListener("pointerdown", close);
    document.addEventListener("keydown", close);
    return () => {
      document.removeEventListener("pointerdown", close);
      document.removeEventListener("keydown", close);
    };
  }, [open, onToggle]);

  return (
    <span className="plan-actions" ref={root}>
      <button ref={trigger} type="button" className="hl-icon-btn hl-icon-btn-quiet" aria-expanded={open} aria-controls={menuId}
        aria-label={t("nutritionPlans.moreActions", { title: plan.title })} disabled={disabled}
        onClick={() => onToggle(!open)}>
        <DashboardIcon name="more-vertical" />
      </button>
      <span ref={menu} id={menuId} className="plan-actions-menu" hidden={!open}
        style={open && position ? { position: "fixed", top: position.top, right: position.right } : undefined}>
        {plan.status === "saved" && (
          <button type="button" onClick={() => onActivate(plan)} disabled={disabled}>
            <DashboardIcon name="check" />{t("nutritionPlans.activate")}
          </button>
        )}
        <button type="button" onClick={() => onRename(plan)} disabled={disabled}
          aria-label={t("nutritionPlans.renamePlan", { title: plan.title })}>
          <DashboardIcon name="pencil" />{t("nutritionPlans.rename")}
        </button>
        <button type="button" className="plan-actions-danger" onClick={() => onDelete(plan)} disabled={disabled}
          aria-label={t("nutritionPlans.deletePlan", { title: plan.title })}>
          <DashboardIcon name="trash" />{t("nutritionPlans.delete")}
        </button>
      </span>
    </span>
  );
}

export default function NutritionPlans({ onPlanActivated, planChangeRequest, today }) {
  const { t, i18n } = useTranslation();
  const tx = (key, options) => t(`nutritionPlans.${key}`, options);
  const locale = getLocale(i18n.resolvedLanguage);
  const [list, setList] = useState({ plans: [], nextBeforeId: null });
  const [listRequest, setListRequest] = useState({ beforeId: null });
  const [listError, setListError] = useState(null);
  const [view, setView] = useState(null);
  const [approved, setApproved] = useState(false);
  const [name, setName] = useState("");
  const [nameError, setNameError] = useState(false);
  const [menuFor, setMenuFor] = useState(null);
  const [action, setAction] = useState("");
  const [message, setMessage] = useState(null);
  const [renaming, setRenaming] = useState(null);
  const [renameError, setRenameError] = useState(null);
  const running = useRef(null);
  const heading = useRef(null);
  const feedback = useRef(null);
  const handledPlanChange = useRef(null);
  const viewKey = view?.draftId ?? view?.plan.id;
  const listLoading = listRequest !== null;
  const activePlan = list.plans.find(({ status }) => status === "active");
  const activeDay = activePlan && today?.planId === activePlan.id && Number.isFinite(today.dayNumber) ? today.dayNumber : null;
  const dateFormat = new Intl.DateTimeFormat(locale, { dateStyle: "medium" });

  useEffect(() => {
    if (!listRequest) return;
    const controller = new AbortController();
    const { beforeId } = listRequest;
    const path = beforeId ? `/plans?beforeId=${encodeURIComponent(beforeId)}` : "/plans";
    apiClient.request(path, { signal: controller.signal }).then((page) => {
      if (controller.signal.aborted) return;
      if (!Array.isArray(page?.plans)) throw new Error("Invalid nutrition plan list response.");
      setList((previous) => ({
        plans: beforeId ? [...previous.plans, ...page.plans] : page.plans,
        nextBeforeId: page.nextBeforeId,
      }));
      setListRequest(null);
    }).catch((error) => {
      if (controller.signal.aborted) return;
      setListError({ key: requestError(error, "listError"), beforeId });
      setListRequest(null);
    });
    return () => controller.abort();
  }, [listRequest]);

  useEffect(() => () => running.current?.abort(), []);

  useEffect(() => {
    if (viewKey) heading.current?.focus();
  }, [viewKey]);

  useEffect(() => {
    if (message?.error) feedback.current?.focus();
  }, [message]);

  function loadPlans(beforeId = null) {
    setListError(null);
    setListRequest({ beforeId });
  }

  function showPlan(next) {
    setView(next);
    setApproved(false);
    // A created plan keeps its name in the preview; the form starts empty for the next one.
    if (next?.draftId) setName("");
  }

  async function run(name, work) {
    if (running.current) return;
    const controller = new AbortController();
    running.current = controller;
    setAction(name);
    setMessage(null);
    setMenuFor(null);
    try {
      await work(controller.signal);
    } catch (error) {
      if (!controller.signal.aborted) {
        const stale = name === "activate" && (error.status === 404 || error.code === "PLAN_NOT_SAVED");
        setMessage({ error: true, key: stale ? "unavailable" : requestError(error, `${name}Error`) });
        if (stale) {
          showPlan(null);
          loadPlans();
        }
      }
    } finally {
      running.current = null;
      if (!controller.signal.aborted) setAction("");
    }
  }

  function requestPreview(body, fromAssistant = false, title = null) {
    void run("proposal", async (signal) => {
      const response = await apiClient.request("/ai/plan-proposals", { method: "POST", body, signal });
      if (signal.aborted) return;
      planWithDays(response?.plan);
      const preview = withTitle(response, title);
      showPlan({ plan: preview.plan, preview, draftId: crypto.randomUUID() });
      if (fromAssistant) setMessage({ key: "assistantPreview" });
    });
  }

  function createPlan(event) {
    event.preventDefault();
    if (running.current) return;
    const title = [...name.trim()].slice(0, maxTitleLength).join("").trim();
    if (!title) {
      setNameError(true);
      event.currentTarget.elements.namedItem("plan-name")?.focus();
      return;
    }
    setNameError(false);
    requestPreview({ locale: normalizeLanguage(i18n.resolvedLanguage) ?? "tr" }, false, title);
  }

  // An assistant hand-off revises the open plan, then the active or newest plan, or starts a new one.
  // The result is only a preview: saving still requires the user's explicit approval.
  useEffect(() => {
    const id = planChangeRequest?.id;
    if (!id || handledPlanChange.current === id || listLoading || running.current) return;
    handledPlanChange.current = id;
    const changeRequest = [...(planChangeRequest.changeRequest ?? "").trim()].slice(0, 1000).join("").trim();
    if (!changeRequest) return;
    const body = { locale: normalizeLanguage(i18n.resolvedLanguage) ?? "tr", changeRequest };
    if (view?.draftId) body.currentPreview = view.preview;
    else if (view?.plan.id) body.planId = view.plan.id;
    else {
      const start = list.plans.find(({ status }) => status === "active") ?? list.plans[0];
      if (start) body.planId = start.id;
    }
    // The request starts after this effect; it reads no state that can change in between.
    queueMicrotask(() => requestPreview(body, true));
  });

  function openPlan(id) {
    void run("detail", async (signal) => {
      const { plan } = await apiClient.request(`/plans/${id}`, { signal });
      if (signal.aborted) return;
      showPlan({ plan: planWithDays(plan) });
    });
  }

  function save() {
    if (!approved || !view?.draftId) return;
    const body = { clientRequestId: view.draftId, plan: view.preview.plan };
    void run("save", async (signal) => {
      const { plan } = await apiClient.request("/plans", { method: "POST", body, signal });
      if (signal.aborted) return;
      showPlan({ plan: { ...plan, days: body.plan.days } });
      setMessage({ key: plan.status === "saved" ? "savedMessage" : plan.status });
      loadPlans();
    });
  }

  function activate(target = view?.plan) {
    if (target?.status !== "saved") return;
    void run("activate", async (signal) => {
      const { plan } = await apiClient.request(`/plans/${target.id}/activate`, { method: "POST", signal });
      if (signal.aborted) return;
      if (view?.plan.id === target.id) setView({ plan: { ...plan, days: view.plan.days } });
      // After a same-day check-in, the server starts the new plan on the next Istanbul day.
      const startsLater = plan.activeFrom > getCalendarToday().toISOString().slice(0, 10);
      setMessage({ key: startsLater ? "activeTomorrowMessage" : "activeMessage" });
      onPlanActivated?.();
      loadPlans();
    });
  }

  function startRename(target) {
    setMenuFor(null);
    setRenameError(null);
    setRenaming(target);
  }

  // A preview is renamed locally and keeps the name when it is saved. A stored plan changes only
  // its title on the server; meals, dates and check-ins are untouched.
  function renamePlan(title) {
    const target = renaming;
    if (!target || running.current) return;
    if (target.draft) {
      setView((current) => current?.draftId === target.draftId
        ? { ...current, plan: { ...current.plan, title }, preview: { ...current.preview, plan: { ...current.preview.plan, title } } }
        : current);
      setRenaming(null);
      setMessage({ key: "renamedMessage" });
      return;
    }
    const controller = new AbortController();
    running.current = controller;
    setAction("rename");
    setMessage(null);
    setRenameError(null);
    apiClient.request(`/plans/${encodeURIComponent(target.id)}`, { method: "PATCH", body: { title }, signal: controller.signal })
      .then((response) => {
        if (controller.signal.aborted) return;
        const plan = response?.plan;
        if (plan?.id !== target.id || typeof plan.title !== "string") throw new Error("Invalid plan rename response.");
        setList((previous) => ({
          ...previous,
          plans: previous.plans.map((entry) => entry.id === plan.id ? { ...entry, title: plan.title } : entry),
        }));
        setView((current) => current?.plan.id === plan.id ? { ...current, plan: { ...current.plan, title: plan.title } } : current);
        setRenaming(null);
        setMessage({ key: "renamedMessage" });
        // The overview and calendar show the active plan's name.
        if (plan.status === "active") onPlanActivated?.();
      })
      .catch((error) => {
        if (!controller.signal.aborted) setRenameError(requestError(error, "renameError"));
      })
      .finally(() => {
        running.current = null;
        if (!controller.signal.aborted) setAction("");
      });
  }

  function removePlan({ id, title }) {
    if (running.current || !window.confirm(tx("confirmDelete", { title }))) return;
    void run("delete", async (signal) => {
      await apiClient.request(`/plans/${encodeURIComponent(id)}`, { method: "DELETE", signal });
      if (signal.aborted) return;
      if (view?.plan.id === id) showPlan(null);
      setMessage({ key: "deletedMessage" });
      onPlanActivated?.();
      loadPlans();
    });
  }

  const busy = Boolean(action);
  const sources = view?.preview?.sourceReferences?.filter(({ url }) =>
    URL.canParse(url) && new URL(url).protocol === "https:");
  const averages = view && planAverages(view.plan.days);
  const viewStatus = view?.draftId ? "draft" : view?.plan.status;

  const renameDialog = renaming && (
    <PlanRenameDialog key={renaming.id ?? renaming.draftId} title={renaming.title} saving={action === "rename"}
      errorKey={renameError} onSave={renamePlan} onClose={() => setRenaming(null)} />
  );

  const feedbackMessages = (
    <>
      {action && <p role="status" className="hl-status plans-progress"><span className="plans-spinner" aria-hidden="true" />{tx(progressLabels[action])}</p>}
      {message && (
        <p ref={feedback} tabIndex={message.error ? -1 : undefined} role={message.error ? "alert" : "status"}
          className={`status-alert ${message.error ? "error" : "success"}`}>
          <span>
            {tx(message.key)}
            {["activeMessage", "activeTomorrowMessage"].includes(message.key) && <> <a href="#calendar">{t("calendar.navigation")}</a></>}
          </span>
        </p>
      )}
    </>
  );

  if (view) {
    return (
      <section id="nutrition-plans" className="plans-view" aria-labelledby="nutrition-plan-review-title">
        <button type="button" className="hl-link-btn plans-back" onClick={() => showPlan(null)} disabled={busy}>
          <DashboardIcon name="chevron-left" />{tx("backToPlans")}
        </button>
        <div className="plans-detail-heading">
          <div className="plans-detail-title">
            <StatusChip status={viewStatus} />
            <div className="plans-detail-name">
              <h2 tabIndex={-1} ref={heading} id="nutrition-plan-review-title">{view.plan.title}</h2>
              <button type="button" className="hl-icon-btn hl-icon-btn-quiet" disabled={busy}
                aria-label={tx("renamePlan", { title: view.plan.title })}
                onClick={() => startRename(view.draftId
                  ? { draft: true, draftId: view.draftId, title: view.plan.title }
                  : { id: view.plan.id, title: view.plan.title })}>
                <DashboardIcon name="pencil" />
              </button>
            </div>
          </div>
          <dl className="plans-detail-stats hl-num">
            <div><dt>{tx("duration")}</dt><dd>{tx("days")}</dd></div>
            {Number.isFinite(averages.caloriesKcal) && (
              <div><dt>{tx("averageCalories")}</dt><dd>{formatDashboardNumber(averages.caloriesKcal, 0, locale)} kcal</dd></div>
            )}
            {Number.isFinite(averages.proteinG) && (
              <div><dt>{tx("averageProtein")}</dt><dd>{formatDashboardNumber(averages.proteinG, 0, locale)} g</dd></div>
            )}
          </dl>
        </div>
        {feedbackMessages}
        <NutritionPlanDetails key={viewKey} days={view.plan.days}
          initialDay={view.plan.id && view.plan.id === today?.planId ? today.dayNumber ?? 1 : 1} />
        <p className="plans-assistant-hint">
          <DashboardIcon name="sparkles" />
          <span><Trans i18nKey="nutritionPlans.askAssistant" components={{ assistant: <a href="#assistant" /> }} /></span>
        </p>
        {sources?.length > 0 && (
          <section className="plans-sources" aria-labelledby="plans-sources-title">
            <h3 id="plans-sources-title">{tx("sourceHeading")}</h3>
            <ul>{sources.map(({ title, url }) => <li key={url}><a href={url} rel="noreferrer">{title}</a></li>)}</ul>
          </section>
        )}
        {view.draftId && (
          <section className="plans-save-bar" aria-labelledby="plans-save-title">
            <div>
              <h3 id="plans-save-title">{tx("saveTitle")}</h3>
              <p>{tx("saveHint")}</p>
            </div>
            <div className="plans-save-actions">
              <label className="plans-approve">
                <input type="checkbox" checked={approved} disabled={busy}
                  onChange={(event) => setApproved(event.target.checked)} />
                <span className="plans-approve-box" aria-hidden="true"><DashboardIcon name="check" /></span>
                {tx("approve")}
              </label>
              <button type="button" className="hl-btn plans-discard" disabled={busy} onClick={() => showPlan(null)}>
                {tx("discard")}
              </button>
              <button type="button" className="hl-btn plans-save" disabled={!approved || busy} onClick={save}>
                <DashboardIcon name="check" />{tx("save")}
              </button>
            </div>
          </section>
        )}
        {view.plan.status === "saved" && (
          <section className="hl-card plans-activate" aria-label={tx("activate")}>
            <p>{tx("archiveNote")}</p>
            <button type="button" className="hl-btn hl-btn-primary" disabled={busy} onClick={() => activate()}>
              {tx("activate")}
            </button>
          </section>
        )}
        {renameDialog}
      </section>
    );
  }

  return (
    <section id="nutrition-plans" className="plans-view" aria-labelledby="nutrition-plans-title">
      <div className="view-heading">
        <div>
          <h1 id="nutrition-plans-title">{tx("title")}</h1>
          <p>{tx("introduction")}</p>
        </div>
      </div>
      {feedbackMessages}
      <div className="plans-top">
        <section className={`plans-active${activePlan ? "" : " plans-active-empty"}`} aria-labelledby="plans-active-title">
          {activePlan ? (
            <>
              <div className="plans-active-top">
                <span className="plans-active-badge"><span aria-hidden="true" />{tx("activeCard")}</span>
              </div>
              <h2 id="plans-active-title">{activePlan.title}</h2>
              {activeDay && (
                <div className="plans-active-progress">
                  <div role="progressbar" aria-valuemin={1} aria-valuemax={21} aria-valuenow={activeDay}
                    aria-label={tx("dayProgressLabel", { day: activeDay })}>
                    <span style={{ width: `${(100 * activeDay) / 21}%` }} />
                  </div>
                  <span className="hl-num">{tx("dayProgress", { day: activeDay })}</span>
                </div>
              )}
              <button type="button" className="hl-btn plans-active-open" disabled={busy} onClick={() => openPlan(activePlan.id)}>
                {tx("viewPlan")} <DashboardIcon name="arrow" />
              </button>
            </>
          ) : (
            <>
              <span className="hl-tile-icon" aria-hidden="true"><DashboardIcon name="calendar" /></span>
              <h2 id="plans-active-title">{tx("noActivePlan")}</h2>
              <p>{tx("noActivePlanHint")}</p>
            </>
          )}
        </section>

        <section className="hl-card plans-create" aria-labelledby="plans-create-title">
          <div className="plans-create-heading">
            <span className="hl-tile-icon" aria-hidden="true"><DashboardIcon name="sparkles" /></span>
            <div>
              <h2 id="plans-create-title">{tx("createTitle")}</h2>
              <p>{tx("createHint")}</p>
            </div>
          </div>
          <form onSubmit={createPlan} noValidate className="plans-create-form">
            <label className="form-label" htmlFor="plan-name">{tx("nameLabel")}</label>
            <input id="plan-name" name="plan-name" className="form-input" value={name} maxLength={maxTitleLength}
              placeholder={tx("namePlaceholder")} disabled={busy} aria-invalid={nameError}
              aria-describedby={nameError ? "plan-name-error" : undefined}
              onChange={(event) => {
                setName(event.target.value);
                setNameError(false);
              }} />
            {nameError && <span id="plan-name-error" className="error-message" role="alert">{tx("nameRequired")}</span>}
            <button type="submit" className="hl-btn hl-btn-primary hl-btn-lg" disabled={busy}>
              <DashboardIcon name="sparkles" />{tx("generate")}
            </button>
          </form>
          <p className="plans-create-hint">
            <DashboardIcon name="info" />
            <span><Trans i18nKey="nutritionPlans.assistantHint" components={{ assistant: <a href="#assistant" /> }} /></span>
          </p>
        </section>
      </div>

      <section className="hl-card plans-list" aria-labelledby="nutrition-plan-history-title">
        <header className="plans-list-header">
          <h2 id="nutrition-plan-history-title">{tx("history")}</h2>
          {!listLoading && !listError && list.plans.length > 0 && (
            <span className="hl-muted hl-num">{tx("planCount", { count: list.plans.length })}</span>
          )}
        </header>
        {listLoading && <p role="status" className="plans-list-note">{tx("loading")}</p>}
        {listError && (
          <div className="status-alert error plans-list-error">
            <p role="alert">{tx(listError.key)}</p>
            <button type="button" className="hl-btn hl-btn-secondary" disabled={listLoading || busy}
              onClick={() => loadPlans(listError.beforeId)}>{tx("retry")}</button>
          </div>
        )}
        {!listLoading && !listError && list.plans.length === 0 && <p className="plans-list-note">{tx("empty")}</p>}
        {list.plans.length > 0 && (
          <div className="plans-table-scroll">
            <table className="plans-table">
              <thead>
                <tr>
                  <th scope="col">{tx("columnPlan")}</th>
                  <th scope="col">{tx("columnStatus")}</th>
                  <th scope="col">{tx("columnCreated")}</th>
                  <th scope="col"><span className="hl-sr-only">{tx("columnActions")}</span></th>
                </tr>
              </thead>
              <tbody>
                {list.plans.map((plan) => (
                  <tr key={plan.id}>
                    <td>
                      <span className="plans-table-name">
                        <span className="plans-table-icon" aria-hidden="true"><DashboardIcon name="calendar" /></span>
                        <span>{plan.title}</span>
                      </span>
                    </td>
                    <td><StatusChip status={plan.status} /></td>
                    <td className="hl-num hl-muted">
                      {plan.createdAt && Number.isFinite(Date.parse(plan.createdAt)) ? dateFormat.format(new Date(plan.createdAt)) : "—"}
                    </td>
                    <td>
                      <span className="plans-table-actions">
                        <button type="button" className="hl-btn hl-btn-secondary plans-open" disabled={busy}
                          aria-label={tx("openPlan", { title: plan.title })} onClick={() => openPlan(plan.id)}>
                          {tx("open")}
                        </button>
                        <PlanActions plan={plan} open={menuFor === plan.id} disabled={busy}
                          onToggle={(open) => setMenuFor(open ? plan.id : null)}
                          onActivate={activate} onRename={(plan) => startRename({ id: plan.id, title: plan.title })}
                          onDelete={removePlan} />
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        {!listError && list.nextBeforeId && (
          <div className="plans-list-more">
            <button type="button" className="hl-btn hl-btn-secondary" disabled={listLoading || busy}
              onClick={() => loadPlans(list.nextBeforeId)}>
              {tx("loadMore")}
            </button>
          </div>
        )}
      </section>
      {renameDialog}
    </section>
  );
}
