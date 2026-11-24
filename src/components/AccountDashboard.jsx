import { useCallback, useEffect, useRef, useState } from "react";
import { checkProfileResponse, profileUpdate } from "../services/accountProfile";
import { apiClient } from "../services/apiClient";
import { auth } from "../services/firebase";
import { classifyBmi } from "../services/dashboardGoals";
import Dashboard from "./Dashboard";

function validHistory(history, userId) {
  return Array.isArray(history?.measurements) && history.measurements.every((weight) => (
    weight?.userId === userId && typeof weight.id === "string" && Number.isFinite(weight.weightKg) &&
    typeof weight.measuredAt === "string" && Number.isFinite(Date.parse(weight.measuredAt))
  )) && (history.currentWeightKg === null || Number.isFinite(history.currentWeightKg));
}

function validMetrics(metrics) {
  return metrics && ["currentWeightKg", "bmi", "bmrKcalPerDay", "maintenanceKcalPerDay", "targetKcalPerDay"].every(
    (field) => metrics[field] === null || Number.isFinite(metrics[field]),
  );
}

function sameWeightMeasurement(first, second) {
  return first?.id === second?.id && first?.measuredAt === second?.measuredAt && first?.weightKg === second?.weightKg;
}

function checkDashboard(response, userId) {
  checkProfileResponse(response, userId);
  const { latestWeight, metrics, today, adherence } = response;
  if ((latestWeight !== null && latestWeight?.userId !== userId) ||
      !validMetrics(metrics) || !Array.isArray(today?.meals) ||
      !/^\d{4}-\d{2}-\d{2}$/.test(today.date) || !Number.isFinite(Date.parse(today.date)) ||
      adherence?.checkDate !== today.date ||
      !["yes", "no", "unanswered"].includes(adherence.todayStatus) ||
      !Number.isSafeInteger(adherence.streakCount) || adherence.streakCount < 0) {
    throw new Error("Unexpected dashboard response");
  }
  return response;
}

export default function AccountDashboard(props) {
  return <DashboardAccount key={props.user.uid} {...props} />;
}

