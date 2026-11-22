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
  return metrics && ["bmi", "bmrKcalPerDay", "maintenanceKcalPerDay", "targetKcalPerDay"].every(
    (field) => metrics[field] === null || Number.isFinite(metrics[field]),
  );
}

export default function AccountDashboard({ user, userId, profileResponse, onLogout }) {
  const [data, setData] = useState(null);
  const [loadFailed, setLoadFailed] = useState(false);
  const [busy, setBusy] = useState(true);
  const session = useRef(null);

  const isCurrent = useCallback((active) => (
    active && session.current === active && !active.controller.signal.aborted && auth.currentUser === user
  ), [user]);

  const refresh = useCallback(async (active, knownProfile) => {
    if (!isCurrent(active)) return;
    active.busy = true;
    const { signal } = active.controller;
    try {
      const [profileResult, historyResult, metricsResult] = await Promise.allSettled([
        knownProfile ?? apiClient.request("/profile", { signal }).then((response) => {
          checkProfileResponse(response, userId);
          return response;
        }),
        apiClient.request("/weights", { signal }).then((history) => {
          if (!validHistory(history, userId)) throw new Error("Unexpected weight history");
          return history;
        }),
        apiClient.request("/metrics", { signal }).then((metrics) => {
          if (!validMetrics(metrics)) throw new Error("Unexpected metrics");
          return metrics;
        }),
      ]);
      if (!isCurrent(active)) return;
      const [response, history, metrics] = [profileResult.value ?? active.profileResponse, historyResult.value, metricsResult.value];
      active.profileResponse = response;
      const failed = [profileResult, historyResult, metricsResult].some(({ status }) => status === "rejected");
      setLoadFailed(failed);
      setData({
        profile: {
          ...response.profile,
          weightKg: history?.currentWeightKg ?? null,
          bmiKgPerM2: metrics?.bmi ?? null,
          bmiClassification: classifyBmi(metrics?.bmi),
          bmrKcal: metrics?.bmrKcalPerDay ?? null,
          maintenanceCaloriesKcal: metrics?.maintenanceKcalPerDay ?? null,
        },
        profileComplete: Boolean(response.profile),
        targetCaloriesKcal: metrics?.targetKcalPerDay ?? null,
        measurements: history?.measurements ?? null,
        profileUnavailable: profileResult.status === "rejected",
      });
    } catch {
      if (isCurrent(active)) setLoadFailed(true);
    } finally {
      active.busy = false;
      if (isCurrent(active)) setBusy(false);
    }
  }, [isCurrent, userId]);

  useEffect(() => {
    const controller = new AbortController();
    const active = { controller, busy: false, profileResponse };
    session.current = active;
    queueMicrotask(() => refresh(active, profileResponse));
    return () => controller.abort();
  }, [profileResponse, refresh]);

  async function write(path, method, body, check) {
    const active = session.current;
    if (!isCurrent(active) || active.busy) throw new Error("Dashboard is unavailable");
    active.busy = true;
    setBusy(true);
    try {
      const { signal } = active.controller;
      const payload = typeof body === "function" ? await body(signal) : body;
      if (!isCurrent(active)) throw new Error("Session changed");
      const result = await apiClient.request(path, { method, body: payload, signal });
      if (!isCurrent(active)) throw new Error("Session changed");
      check(result);
      await refresh(active, path.startsWith("/profile") ? result : undefined);
    } finally {
      active.busy = false;
      if (isCurrent(active)) setBusy(false);
    }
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

  function retry() {
    const active = session.current;
    if (!isCurrent(active) || active.busy) return;
    setBusy(true);
    setLoadFailed(false);
    refresh(active);
  }

  const status = data ? "ready" : loadFailed ? "error" : "loading";
  return <Dashboard user={user} onLogout={onLogout} data={data} status={status}
    accountEdits={{
      disabled: busy,
      goalUnavailable: data?.profileUnavailable || data?.measurements === null,
      loadFailed,
      retry,
      saveProfile,
      saveGoal: (fields) => write("/profile/goal", "PUT", fields, checkSavedProfile),
      saveWeight,
      deleteWeight: (id) => write(`/weights/${encodeURIComponent(id)}`, "DELETE", undefined, (response) => {
        if (response?.id !== id) throw new Error("Unexpected deletion response");
      }),
    }} />;
}
