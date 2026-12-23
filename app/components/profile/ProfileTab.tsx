"use client";

import { FormEvent, useCallback, useEffect, useState } from "react";
import { FaEnvelope, FaPhoneAlt, FaUser } from "react-icons/fa";
import { useAuth } from "../../context/AuthContext";
import { useToast } from "../../context/ToastContext";
import { authApi } from "../../lib/api/authApi";
import { OtpChannel, PendingEmailChange } from "../../lib/api/types";
import { hasErrors, validateEmail, validateOtp, validatePhone, validateRequired, ValidationErrors } from "../../lib/validation";
import PasswordInput from "../PasswordInput";
import Button from "../ui/Button";
import ConfirmDialog from "../ui/ConfirmDialog";
import FormField from "../ui/FormField";
import Modal from "../ui/Modal";
import { countdown, errorText, fullDate, SectionCard, VerifiedBadge } from "./shared";

export default function ProfileTab() {
  const { user, refreshUser } = useAuth();
  const toast = useToast();

  /* ---------------- Personal details ---------------- */
  const [name, setName] = useState(user?.name ?? "");
  const [errors, setErrors] = useState<ValidationErrors>({});
  const [saving, setSaving] = useState(false);
  const nameChanged = name.trim() !== (user?.name ?? "");

  const saveName = async (e: FormEvent) => {
    e.preventDefault();
    const errs: ValidationErrors = { name: validateRequired(name, "Full name", 2) };
    setErrors(errs);
    if (hasErrors(errs)) return;
    setSaving(true);
    try {
      await authApi.updateMe({ name: name.trim() });
      await refreshUser();
      toast.success("Your name was saved.");
    } catch (err) {
      toast.error(errorText(err, "Could not save your name."));
    } finally {
      setSaving(false);
    }
  };

  /* ---------------- Email ---------------- */
  const [pending, setPending] = useState<PendingEmailChange | null>(null);
  const [emailOpen, setEmailOpen] = useState(false);
  const [newEmail, setNewEmail] = useState("");
  const [emailPwd, setEmailPwd] = useState("");
  const [emailBusy, setEmailBusy] = useState(false);
  const [emailError, setEmailError] = useState<string | null>(null);
  const [cancelOpen, setCancelOpen] = useState(false);

  const loadPending = useCallback(async () => {
    try {
      setPending(await authApi.getPendingEmailChange());
    } catch {
      setPending(null);
    }
  }, []);
  useEffect(() => {
    const id = setTimeout(() => void loadPending(), 0);
    return () => clearTimeout(id);
  }, [loadPending]);

  const requestEmail = async (e: FormEvent) => {
    e.preventDefault();
    const errs: ValidationErrors = {
      newEmail: validateEmail(newEmail, true),
      emailPwd: emailPwd ? undefined : "Enter your password to confirm it is you.",
    };
    if (!errs.newEmail && newEmail.trim().toLowerCase() === (user?.email ?? "").toLowerCase()) {
      errs.newEmail = "That is already your email.";
    }
    setErrors(errs);
    if (hasErrors(errs)) return;
    setEmailBusy(true);
    setEmailError(null);
    try {
      await authApi.requestEmailChange({ new_email: newEmail.trim(), password: emailPwd });
      await loadPending();
      setEmailOpen(false);
      setNewEmail("");
      setEmailPwd("");
      toast.success("We sent a confirmation link to your new email.");
    } catch (err) {
      setEmailError(errorText(err, "Could not start the email change."));
    } finally {
      setEmailBusy(false);
    }
  };

  const cancelEmail = async () => {
    setEmailBusy(true);
    try {
      await authApi.cancelEmailChange();
      setPending(null);
      setCancelOpen(false);
      toast.success("Email change cancelled.");
    } catch (err) {
      toast.error(errorText(err, "Could not cancel the email change."));
    } finally {
      setEmailBusy(false);
    }
  };

  /* ---------------- Phone ---------------- */
  const [phoneOpen, setPhoneOpen] = useState(false);
  const [phoneInput, setPhoneInput] = useState("");
  const [phonePwd, setPhonePwd] = useState("");
  const channel: OtpChannel = "whatsapp";
  const [sentTo, setSentTo] = useState<string | null>(null);
  const [otp, setOtp] = useState("");
  const [expiresLeft, setExpiresLeft] = useState(0);
  const [resendLeft, setResendLeft] = useState(0);
  const [phoneBusy, setPhoneBusy] = useState(false);
  const [phoneError, setPhoneError] = useState<string | null>(null);
  const [removeOpen, setRemoveOpen] = useState(false);

  useEffect(() => {
    if (expiresLeft <= 0 && resendLeft <= 0) return;
    const timer = setInterval(() => {
      setExpiresLeft((v) => Math.max(0, v - 1));
      setResendLeft((v) => Math.max(0, v - 1));
    }, 1000);
    return () => clearInterval(timer);
  }, [expiresLeft, resendLeft]);

  const openPhone = () => {
    setPhoneInput(user?.phone ?? "");
    setPhonePwd("");
    setSentTo(null);
    setOtp("");
    setPhoneError(null);
    setPhoneOpen(true);
  };

  const sendCode = async () => {
    const err = validatePhone(phoneInput, true);
    if (err) return setPhoneError(err);
    if (!sentTo && !phonePwd) return setPhoneError("Enter your password to confirm it is you.");
    setPhoneBusy(true);
    setPhoneError(null);
    try {
      const res = await authApi.startPhoneVerification({ phone: phoneInput.trim(), channel, password: phonePwd });
      setSentTo(res.sent_to || phoneInput.trim());
      setExpiresLeft(res.expires_in ?? 600);
      setResendLeft(res.resend_after_seconds ?? 30);
      setOtp("");
    } catch (e) {
      setPhoneError(errorText(e, "Could not send the code."));
    } finally {
      setPhoneBusy(false);
    }
  };

  const confirmCode = async () => {
    const err = validateOtp(otp, "Code");
    if (err) return setPhoneError(err);
    setPhoneBusy(true);
    setPhoneError(null);
    try {
      await authApi.confirmPhoneVerification(otp.trim());
      await refreshUser();
      setPhoneOpen(false);
      toast.success("Phone number verified.");
    } catch (e) {
      setPhoneError(errorText(e, "That code did not work."));
    } finally {
      setPhoneBusy(false);
    }
  };

  const removePhone = async (data: { password?: string }) => {
    setPhoneBusy(true);
    setPhoneError(null);
    try {
      await authApi.removePhone(data.password ?? "");
      await refreshUser();
      setRemoveOpen(false);
      toast.success("Phone number removed.");
    } catch (e) {
      setPhoneError(errorText(e, "Could not remove the phone number."));
    } finally {
      setPhoneBusy(false);
    }
  };

  const isPinOnly = !user?.email; // counter staff have no email

  return (
    <>
      <SectionCard title="Personal details" description="Your name as other people on your team see it." icon={<FaUser size={14} />}>
        <form onSubmit={saveName} noValidate className="d-flex flex-wrap align-items-start gap-2" style={{ maxWidth: 560 }}>
          <FormField label="Full name" error={errors.name} required className="flex-grow-1">
            {(p) => (
              <input
                {...p}
                className="pos-input w-100 px-3 py-2"
                value={name}
                onChange={(e) => {
                  setName(e.target.value);
                  if (errors.name) setErrors((v) => ({ ...v, name: undefined }));
                }}
                autoComplete="name"
              />
            )}
          </FormField>
          <div style={{ marginTop: 26 }}>
            <Button type="submit" loading={saving} disabled={!nameChanged}>
              Save
            </Button>
          </div>
        </form>
      </SectionCard>

      <div className="row g-3 mb-3">
      {!isPinOnly && (
        <div className="col-12 col-lg-6 d-flex">
        <SectionCard
          title="Email"
          description="You sign in with this email. We send security messages here."
          icon={<FaEnvelope size={14} />}
          status={<VerifiedBadge ok={user?.email_verified !== false} />}
        >
          <div className="fw-semibold mb-2 text-break">{user?.email}</div>
          {pending ? (
            <div
              className="d-flex flex-wrap align-items-center justify-content-between gap-2 px-3 py-2 rounded-3"
              style={{ background: "var(--fv-amber-soft, #fdf3dc)", fontSize: "0.82rem" }}
            >
              <span>
                <strong>{pending.new_email}</strong> is waiting for your confirmation. Open the link we emailed there
                {pending.expires_at ? ` before ${fullDate(pending.expires_at)}` : ""}.
              </span>
              <Button variant="ghost" size="sm" onClick={() => setCancelOpen(true)}>
                Cancel
              </Button>
            </div>
          ) : (
            <Button
              variant="secondary"
              onClick={() => {
                setEmailError(null);
                setErrors({});
                setEmailOpen(true);
              }}
            >
              Change email
            </Button>
          )}
        </SectionCard>
        </div>
      )}

      <div className={`col-12 ${isPinOnly ? "" : "col-lg-6"} d-flex`}>
      <SectionCard
        title="Phone number"
        description="Verified, it lets you reset a forgotten password with a code sent on WhatsApp. Only a verified number works for that."
        icon={<FaPhoneAlt size={13} />}
        status={
          user?.phone ? <VerifiedBadge ok={Boolean(user.phone_verified)} /> : undefined
        }
      >
        {user?.phone ? (
          <div className="d-flex flex-wrap align-items-center justify-content-between gap-3">
            <div className="fw-semibold tabular-nums">{user.phone}</div>
            <div className="d-flex gap-2">
              <Button variant={user.phone_verified ? "secondary" : "primary"} onClick={openPhone}>
                {user.phone_verified ? "Change number" : "Verify now"}
              </Button>
              <Button variant="danger-soft" onClick={() => { setPhoneError(null); setRemoveOpen(true); }}>
                Remove
              </Button>
            </div>
          </div>
        ) : (
          <div className="d-flex flex-wrap align-items-center justify-content-between gap-3">
            <span style={{ fontSize: "0.84rem", color: "var(--text-secondary)" }}>No phone number added yet.</span>
            <Button onClick={openPhone}>Add phone number</Button>
          </div>
        )}
      </SectionCard>
      </div>
      </div>

      {/* Change email */}
      <Modal
        open={emailOpen}
        onClose={() => !emailBusy && setEmailOpen(false)}
        title="Change your email"
        description="We will send a link to the new address. The change happens only after you open it."
        size="md"
        footer={
          <>
            <Button variant="secondary" onClick={() => setEmailOpen(false)} disabled={emailBusy}>
              Cancel
            </Button>
            <Button type="submit" form="change-email-form" loading={emailBusy}>
              Send confirmation link
            </Button>
          </>
        }
      >
        <form id="change-email-form" onSubmit={requestEmail} noValidate className="d-flex flex-column gap-3">
          <FormField label="New email" error={errors.newEmail} required>
            {(p) => (
              <input
                {...p}
                type="email"
                className="pos-input w-100 px-3 py-2"
                value={newEmail}
                onChange={(e) => setNewEmail(e.target.value)}
                autoComplete="email"
              />
            )}
          </FormField>
          <FormField label="Your password" hint="So we know it is really you." error={errors.emailPwd} required>
            {(p) => <PasswordInput {...p} value={emailPwd} onChange={(e) => setEmailPwd(e.target.value)} autoComplete="current-password" />}
          </FormField>
          {emailError && (
            <div className="alert alert-danger py-2 px-3 mb-0" role="alert" style={{ fontSize: "0.82rem" }}>
              {emailError}
            </div>
          )}
        </form>
      </Modal>

      <ConfirmDialog
        open={cancelOpen}
        title="Cancel the email change?"
        description={`We will stop waiting for ${pending?.new_email ?? "the new email"}. Your email stays as it is.`}
        confirmLabel="Cancel change"
        submitting={emailBusy}
        onCancel={() => setCancelOpen(false)}
        onConfirm={cancelEmail}
      />

      {/* Phone */}
      <Modal
        open={phoneOpen}
        onClose={() => !phoneBusy && setPhoneOpen(false)}
        title={user?.phone ? "Verify or change your phone" : "Add your phone number"}
        description={sentTo ? `We sent a 6-digit code to ${sentTo}.` : "We will send a 6-digit code on WhatsApp to confirm it."}
        size="md"
        footer={
          sentTo ? (
            <>
              <Button variant="secondary" onClick={() => setPhoneOpen(false)} disabled={phoneBusy}>
                Close
              </Button>
              <Button onClick={confirmCode} loading={phoneBusy} disabled={otp.trim().length < 6}>
                Verify
              </Button>
            </>
          ) : (
            <>
              <Button variant="secondary" onClick={() => setPhoneOpen(false)} disabled={phoneBusy}>
                Cancel
              </Button>
              <Button onClick={sendCode} loading={phoneBusy}>
                Send code
              </Button>
            </>
          )
        }
      >
        <div className="d-flex flex-column gap-3">
          {!sentTo ? (
            <>
              <FormField label="Phone number" hint="Include the country code, for example +91 98765 43210." required>
                {(p) => (
                  <input
                    {...p}
                    type="tel"
                    className="pos-input w-100 px-3 py-2 tabular-nums"
                    value={phoneInput}
                    onChange={(e) => setPhoneInput(e.target.value)}
                    autoComplete="tel"
                  />
                )}
              </FormField>
              <FormField label="Your password" hint="So we know it is really you. We send the code as a WhatsApp message." required>
                {(p) => <PasswordInput {...p} value={phonePwd} onChange={(e) => setPhonePwd(e.target.value)} autoComplete="current-password" />}
              </FormField>
            </>
          ) : (
            <>
              <FormField label="6-digit code" required>
                {(p) => (
                  <input
                    {...p}
                    inputMode="numeric"
                    maxLength={6}
                    className="pos-input w-100 px-3 py-2 tabular-nums"
                    style={{ letterSpacing: "0.3em", fontSize: "1.1rem" }}
                    value={otp}
                    onChange={(e) => setOtp(e.target.value.replace(/\D/g, ""))}
                    autoComplete="one-time-code"
                  />
                )}
              </FormField>
              <div className="d-flex justify-content-between align-items-center" style={{ fontSize: "0.8rem", color: "var(--text-secondary)" }}>
                <span>{expiresLeft > 0 ? `Code expires in ${countdown(expiresLeft)}` : "The code expired. Send a new one."}</span>
                <Button variant="ghost" size="sm" onClick={sendCode} disabled={resendLeft > 0 || phoneBusy}>
                  {resendLeft > 0 ? `Send again in ${resendLeft}s` : "Send again"}
                </Button>
              </div>
            </>
          )}
          {phoneError && (
            <div className="alert alert-danger py-2 px-3 mb-0" role="alert" style={{ fontSize: "0.82rem" }}>
              {phoneError}
            </div>
          )}
        </div>
      </Modal>

      <ConfirmDialog
        open={removeOpen}
        title="Remove your phone number?"
        description="You will no longer get codes on this number. You can add one again at any time."
        confirmLabel="Remove number"
        danger
        requirePassword
        error={phoneError}
        submitting={phoneBusy}
        onCancel={() => {
          setRemoveOpen(false);
          setPhoneError(null);
        }}
        onConfirm={removePhone}
      />
    </>
  );
}
