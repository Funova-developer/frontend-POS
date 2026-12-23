"use client";

import { FormEvent, useEffect, useState } from "react";
import { FaKey, FaThLarge } from "react-icons/fa";
import { useAuth } from "../../context/AuthContext";
import { useToast } from "../../context/ToastContext";
import { authApi } from "../../lib/api/authApi";
import { hasErrors, validatePassword, validatePin, ValidationErrors } from "../../lib/validation";
import PasswordInput from "../PasswordInput";
import Button from "../ui/Button";
import FormField from "../ui/FormField";
import Modal from "../ui/Modal";
import StatusChip from "../ui/StatusChip";
import { errorText, SectionCard } from "./shared";

export default function SignInTab() {
  const { user, refreshUser } = useAuth();
  const toast = useToast();
  const hasPassword = Boolean(user?.email);
  const [open, setOpen] = useState<null | "password">(null);
  const [pinOn, setPinOn] = useState(Boolean(user?.has_pin || user?.pin_must_change));

  // A forced PIN change opens the PIN window straight away.
  const mustPin = Boolean(user?.pin_must_change);
  const hasPin = Boolean(user?.has_pin);
  useEffect(() => {
    if (hasPin || mustPin) {
      const id = setTimeout(() => setPinOn(true), 0);
      return () => clearTimeout(id);
    }
  }, [hasPin, mustPin]);

  /* ---------------- Password ---------------- */
  const [current, setCurrent] = useState("");
  const [next, setNext] = useState("");
  const [again, setAgain] = useState("");
  const [pwdErrors, setPwdErrors] = useState<ValidationErrors>({});
  const [pwdError, setPwdError] = useState<string | null>(null);
  const [pwdBusy, setPwdBusy] = useState(false);

  const closePassword = () => {
    if (pwdBusy) return;
    setOpen(null);
    setCurrent("");
    setNext("");
    setAgain("");
    setPwdErrors({});
    setPwdError(null);
  };

  const changePassword = async (e: FormEvent) => {
    e.preventDefault();
    const errs: ValidationErrors = {
      current: current ? undefined : "Enter your current password.",
      next: validatePassword(next, { required: true, minLength: 8, label: "New password" }),
      again: again !== next ? "The two passwords do not match." : undefined,
    };
    if (!errs.next && next === current) errs.next = "The new password must be different from the current one.";
    setPwdErrors(errs);
    setPwdError(null);
    if (hasErrors(errs)) return;
    setPwdBusy(true);
    try {
      await authApi.changePassword({ current_password: current, new_password: next });
      setPwdBusy(false);
      setOpen(null);
      setCurrent("");
      setNext("");
      setAgain("");
      toast.success("Password changed. Your other devices were signed out.");
    } catch (err) {
      setPwdError(errorText(err, "Could not change the password."));
      setPwdBusy(false);
    }
  };

  /* ---------------- Till PIN ---------------- */
  const [pin, setPin] = useState("");
  const [pinPwd, setPinPwd] = useState("");
  const [pinErrors, setPinErrors] = useState<ValidationErrors>({});
  const [pinError, setPinError] = useState<string | null>(null);
  const [pinBusy, setPinBusy] = useState(false);

  const resetPin = () => {
    setPin("");
    setPinPwd("");
    setPinErrors({});
    setPinError(null);
  };

  const changePin = async (e: FormEvent) => {
    e.preventDefault();
    const errs: ValidationErrors = {
      pin: validatePin(pin, true),
      pinPwd: hasPassword && !pinPwd ? "Enter your password to confirm it is you." : undefined,
    };
    setPinErrors(errs);
    setPinError(null);
    if (hasErrors(errs)) return;
    setPinBusy(true);
    try {
      await authApi.changePin({ new_pin: pin, password: pinPwd || undefined });
      resetPin();
      await refreshUser();
      toast.success(user?.has_pin ? "Your PIN was changed." : "Your PIN was set.");
    } catch (err) {
      setPinError(errorText(err, "Could not save the PIN."));
    } finally {
      setPinBusy(false);
    }
  };

  const errorBox = (msg: string | null) =>
    msg ? (
      <div className="alert alert-danger py-2 px-3 mb-0" role="alert" style={{ fontSize: "0.82rem" }}>
        {msg}
      </div>
    ) : null;

  return (
    <>
      {mustPin && (
        <div className="alert alert-warning py-2 px-3 mb-3" role="alert" style={{ fontSize: "0.86rem" }}>
          <strong>Set your own PIN to continue.</strong> Someone else set your current PIN. Choose a new one, then you can use the rest of the app.
        </div>
      )}

      {hasPassword && (
        <SectionCard
          title="Password"
          description="You sign in with your email and this password. Use at least 8 characters. After you change it, your other devices are signed out."
          icon={<FaKey size={14} />}
        >
          <Button variant="secondary" onClick={() => setOpen("password")}>
            Change password
          </Button>
        </SectionCard>
      )}

      <SectionCard
        title="Counter PIN"
        description="Work at a till or counter? A short PIN lets you sign in there fast. It works only on devices your business has paired, never on the web."
        icon={<FaThLarge size={14} />}
        status={
          <div className="form-check form-switch m-0 d-flex align-items-center gap-2">
            <input
              className="form-check-input m-0"
              type="checkbox"
              role="switch"
              id="pin-switch"
              checked={pinOn}
              disabled={hasPin || mustPin}
              onChange={(e) => {
                setPinOn(e.target.checked);
                if (!e.target.checked) resetPin();
              }}
              style={{ width: 42, height: 22, cursor: hasPin || mustPin ? "not-allowed" : "pointer", ...(pinOn ? { backgroundColor: "var(--accent)", borderColor: "var(--accent)" } : {}) }}
            />
            <label htmlFor="pin-switch" className="fw-semibold" style={{ fontSize: "0.84rem" }}>
              {pinOn ? "On" : "Off"}
            </label>
          </div>
        }
      >
        {!pinOn ? (
          <span style={{ fontSize: "0.84rem", color: "var(--text-secondary)" }}>
            You have no counter PIN. Turn this on to create one.
          </span>
        ) : (
          <form id="change-pin-form" onSubmit={changePin} noValidate className="d-flex flex-column gap-3" style={{ maxWidth: 460 }}>
            {hasPin && <StatusChip tone="success">PIN is set</StatusChip>}
            <FormField label={hasPin ? "New PIN" : "Choose a PIN"} hint="4 to 6 digits. Do not share it." error={pinErrors.pin} required>
              {(p) => (
                <input
                  {...p}
                  type="password"
                  inputMode="numeric"
                  maxLength={6}
                  className="pos-input w-100 px-3 py-2 tabular-nums"
                  value={pin}
                  onChange={(e) => setPin(e.target.value.replace(/\D/g, ""))}
                  autoComplete="off"
                />
              )}
            </FormField>
            {hasPassword && (
              <FormField label="Your password" hint="So we know it is really you." error={pinErrors.pinPwd} required>
                {(p) => <PasswordInput {...p} value={pinPwd} onChange={(e) => setPinPwd(e.target.value)} autoComplete="current-password" />}
              </FormField>
            )}
            {errorBox(pinError)}
            <div>
              <Button type="submit" loading={pinBusy}>
                {hasPin ? "Change PIN" : "Create PIN"}
              </Button>
            </div>
          </form>
        )}
      </SectionCard>

      <Modal
        open={open === "password"}
        onClose={closePassword}
        title="Change your password"
        description="Use at least 8 characters. Your other devices will be signed out."
        size="sm"
        footer={
          <>
            <Button variant="secondary" onClick={closePassword} disabled={pwdBusy}>
              Cancel
            </Button>
            <Button type="submit" form="change-password-form" loading={pwdBusy}>
              Change password
            </Button>
          </>
        }
      >
        <form id="change-password-form" onSubmit={changePassword} noValidate className="d-flex flex-column gap-3">
          <FormField label="Current password" error={pwdErrors.current} required>
            {(p) => <PasswordInput {...p} value={current} onChange={(e) => setCurrent(e.target.value)} autoComplete="current-password" />}
          </FormField>
          <FormField label="New password" error={pwdErrors.next} required>
            {(p) => <PasswordInput {...p} value={next} onChange={(e) => setNext(e.target.value)} autoComplete="new-password" />}
          </FormField>
          <FormField label="New password again" error={pwdErrors.again} required>
            {(p) => <PasswordInput {...p} value={again} onChange={(e) => setAgain(e.target.value)} autoComplete="new-password" />}
          </FormField>
          {errorBox(pwdError)}
        </form>
      </Modal>

    </>
  );
}
