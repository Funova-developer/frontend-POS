"use client";

import { FormEvent, useState } from "react";
import { FaShieldAlt } from "react-icons/fa";
import { useAuth } from "../../context/AuthContext";
import { useToast } from "../../context/ToastContext";
import { authApi } from "../../lib/api/authApi";
import { TwoFactorSetupResponse, TwoFactorStatus } from "../../lib/api/types";
import PasswordInput from "../PasswordInput";
import Button from "../ui/Button";
import FormField from "../ui/FormField";
import Modal from "../ui/Modal";
import QrCodeSvg from "../ui/QrCodeSvg";
import SecretDialog from "../ui/SecretDialog";
import StatusChip from "../ui/StatusChip";
import { errorText, fullDate, SectionCard } from "./shared";

type Flow = null | "password" | "scan" | "regen" | "off";

export default function TwoStepTab({ status, onChanged }: { status: TwoFactorStatus; onChanged: () => Promise<void> | void }) {
  const { refreshUser } = useAuth();
  const toast = useToast();

  const [flow, setFlow] = useState<Flow>(null);
  const [password, setPassword] = useState("");
  const [code, setCode] = useState("");
  const [setup, setSetup] = useState<TwoFactorSetupResponse | null>(null);
  const [codes, setCodes] = useState<string[] | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const close = () => {
    if (busy) return;
    setFlow(null);
    setPassword("");
    setCode("");
    setSetup(null);
    setError(null);
  };
  const open = (f: Flow) => {
    setPassword("");
    setCode("");
    setError(null);
    setFlow(f);
  };

  const needPassword = () => (password ? null : "Enter your password to confirm it is you.");
  const needCode = () => (/^\d{6}$/.test(code.trim()) ? null : "Enter the 6-digit code from your authenticator app.");

  const run = async (task: () => Promise<void>) => {
    setBusy(true);
    setError(null);
    try {
      await task();
    } catch (err) {
      setError(errorText(err, "Something went wrong. Please try again."));
    } finally {
      setBusy(false);
    }
  };

  const startSetup = (e: FormEvent) => {
    e.preventDefault();
    const bad = needPassword();
    if (bad) return setError(bad);
    void run(async () => {
      setSetup(await authApi.setup2fa(password));
      setPassword("");
      setCode("");
      setFlow("scan");
    });
  };

  const finishSetup = (e: FormEvent) => {
    e.preventDefault();
    const bad = needCode();
    if (bad) return setError(bad);
    void run(async () => {
      const res = await authApi.enable2fa(code.trim());
      setFlow(null);
      setSetup(null);
      setCode("");
      if (res.recovery_codes) setCodes(res.recovery_codes);
      await onChanged();
      await refreshUser();
      toast.success("Two-step verification is on.");
    });
  };

  const regenerate = (e: FormEvent) => {
    e.preventDefault();
    const bad = needPassword() || needCode();
    if (bad) return setError(bad);
    void run(async () => {
      const res = await authApi.regenerateRecoveryCodes({ password, code: code.trim() });
      setFlow(null);
      setPassword("");
      setCode("");
      setCodes(res.recovery_codes);
      await onChanged();
    });
  };

  const turnOff = (e: FormEvent) => {
    e.preventDefault();
    const bad = needPassword() || needCode();
    if (bad) return setError(bad);
    void run(async () => {
      await authApi.disable2fa({ password, code: code.trim() });
      setFlow(null);
      setPassword("");
      setCode("");
      await onChanged();
      await refreshUser();
      toast.success("Two-step verification is off.");
    });
  };

  const left = status.recovery_codes_remaining ?? 0;
  const otpauth = setup?.otpauth_uri || setup?.otpauth_url || "";

  const errorBox = error ? (
    <div className="alert alert-danger py-2 px-3 mb-0" role="alert" style={{ fontSize: "0.82rem" }}>
      {error}
    </div>
  ) : null;

  const codeField = (
    <FormField label="6-digit code" hint="Open your authenticator app and type the code it shows now." required>
      {(p) => (
        <input
          {...p}
          inputMode="numeric"
          maxLength={6}
          className="pos-input w-100 px-3 py-2 tabular-nums"
          style={{ letterSpacing: "0.3em", fontSize: "1.1rem" }}
          value={code}
          onChange={(e) => setCode(e.target.value.replace(/\D/g, ""))}
          autoComplete="one-time-code"
        />
      )}
    </FormField>
  );
  const passwordField = (
    <FormField label="Your password" required>
      {(p) => <PasswordInput {...p} value={password} onChange={(e) => setPassword(e.target.value)} autoComplete="current-password" />}
    </FormField>
  );

  return (
    <>
      <SectionCard
        title="Two-step verification"
        description="When you sign in, you also type a code from an app on your phone. Even if someone learns your password, they cannot get in."
        icon={<FaShieldAlt size={14} />}
        status={status.enabled ? <StatusChip tone="success">On</StatusChip> : <StatusChip tone="warning">Off</StatusChip>}
      >
        {!status.enabled && status.setup_required && (
          <div className="alert alert-warning py-2 px-3 mb-3" style={{ fontSize: "0.84rem" }}>
            Your business requires two-step verification.
            {status.setup_deadline ? ` Please turn it on before ${fullDate(status.setup_deadline)}.` : " Please turn it on now."}
          </div>
        )}
        {!status.enabled && (
          <ul className="mb-3 ps-4" style={{ listStyle: "disc", fontSize: "0.84rem", color: "var(--text-secondary)" }}>
            <li>A stolen or guessed password alone is not enough to get into your account.</li>
            <li>It takes about a minute to set up, and you do it once.</li>
            <li>Recovery codes let you in if you lose your phone.</li>
          </ul>
        )}
        {status.enabled ? (
          <div className="d-flex flex-column gap-3">
            <div className="pos-surface-muted p-3 d-flex flex-wrap align-items-center justify-content-between gap-3">
              <div>
                <div className="fw-semibold">Recovery codes: {left} left</div>
                <div style={{ fontSize: "0.82rem", color: "var(--text-secondary)" }}>
                  Each code works once if you lose your phone. {left <= 2 ? "You are running low. Make new ones." : "Keep them somewhere safe."}
                </div>
              </div>
              <Button variant="secondary" onClick={() => open("regen")}>
                Make new recovery codes
              </Button>
            </div>
            <div className="d-flex flex-wrap align-items-center justify-content-between gap-3">
              <span style={{ fontSize: "0.82rem", color: "var(--text-secondary)" }}>
                {status.can_disable === false
                  ? "Your business requires two-step verification, so you cannot turn it off."
                  : "Turning it off makes your account easier to break into."}
              </span>
              {status.can_disable !== false && (
                <Button variant="danger-soft" onClick={() => open("off")}>
                  Turn off
                </Button>
              )}
            </div>
          </div>
        ) : (
          <div className="d-flex flex-wrap align-items-center justify-content-between gap-3">
            <span style={{ fontSize: "0.84rem", color: "var(--text-secondary)" }}>
              You will need an authenticator app such as Google Authenticator or Microsoft Authenticator.
            </span>
            <Button onClick={() => open("password")}>Turn on</Button>
          </div>
        )}
      </SectionCard>

      <Modal
        open={flow === "password"}
        onClose={close}
        title="Turn on two-step verification"
        description="Step 1 of 2. Confirm it is you."
        size="sm"
        footer={
          <>
            <Button variant="secondary" onClick={close} disabled={busy}>
              Cancel
            </Button>
            <Button type="submit" form="tfa-start" loading={busy}>
              Continue
            </Button>
          </>
        }
      >
        <form id="tfa-start" onSubmit={startSetup} noValidate className="d-flex flex-column gap-3">
          {passwordField}
          {errorBox}
        </form>
      </Modal>

      <Modal
        open={flow === "scan"}
        onClose={close}
        title="Scan the code with your app"
        description="Step 2 of 2. Then type the 6-digit code it shows."
        size="md"
        footer={
          <>
            <Button variant="secondary" onClick={close} disabled={busy}>
              Cancel
            </Button>
            <Button type="submit" form="tfa-finish" loading={busy}>
              Turn on
            </Button>
          </>
        }
      >
        <form id="tfa-finish" onSubmit={finishSetup} noValidate className="d-flex flex-column gap-3">
          <div className="d-flex flex-column align-items-center gap-2">
            {otpauth && <QrCodeSvg value={otpauth} size={176} label="Two-step verification QR code" />}
            {setup?.secret && (
              <div className="text-center" style={{ fontSize: "0.8rem", color: "var(--text-secondary)" }}>
                Cannot scan? Type this key into your app:
                <code className="d-block mt-1 user-select-all text-break fw-semibold" style={{ color: "var(--text-primary)" }}>
                  {setup.secret}
                </code>
              </div>
            )}
          </div>
          {codeField}
          {errorBox}
        </form>
      </Modal>

      <Modal
        open={flow === "regen"}
        onClose={close}
        title="Make new recovery codes"
        description="Your old codes will stop working."
        size="sm"
        footer={
          <>
            <Button variant="secondary" onClick={close} disabled={busy}>
              Cancel
            </Button>
            <Button type="submit" form="tfa-regen" loading={busy}>
              Make new codes
            </Button>
          </>
        }
      >
        <form id="tfa-regen" onSubmit={regenerate} noValidate className="d-flex flex-column gap-3">
          {passwordField}
          {codeField}
          {errorBox}
        </form>
      </Modal>

      <Modal
        open={flow === "off"}
        onClose={close}
        title="Turn off two-step verification?"
        description="Anyone with your password will be able to sign in. You can turn it on again later."
        size="sm"
        footer={
          <>
            <Button variant="secondary" onClick={close} disabled={busy}>
              Keep it on
            </Button>
            <Button type="submit" form="tfa-off" variant="danger" loading={busy}>
              Turn off
            </Button>
          </>
        }
      >
        <form id="tfa-off" onSubmit={turnOff} noValidate className="d-flex flex-column gap-3">
          {passwordField}
          {codeField}
          {errorBox}
        </form>
      </Modal>

      <SecretDialog
        open={Boolean(codes)}
        title="Save your recovery codes"
        subtitle="If you lose your phone, each code lets you in once."
        codes={codes ?? undefined}
        note="These are shown only once. Save them now, in a password manager or on paper."
        onClose={() => setCodes(null)}
      />
    </>
  );
}