function DashboardAccount({ user, userId, onLogout }) {
  const [snapshot, setSnapshot] = useState(null);
  const [measurements, setMeasurements] = useState(null);
  const [loadError, setLoadError] = useState(null);
  const [historyFailed, setHistoryFailed] = useState(false);
  const [busy, setBusy] = useState(true);
  const session = useRef(null);

  const isCurrent = useCallback((active) => (
    active && session.current === active && !active.controller.signal.aborted && auth.currentUser === user
  ), [user]);

  const refresh = useCallback(async (active, includeHistory) => {
    const { signal } = active.controller;
    const loadHistory = async () => {
      const response = await apiClient.request("/weights", { signal });
      if (!validHistory(response, userId)) throw new Error("Unexpected weight history");
      return response.measurements;
    };
    const [dashboard, initialHistory] = await Promise.allSettled([
      apiClient.request("/dashboard", { signal }).then((response) => checkDashboard(response, userId)),
      includeHistory ? loadHistory() : undefined,
    ]);
    if (!isCurrent(active)) return;
    // A newer overview can reflect a measurement written from another session.
    const changedWeight = !includeHistory && dashboard.status === "fulfilled"
      && !sameWeightMeasurement(dashboard.value.latestWeight, active.historyWeight);
    let history = initialHistory;
    if (changedWeight) {
      [history] = await Promise.allSettled([loadHistory()]);
      if (!isCurrent(active)) return;
    }
    const unauthorized = dashboard.reason?.status === 401 || history.reason?.status === 401;
    const temporaryFailure = dashboard.reason?.retryable && dashboard.reason.code !== "AUTH_UNAVAILABLE";
    if (unauthorized || !temporaryFailure) setSnapshot(unauthorized ? null : dashboard.value ?? null);
    setLoadError(unauthorized ? "dashboard.sessionExpired" : dashboard.status === "rejected" ? "dashboard.loadError" : null);
    if (unauthorized || includeHistory || changedWeight) {
      active.historyWeight = unauthorized ? undefined : history.value?.at(-1);
      setMeasurements(unauthorized ? null : history.value ?? null);
    }
    if (includeHistory || changedWeight) setHistoryFailed(history.status === "rejected");
  }, [isCurrent, userId]);

  const run = useCallback(async (active, includeHistory, write) => {
    active.busy = true;
    setBusy(true);
    try {
      if (write) await write(active.controller.signal);
      if (isCurrent(active)) await refresh(active, includeHistory);
    } finally {
      // A plan or check-in can change while a snapshot or account write is in flight.
      if (isCurrent(active)) {
        while (active.refreshPending && isCurrent(active)) {
          active.refreshPending = false;
          await refresh(active, false);
        }
        active.busy = false;
        if (isCurrent(active)) setBusy(false);
      }
    }
  }, [isCurrent, refresh]);

  useEffect(() => {
    const controller = new AbortController();
    const active = { controller, busy: true, refreshPending: false };
    session.current = active;
    queueMicrotask(() => {
      if (isCurrent(active)) void run(active, true);
    });
    return () => controller.abort();
  }, [isCurrent, run]);

  function write(path, method, body, check) {
    const active = session.current;
    if (!isCurrent(active) || active.busy) throw new Error("Dashboard is unavailable");
    return run(active, true, async (signal) => {
      const payload = typeof body === "function" ? await body(signal) : body;
      if (!isCurrent(active)) throw new Error("Session changed");
      const result = await apiClient.request(path, { method, body: payload, signal });
      if (!isCurrent(active)) throw new Error("Session changed");
      check(result);
    });
  }

  function checkSavedProfile(response) {
    checkProfileResponse(response, userId);
    if (!response.profile) throw new Error("Missing saved profile");
  }

  function saveProfile(fields) {
    return write("/profile", "PUT", async (signal) => {
      const fresh = await apiClient.request("/profile", { signal });
      checkSavedProfile(fresh);
      return profileUpdate(fresh.profile, fields);
    }, checkSavedProfile);
  }

  function saveWeight({ id, ...fields }) {
    return write(id ? `/weights/${encodeURIComponent(id)}` : "/weights", id ? "PATCH" : "POST", fields, ({ weight }) => {
      if (!weight || weight.userId !== userId || typeof weight.id !== "string" || (id && weight.id !== id)) {
        throw new Error("Unexpected measurement response");
      }
    });
  }

  const refreshOverview = useCallback(() => {
    const active = session.current;
    if (!isCurrent(active)) return;
    if (active.busy) active.refreshPending = true;
    else void run(active, false);
  }, [isCurrent, run]);

  function retry() {
    const active = session.current;
    if (!isCurrent(active) || active.busy) return;
    if (!snapshot) setLoadError(null);
    setHistoryFailed(false);
    void run(active, true);
  }

  const metrics = snapshot?.metrics;
  const data = snapshot && {
    profile: {
      ...snapshot.profile,
      weightKg: metrics.currentWeightKg,
      bmiKgPerM2: metrics.bmi,
      bmiClassification: classifyBmi(metrics.bmi),
      bmrKcal: metrics.bmrKcalPerDay,
      maintenanceCaloriesKcal: metrics.maintenanceKcalPerDay,
    },
    profileComplete: snapshot.onboardingComplete,
    targetCaloriesKcal: metrics.targetKcalPerDay,
    goal: snapshot.goal,
    activePlan: snapshot.activePlan,
    today: snapshot.today,
    adherence: snapshot.adherence,
    measurements,
  };
  const status = data ? "ready" : loadError ? "error" : "loading";
  return <Dashboard user={user} onLogout={onLogout} data={data} status={status}
    loadError={loadError} onOverviewChange={refreshOverview}
    accountEdits={{
      disabled: busy || Boolean(loadError),
      retryDisabled: busy,
      goalUnavailable: !snapshot?.profile || measurements === null,
      historyFailed,
      retry: loadError === "dashboard.sessionExpired" ? undefined : retry,
      saveProfile,
      saveGoal: (fields) => write("/profile/goal", "PUT", fields, checkSavedProfile),
      saveWeight,
      deleteWeight: (id) => write(`/weights/${encodeURIComponent(id)}`, "DELETE", undefined, (response) => {
        if (response?.id !== id) throw new Error("Unexpected deletion response");
      }),
    }} />;
}
