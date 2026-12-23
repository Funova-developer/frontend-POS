"use client";

import { useEffect, useId, useRef, useState } from "react";
import { FaShieldAlt } from "react-icons/fa";
import { authApi } from "../../lib/api/authApi";
import { ApiError, registerStepUpHandler } from "../../lib/apiClient";
import Button from "./Button";
import FormField from "./FormField";
import Modal from "./Modal";

export default function StepUpModal() {
  const [open, setOpen] = useState(false);
  const [maxAgeMinutes, setMaxAgeMinutes] = useState<number | undefined>(undefined);
  const [code, setCode] = useState("");
  const [useRecovery, setUseRecovery] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const formId = useId();
  const resolverRef = useRef<((ok: boolean) => void) | null>(null);

  useEffect(() => {
    registerStepUpHandler((maxAge) => {
      return new Promise<boolean>((resolve) => {
        resolverRef.current = resolve;
        setMaxAgeMinutes(maxAge);
        setCode("");
        setUseRecovery(false);
        setError(null);
        setOpen(true);
      });
    });
    return () => registerStepUpHandler(null);
  }, []);

  const finish = (ok: boolean) => {
    setOpen(false);
    const resolve = resolverRef.current;
    resolverRef.current = null;
    if (resolve) resolve(ok);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = code.trim();
    if (!trimmed) {
      setError("Enter your verification code.");
      return;
    }
    setSubmitting(true);
    setError(null);
    try {
      await authApi.stepUp2fa(
        useRecovery ? { recovery_code: trimmed } : { code: trimmed }
      );
      finish(true);
    } catch (err) {
      setError(
        err instanceof ApiError
          ? err.message
          : "Verification failed. Check your code and try again."
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Modal
      open={open}
      onClose={() => finish(false)}
      dismissible={!submitting}
      closeOnBackdrop={false}
      size="sm"
      title="Confirm with two-step verification"
      description={`This action needs a fresh code${maxAgeMinutes ? ` (valid for ${maxAgeMinutes} min)` : ""}.`}
      icon={<FaShieldAlt size={16} />}
      footer={
        <>
          <Button variant="secondary" onClick={() => finish(false)} disabled={submitting}>
            Cancel
          </Button>
          <Button type="submit" form={formId} loading={submitting}>
            Verify and continue
          </Button>
        </>
      }
    >
      {error && (
        <div className="alert alert-danger py-2 px-3 mb-3" role="alert" style={{ fontSize: "0.82rem" }}>
          {error}
        </div>
      )}
      <form id={formId} onSubmit={handleSubmit} className="d-flex flex-column gap-2" noValidate>
        <FormField label={useRecovery ? "Recovery code" : "6-digit code from your authenticator app"} required>
          {(p) => (
            <input
              {...p}
              type="text"
              inputMode={useRecovery ? "text" : "numeric"}
              autoComplete="one-time-code"
              value={code}
              onChange={(e) => setCode(e.target.value)}
              placeholder={useRecovery ? "e.g. K7QM2-4TXD9" : "123 456"}
              className="fv-input tabular-nums"
            />
          )}
        </FormField>
        <div>
          <Button
            variant="ghost"
            size="sm"
            onClick={() => {
              setUseRecovery((v) => !v);
              setCode("");
              setError(null);
            }}
          >
            {useRecovery ? "Use authenticator code instead" : "Use a recovery code instead"}
          </Button>
        </div>
      </form>
    </Modal>
  );
}
