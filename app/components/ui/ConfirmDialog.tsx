"use client";

import { useEffect, useId, useState } from "react";
import { FaExclamationTriangle, FaQuestionCircle } from "react-icons/fa";
import PasswordField from "./PasswordField";
import Button from "./Button";
import FormField from "./FormField";
import Modal from "./Modal";

export interface ConfirmDialogProps {
  open: boolean;
  title: string;
  description: string;
  confirmLabel?: string;
  danger?: boolean;
  requirePassword?: boolean;
  passwordLabel?: string;
  requireReason?: boolean;
  reasonOptional?: boolean;
  reasonLabel?: string;
  /** Quick-pick reasons shown as chips above the text box. */
  reasonSuggestions?: string[];
  requireConfirmText?: string;
  /** Replaces the default "This cannot always be undone" line when the action can be reversed. */
  hint?: string;
  error?: string | null;
  passwordError?: string | null;
  submitting?: boolean;
  onCancel: () => void;
  onConfirm: (data: { password?: string; reason?: string }) => void;
}

/**
 * Asks "are you sure?" before something risky. Closes with X, ESC, Cancel or a click outside
 * (not while the request is running). Same props as before, so existing callers keep working.
 */
export default function ConfirmDialog({
  open,
  title,
  description,
  confirmLabel = "Confirm",
  danger = false,
  requirePassword = false,
  passwordLabel = "Your current password",
  requireReason = false,
  reasonOptional = false,
  reasonLabel = "Reason",
  reasonSuggestions,
  requireConfirmText,
  hint,
  error,
  passwordError,
  submitting = false,
  onCancel,
  onConfirm,
}: ConfirmDialogProps) {
  const formId = useId();
  const [password, setPassword] = useState("");
  const [reason, setReason] = useState("");
  const [typedConfirm, setTypedConfirm] = useState("");

  useEffect(() => {
    if (!open) return;
    const id = setTimeout(() => {
      setPassword("");
      setReason("");
      setTypedConfirm("");
    }, 0);
    return () => clearTimeout(id);
  }, [open]);

  const canSubmit =
    !submitting &&
    (!requirePassword || password.length > 0) &&
    (!requireReason || reasonOptional || reason.trim().length > 0) &&
    (!requireConfirmText || typedConfirm.trim() === requireConfirmText);

  const hasFields = requirePassword || requireReason || Boolean(requireConfirmText);

  return (
    <Modal
      open={open}
      onClose={onCancel}
      dismissible={!submitting}
      size="sm"
      title={title}
      description={description}
      icon={danger ? <FaExclamationTriangle size={16} /> : <FaQuestionCircle size={16} />}
      footer={
        <>
          <Button variant="secondary" onClick={onCancel} disabled={submitting}>
            Cancel
          </Button>
          <Button
            type="submit"
            form={formId}
            variant={danger ? "danger" : "primary"}
            loading={submitting}
            disabled={!canSubmit}
          >
            {confirmLabel}
          </Button>
        </>
      }
    >
      {error && (
        <div className="alert alert-danger py-2 px-3 mb-3" role="alert" style={{ fontSize: "0.82rem" }}>
          {error}
        </div>
      )}
      <form
        id={formId}
        onSubmit={(e) => {
          e.preventDefault();
          if (!canSubmit) return;
          onConfirm({
            password: requirePassword ? password : undefined,
            reason: requireReason ? reason.trim() || undefined : undefined,
          });
        }}
        className="d-flex flex-column gap-3"
        noValidate
      >
        {!hasFields && <div className="fv-hint">{hint ?? `This cannot always be undone. Press ${confirmLabel} to continue.`}</div>}

        {requireReason && (
          <FormField label={reasonLabel} required={!reasonOptional} optional={reasonOptional}>
            {(p) => (
              <>
                {reasonSuggestions && reasonSuggestions.length > 0 && (
                  <div className="d-flex flex-wrap gap-2 mb-2">
                    {reasonSuggestions.map((r) => (
                      <button
                        key={r}
                        type="button"
                        className={`fv-chip-btn ${reason === r ? "is-on" : ""}`}
                        onClick={() => setReason(r)}
                      >
                        {r}
                      </button>
                    ))}
                  </div>
                )}
              <textarea
                {...p}
                rows={2}
                maxLength={500}
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                placeholder={reasonOptional ? "Add a note (optional)" : "Why are you doing this?"}
                className="fv-input"
              />
              </>
            )}
          </FormField>
        )}

        {requireConfirmText && (
          <FormField
            label={`Type ${requireConfirmText} to confirm`}
            required
          >
            {(p) => (
              <input
                {...p}
                type="text"
                autoComplete="off"
                value={typedConfirm}
                onChange={(e) => setTypedConfirm(e.target.value)}
                placeholder={requireConfirmText}
                className="fv-input"
              />
            )}
          </FormField>
        )}

        {requirePassword && (
          <PasswordField
            label={passwordLabel}
            value={password}
            onChange={setPassword}
            autoComplete="current-password"
            placeholder="Enter your current password"
            error={passwordError}
          />
        )}
      </form>
    </Modal>
  );
}
