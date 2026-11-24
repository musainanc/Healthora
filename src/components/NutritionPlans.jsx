import { useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { apiClient } from "../services/apiClient";
import { normalizeLanguage } from "../services/i18n";
import NutritionPlanDetails, { NutritionPlanRevisionTargets } from "./NutritionPlanDetails";
import { getCalendarToday } from "./calendarDates";
import "./nutritionPlans.css";

const errorLabels = {
  PLAN_DIET_UNVERIFIED: "dietError",
  AI_TIMEOUT: "timeout",
  AI_UNAVAILABLE: "unavailableAi",
  AI_RATE_LIMITED: "rateLimited",
};
const progressLabels = {
  proposal: "generating", save: "saving", activate: "activating", detail: "opening", delete: "deleting",
};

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

export default function NutritionPlans({ onPlanActivated, planChangeRequest }) {
  const { t, i18n } = useTranslation();
  const tx = (key, options) => t(`nutritionPlans.${key}`, options);
  const [list, setList] = useState({ plans: [], nextBeforeId: null });
  const [listRequest, setListRequest] = useState({ beforeId: null });
  const [listError, setListError] = useState(null);
  const [view, setView] = useState(null);
  const [approved, setApproved] = useState(false);
  const [changeRequest, setChangeRequest] = useState("");
  const [targets, setTargets] = useState([]);
  const [preference, setPreference] = useState("");
  const [action, setAction] = useState("");
  const [message, setMessage] = useState(null);
  const running = useRef(null);
  const heading = useRef(null);
  const feedback = useRef(null);
  const handledPlanChange = useRef(null);
  const viewKey = view?.draftId ?? view?.plan.id;
  const listLoading = listRequest !== null;
  const updateWholePlan = Boolean(view?.preview && targets.length && preference &&
    preference !== view.preview.dietaryPreference);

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
    setChangeRequest("");
    setTargets([]);
  }

  async function run(name, work) {
    if (running.current) return;
    const controller = new AbortController();
    running.current = controller;
    setAction(name);
    setMessage(null);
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

  function propose(revise) {
    if (running.current) return;
    const body = { locale: normalizeLanguage(i18n.resolvedLanguage) ?? "tr" };
    const revisionTargets = revise && !updateWholePlan ? targets : [];
    // The server inherits a targeted draft revision's diet from currentPreview.
    if (preference && !(view?.preview && revisionTargets.length)) body.dietaryPreference = preference;
    if (revise) {
      body.changeRequest = changeRequest.trim();
      if (!body.changeRequest || [...body.changeRequest].length > 1000) {
        setMessage({ error: true, key: "changeTooLong" });
        return;
      }
      if (view.draftId) body.currentPreview = view.preview;
      else body.planId = view.plan.id;
      const dayNumbers = revisionTargets.filter(({ position }) => position === 0).map(({ dayNumber }) => dayNumber);
      const mealTargets = revisionTargets.filter(({ position }) => position !== 0);
      if (mealTargets.length > 100) {
        setMessage({ error: true, key: "tooManyTargets" });
        return;
      }
      if (dayNumbers.length) body.dayNumbers = dayNumbers;
      if (mealTargets.length) body.mealTargets = mealTargets;
    }
    requestPreview(body);
  }

  function requestPreview(body, fromAssistant = false) {
    void run("proposal", async (signal) => {
      const preview = await apiClient.request("/ai/plan-proposals", { method: "POST", body, signal });
      if (signal.aborted) return;
      showPlan({ plan: planWithDays(preview?.plan), preview, draftId: crypto.randomUUID() });
      if (fromAssistant) setMessage({ key: "assistantPreview" });
    });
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
    if (preference) body.dietaryPreference = preference;
    if (view?.draftId) body.currentPreview = view.preview;
    else if (view?.plan.id) body.planId = view.plan.id;
    else {
      const start = list.plans.find(({ status }) => status === "active") ?? list.plans[0];
      if (start) body.planId = start.id;
    }
    requestPreview(body, true);
  });

  function toggleTarget(dayNumber, position) {
    setTargets((previous) => {
      const remaining = previous.filter((target) =>
        target.dayNumber !== dayNumber || (position !== 0 && target.position !== position));
      const selected = previous.some((target) => target.dayNumber === dayNumber && target.position === position);
      return selected ? remaining : [...remaining, { dayNumber, position }];
    });
  }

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

  function activate() {
    if (view?.plan.status !== "saved") return;
    void run("activate", async (signal) => {
      const { plan } = await apiClient.request(`/plans/${view.plan.id}/activate`, { method: "POST", signal });
      if (signal.aborted) return;
      setView({ plan: { ...plan, days: view.plan.days } });
      // After a same-day check-in, the server starts the new plan on the next Istanbul day.
      const startsLater = plan.activeFrom > getCalendarToday().toISOString().slice(0, 10);
      setMessage({ key: startsLater ? "activeTomorrowMessage" : "activeMessage" });
      onPlanActivated?.();
      loadPlans();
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

  const sources = view?.preview?.sourceReferences?.filter(({ url }) =>
    URL.canParse(url) && new URL(url).protocol === "https:");

  return (
    <section id="nutrition-plans" className="nutrition-plans" aria-labelledby="nutrition-plans-title">
      <div className="dashboard-section-heading">
        <div>
          <h2 id="nutrition-plans-title">{tx("title")}</h2>
          <p className="dashboard-muted">{tx("introduction")}</p>
        </div>
      </div>
      <div className="dashboard-card nutrition-plan-controls">
        <label className="nutrition-plan-field">
          {tx("preference")}
          <select className="form-input" value={preference} disabled={Boolean(action)}
            onChange={(event) => setPreference(event.target.value)}>
            <option value="">{tx("profilePreference")}</option>
            <option value="vegetarian">{tx("vegetarian")}</option>
            <option value="vegan">{tx("vegan")}</option>
          </select>
        </label>
        <button type="button" className="auth-secondary-btn" disabled={Boolean(action)} onClick={() => propose(false)}>
          {tx("generate")}
        </button>
      </div>
      {action && <p role="status">{tx(progressLabels[action])}</p>}
      {message && (
        <p ref={feedback} tabIndex={message.error ? -1 : undefined} role={message.error ? "alert" : "status"}
          className={`status-alert ${message.error ? "error" : "success"}`}>
          {tx(message.key)}
          {["activeMessage", "activeTomorrowMessage"].includes(message.key) && <> <a href="#calendar">{t("calendar.navigation")}</a></>}
        </p>
      )}
      {view && (
        <section className="dashboard-card nutrition-plan-review" aria-labelledby="nutrition-plan-review-title">
          <p className="dashboard-muted">{tx(view.draftId ? "preview" : view.plan.status)}</p>
          <h3 tabIndex={-1} ref={heading} id="nutrition-plan-review-title">{view.plan.title}</h3>
          <NutritionPlanDetails key={viewKey} days={view.plan.days} />
          {sources?.length > 0 && (
            <>
              <h4>{tx("sourceHeading")}</h4>
              <ul>{sources.map(({ title, url }) => <li key={url}><a href={url} rel="noreferrer">{title}</a></li>)}</ul>
            </>
          )}
          {view.draftId && (
            <div className="nutrition-plan-approval">
              <label>
                <input type="checkbox" checked={approved} disabled={Boolean(action)}
                  onChange={(event) => setApproved(event.target.checked)} />
                {tx("approve")}
              </label>
              <button type="button" className="auth-secondary-btn" disabled={!approved || Boolean(action)} onClick={save}>
                {tx("save")}
              </button>
            </div>
          )}
          {view.plan.status === "saved" && (
            <div>
              <p className="dashboard-muted">{tx("archiveNote")}</p>
              <button type="button" className="auth-secondary-btn" disabled={Boolean(action)} onClick={activate}>
                {tx("activate")}
              </button>
            </div>
          )}
          <form className="nutrition-plan-revision" onSubmit={(event) => { event.preventDefault(); propose(true); }}>
            <label className="nutrition-plan-field">
              {tx("changeRequest")}
              <textarea className="form-input" rows={3} value={changeRequest} disabled={Boolean(action)}
                onChange={(event) => setChangeRequest(event.target.value)} />
            </label>
            <NutritionPlanRevisionTargets key={viewKey} days={view.plan.days} targets={targets}
              disabled={Boolean(action)} onToggle={toggleTarget} />
            {updateWholePlan && (
              <p id="nutrition-plan-preference-notice" className="dashboard-muted" role="status">
                {tx("preferenceRequiresWholePlan")}
              </p>
            )}
            <button type="submit" className="auth-secondary-btn" disabled={Boolean(action) || !changeRequest.trim()}
              aria-describedby={updateWholePlan ? "nutrition-plan-preference-notice" : undefined}>
              {tx(updateWholePlan ? "reviseWholePlan" : "revise")}
            </button>
          </form>
        </section>
      )}
      <section className="dashboard-card nutrition-plan-history" aria-labelledby="nutrition-plan-history-title">
        <div className="nutrition-plan-history-heading">
          <h3 id="nutrition-plan-history-title">{tx("history")}</h3>
          <button type="button" className="auth-secondary-btn" disabled={listLoading || Boolean(action)}
            onClick={() => loadPlans(listError?.beforeId)}>{tx("reload")}</button>
        </div>
        {listLoading && <p role="status">{tx("loading")}</p>}
        {listError && <p role="alert">{tx(listError.key)}</p>}
        {!listLoading && !listError && list.plans.length === 0 && <p>{tx("empty")}</p>}
        {list.plans.length > 0 && (
          <ul>
            {list.plans.map(({ id, title, status }) => (
              <li key={id} className="nutrition-plan-history-item">
                <button type="button" className="auth-secondary-btn" disabled={Boolean(action)}
                  onClick={() => openPlan(id)}>
                  <span>{title}</span> <span className="dashboard-muted">· {tx(status)}</span>
                </button>
                <button type="button" className="auth-secondary-btn" disabled={Boolean(action)}
                  aria-label={tx("deletePlan", { title })} onClick={() => removePlan({ id, title })}>
                  {tx("delete")}
                </button>
              </li>
            ))}
          </ul>
        )}
        {!listError && list.nextBeforeId && (
          <button type="button" className="auth-secondary-btn" disabled={listLoading || Boolean(action)}
            onClick={() => loadPlans(list.nextBeforeId)}>
            {tx("loadMore")}
          </button>
        )}
      </section>
    </section>
  );
}
