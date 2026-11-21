import { useCallback, useEffect, useRef, useState } from "react";
import { apiClient } from "../services/apiClient.js";
import { auth, onAuthStateChanged } from "../services/firebase.js";

const idleState = { status: "idle", data: null, error: null, canRetry: false };

function currentUser() {
  return auth?.currentUser ?? null;
}

function isSessionCurrent(request) {
  return !request.requiresAuth || request.user === currentUser();
}

export function useApiRequest() {
  const [state, setState] = useState(idleState);
  const latestRequest = useRef(null);
  const observedAuthState = useRef(false);

  const cancelRequest = useCallback(() => {
    const request = latestRequest.current;
    latestRequest.current = null;
    request?.controller?.abort();
  }, []);

  const clearRequest = useCallback(() => {
    cancelRequest();
    setState(idleState);
  }, [cancelRequest]);

  useEffect(() => {
    const unsubscribe = auth && onAuthStateChanged(auth, (user) => {
      const initial = !observedAuthState.current;
      observedAuthState.current = true;

      const request = latestRequest.current;
      if (!request?.requiresAuth) return;
      if (initial && request.waitingForInitialSession && request.controller) {
        request.user = user;
      } else if (request.user !== user) {
        clearRequest();
      }
    });

    return () => {
      unsubscribe?.();
      cancelRequest();
    };
  }, [cancelRequest, clearRequest]);

  const execute = useCallback(async (path, options) => {
    cancelRequest();
    const controller = new AbortController();
    const requestOptions = { ...options, signal: controller.signal };
    const user = currentUser();
    const request = {
      controller,
      requiresAuth: requestOptions.requiresAuth !== false,
      user,
      waitingForInitialSession: !observedAuthState.current && user === null,
      retry: null,
    };
    latestRequest.current = request;
    setState({ status: "loading", data: null, error: null, canRetry: false });

    function canPublish() {
      if (latestRequest.current !== request) return false;
      if (isSessionCurrent(request)) return true;
      clearRequest();
      return false;
    }

    try {
      const data = await apiClient.request(path, requestOptions);
      if (canPublish()) {
        setState({ status: "success", data, error: null, canRetry: false });
      }
    } catch (error) {
      if (canPublish()) {
        const method = typeof requestOptions.method === "string" ? requestOptions.method.toUpperCase() : "GET";
        const canRetry = Boolean(error.retryable && (method === "GET" || method === "HEAD"));
        if (canRetry) request.retry = { path, options: requestOptions };
        setState({ status: "error", data: null, error, canRetry });
      }
    } finally {
      request.controller = null;
    }
  }, [cancelRequest, clearRequest]);

  const retry = useCallback(() => {
    const request = latestRequest.current;
    if (!request?.retry) return;
    if (!isSessionCurrent(request)) {
      clearRequest();
      return;
    }
    return execute(request.retry.path, request.retry.options);
  }, [clearRequest, execute]);

  return { ...state, execute, retry };
}
