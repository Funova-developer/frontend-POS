"use client";

import { useCallback, useRef, useState } from "react";
import { useToast } from "../context/ToastContext";

export interface RunOptions {
  /** Toast text shown after the action succeeds. */
  success?: string;
  successTitle?: string;
  errorTitle?: string;
  /** Called with the readable message when the action fails (e.g. to show it inside a form). */
  onError?: (message: string, error: unknown) => void;
  /** Do not toast the error (use with `onError` when the form shows it inline). */
  silent?: boolean;
  /** Runs after success (e.g. to reload data). */
  onSuccess?: () => void | Promise<void>;
}

export function errorMessage(err: unknown, fallback = "Something went wrong. Please try again."): string {
  if (err instanceof Error && err.message) return err.message;
  if (typeof err === "string" && err) return err;
  return fallback;
}

/**
 * Runs an async action with a busy flag and ALWAYS handles the error, so a failed request can
 * never end as an unhandled rejection with nothing shown to the user.
 *   const { busy, run } = useAction();
 *   await run(() => usersApi.disable(id), { success: "User disabled" });
 * Returns the result, or undefined when it failed. Ignores a second click while busy.
 */
export function useAction() {
  const toast = useToast();
  const [busy, setBusy] = useState(false);
  const busyRef = useRef(false);

  const run = useCallback(
    async <T,>(fn: () => Promise<T>, opts: RunOptions = {}): Promise<T | undefined> => {
      if (busyRef.current) return undefined;
      busyRef.current = true;
      setBusy(true);
      try {
        const result = await fn();
        if (opts.success) toast.success(opts.success, opts.successTitle);
        await opts.onSuccess?.();
        return result;
      } catch (err) {
        const message = errorMessage(err);
        opts.onError?.(message, err);
        if (!opts.silent) toast.error(message, opts.errorTitle);
        return undefined;
      } finally {
        busyRef.current = false;
        setBusy(false);
      }
    },
    [toast]
  );

  return { busy, run };
}
