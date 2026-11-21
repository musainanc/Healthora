import { useCallback, useEffect, useRef, useState } from "react";
import { apiClient } from "../services/apiClient.js";
import { auth } from "../services/firebase.js";

export function useApiRequest() {
  const [state, setState] = useState({ status: "idle", data: null, error: null, canRetry: false });
  const pendingRequest = useRef(null);
  const failedRead = useRef(null);

  useEffect(() => () => {
    const controller = pendingRequest.current;
    pendingRequest.current = null;
    controller?.abort();
  }, []);

  const execute = useCallback(async (path, options) => {
    pendingRequest.current?.abort();
    const controller = new AbortController();
    const requestOptions = { ...options, signal: controller.signal };
    const user = auth?.currentUser;
    pendingRequest.current = controller;
    failedRead.current = null;
    setState({ status: "loading", data: null, error: null, canRetry: false });

    try {
      const data = await apiClient.request(path, requestOptions);
      if (pendingRequest.current === controller) {
        setState({ status: "success", data, error: null, canRetry: false });
      }
    } catch (error) {
      if (pendingRequest.current === controller) {
        const method = typeof requestOptions.method === "string" ? requestOptions.method.toUpperCase() : "GET";
        const sameSession = requestOptions.requiresAuth === false || auth?.currentUser === user;
        const canRetry = Boolean(error.retryable && sameSession && (method === "GET" || method === "HEAD"));
        if (canRetry) failedRead.current = { path, options: requestOptions, user };
        setState({ status: "error", data: null, error, canRetry });
      }
    } finally {
      if (pendingRequest.current === controller) pendingRequest.current = null;
    }
  }, []);

  const retry = useCallback(() => {
    const failed = failedRead.current;
    if (!failed) return;
    if (failed.options.requiresAuth !== false && failed.user !== auth?.currentUser) {
      failedRead.current = null;
      setState((previous) => ({ ...previous, canRetry: false }));
      return;
    }
    return execute(failed.path, failed.options);
  }, [execute]);

  return { ...state, execute, retry };
}
