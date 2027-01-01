"use client";

import { useCallback, useEffect, useState } from "react";
import { FaCheckCircle, FaEnvelope, FaExclamationCircle, FaKey, FaLock, FaMobileAlt, FaShieldAlt, FaThLarge } from "react-icons/fa";
import { useAuth } from "../../context/AuthContext";
import { PendingEmailChange } from "../../lib/api/types";
import { orgApi } from "../../lib/api/orgApi";
import { usersApi } from "../../lib/api/usersApi";
import { ApiError } from "../../lib/apiClient";
import { useAction } from "../../lib/useAction";
import Button from "../ui/Button";
import ConfirmDialog from "../ui/ConfirmDialog";
import FormField from "../ui/FormField";
import Modal from "../ui/Modal";
import RequireTwoStepModal from "../ui/RequireTwoStepModal";
import SecretDialog from "../ui/SecretDialog";
import StatusChip from "../ui/StatusChip";
import PasswordInput from "../PasswordInput";
import { SpCard, SpRow, SpStat } from "./parts";
import { protectionScore } from "../../lib/staffAttendance";
import type { StaffCtx } from "./shared";

function requirementText(r: NonNullable<StaffCtx["user"]["two_step"]>): string {
  const parts: string[] = [];
  if (r.by_group) parts.push("the business rule covers their kind of role");
  if (r.by_person) parts.push(r.by_person.grace_days === 0 ? "an owner required it for them personally, right away" : `an owner required it for them personally, ${r.by_person.grace_days} days to set up`);
  for (const x of r.by_roles) parts.push(`an owner required it for the role ${x.role_name}`);
  if (!parts.length) return "Nothing asks them to use it. You can require it for this person, with a deadline.";
  const first = parts[0].charAt(0).toUpperCase() + parts[0].slice(1);
  return [first, ...parts.slice(1)].join("; ") + ".";
}

export default function SecurityTab({ ctx }: { ctx: StaffCtx }) {
  const { user, canEdit, reload } = ctx;
  const { hasPerm } = useAuth();
  const { run } = useAction();
  const [secret, setSecret] = useState<{ title: string; subtitle: string; label: string; value: string } | null>(null);
  const [pending, setPending] = useState<PendingEmailChange | null>(null);
  const [emailOpen, setEmailOpen] = useState(false);
  const [newEmail, setNewEmail] = useState("");
  const [pw, setPw] = useState("");
  const [emailError, setEmailError] = useState<string | null>(null);
  const [emailBusy, setEmailBusy] = useState(false);
  const [resetMfa, setResetMfa] = useState(false);
  const [mfaError, setMfaError] = useState<string | null>(null);
  const [mfaBusy, setMfaBusy] = useState(false);
  const twoStepOn = Boolean(user.mfa_enabled || user.mfa?.enabled);
  const req = user.two_step ?? null;
  const canRequire = canEdit && hasPerm("mfa.policy.manage");
  const [reqOpen, setReqOpen] = useState(false);
  const [reqBusy, setReqBusy] = useState(false);
  const [reqError, setReqError] = useState<string | null>(null);
  const saveRequirement = async (days: number | null) => {
    setReqBusy(true);
    setReqError(null);
    try {
      await orgApi.setUserMfaRequirement(user.id, days);
      setReqOpen(false);
      await reload();
    } catch (err) {
      setReqError(err instanceof ApiError ? err.message : "Could not save this.");
    } finally {
      setReqBusy(false);
    }
  };

  const loadPending = useCallback(async () => {
    if (!canEdit) return;
    try {
      setPending(await usersApi.getUserEmailChange(user.id));
    } catch {
      /* the card still works without it */
    }
  }, [user.id, canEdit]);
  useEffect(() => {
    const t = setTimeout(() => void loadPending(), 0);
    return () => clearTimeout(t);
  }, [loadPending]);

  const prot = protectionScore(user);
  const Row = SpRow;
  const twoTone = twoStepOn ? "good" : req?.required ? "warn" : "off";
  const twoStateChip = <StatusChip tone={twoStepOn ? "success" : req?.required ? "warning" : "neutral"}>{twoStepOn ? "On" : req?.required ? "Required, not set up" : "Off"}</StatusChip>;

  return (
    <div className="sp-stack">
      <SecretDialog open={Boolean(secret)} title={secret?.title || ""} subtitle={secret?.subtitle} secretLabel={secret?.label || "Secret"} secretValue={secret?.value || ""} onClose={() => setSecret(null)} />

      <div className="sp-stats">
        <SpStat icon={<FaShieldAlt size={15} />} label="Protection" value={`${prot.score}%`} sub={prot.todo.length ? `${prot.todo.length} to do` : "All set"} color={prot.score >= 100 ? "#16a34a" : prot.score >= 60 ? "#d97706" : "#dc2626"} />
        <SpStat icon={user.email ? <FaEnvelope size={15} /> : <FaThLarge size={15} />} label="Signs in with" value={user.email && user.has_pin ? "Email + PIN" : user.email ? "Email" : "Counter PIN"} color="#2563eb" />
        <SpStat icon={<FaMobileAlt size={15} />} label="Two-step" value={twoStepOn ? "On" : req?.required ? "Due" : "Off"} sub={twoStepOn ? "Authenticator app" : req?.required ? "Required, not set up" : "Not required"} color={twoStepOn ? "#16a34a" : req?.required ? "#d97706" : "#94a3b8"} />
        <SpStat icon={<FaLock size={15} />} label="Password" value={user.email ? "Set" : "None"} sub={user.email ? undefined : "PIN only"} color="#7c3aed" />
      </div>

      <div className="sp-two">
        <div className="sp-stack">
          <SpCard icon={<FaKey size={15} />} title="Password and counter PIN" description="How this person proves who they are.">
            <Row icon={<FaLock size={14} />} tone={user.email ? "good" : "off"} title="Password" text={user.email ? "Set a temporary password to share privately, or email a link so they choose their own." : "This person has no email, so they sign in with a counter PIN only."}>
              {canEdit && user.email && (
                <>
                  <Button variant="secondary" size="sm" leftIcon={<FaKey size={11} />} onClick={() => void run(async () => {
                    const res = await usersApi.setTemporaryPassword(user.id);
                    if (res.temporary_password) setSecret({ title: `Temporary password for ${user.name}`, subtitle: "Share it privately. They must choose a new password when they sign in.", label: "Temporary password", value: res.temporary_password });
                  }, {})}>Set temporary password</Button>
                  <Button variant="secondary" size="sm" leftIcon={<FaEnvelope size={11} />} onClick={() => void run(() => usersApi.sendPasswordResetLink(user.id), { success: "Reset link sent by email." })}>Email reset link</Button>
                </>
              )}
            </Row>
            <Row icon={<FaThLarge size={14} />} tone={user.has_pin ? "good" : "warn"} title="Counter PIN" state={user.has_pin ? <StatusChip tone="success" dot={false}>Set</StatusChip> : <StatusChip tone="warning" dot={false}>Not set</StatusChip>} text={user.has_pin ? "This person has a counter PIN." : "No counter PIN yet. Resetting creates a one-time PIN to share privately; they choose their own at first sign-in."}>
              {canEdit && hasPerm("user.pin.manage") && (
                <Button variant="secondary" size="sm" onClick={() => void run(async () => {
                  const res = await usersApi.resetUserPin(user.id);
                  if (res.pin) setSecret({ title: `New counter PIN for ${user.name}`, subtitle: "Share this one-time PIN privately. They set their own PIN at first sign-in.", label: "One-time counter PIN", value: res.pin });
                  await reload();
                }, {})}>{user.has_pin ? "Reset counter PIN" : "Create counter PIN"}</Button>
              )}
            </Row>
          </SpCard>

          <SpCard
            icon={<FaShieldAlt size={15} />}
            title="Two-step sign-in"
            description="A code from an authenticator app, asked after the password."
            action={twoStateChip}
            tone={twoStepOn ? "good" : req?.required ? "warn" : undefined}
          >
            <Row
              icon={<FaMobileAlt size={14} />}
              tone={twoTone}
              title={twoStepOn ? "Two-step is on" : "Two-step is off"}
              text={twoStepOn ? "If they lose their phone, reset it: they sign in with their password and set it up again. All their devices are signed out." : "They sign in with a password only. They can turn two-step on themselves in My profile."}
            >
              {canEdit && twoStepOn && hasPerm("user.mfa.reset") && (
                <Button variant="danger-soft" size="sm" leftIcon={<FaShieldAlt size={11} />} onClick={() => setResetMfa(true)}>Reset two-step</Button>
              )}
            </Row>
            {canEdit && twoStepOn && !hasPerm("user.mfa.reset") && (
              <div className="sp-muted mt-2">Only an owner can reset two-step sign-in.</div>
            )}
            {req && (req.required || canRequire) && (
              <Row
                icon={req.required ? <FaExclamationCircle size={14} /> : <FaCheckCircle size={14} />}
                tone={req.required ? "warn" : "off"}
                title={req.required ? "Two-step is required for them" : "Two-step is not required"}
                text={requirementText(req)}
              >
                {canRequire && !req.by_group && (
                  <Button variant={req.by_person ? "secondary" : "primary"} size="sm" onClick={() => { setReqError(null); setReqOpen(true); }}>
                    {req.by_person ? "Change" : "Require two-step"}
                  </Button>
                )}
              </Row>
            )}
            {req?.required && !twoStepOn && req.setup_deadline && (
              <div className={`fv-notice ${req.overdue ? "fv-notice-warn" : ""} mt-3`}>
                {req.overdue
                  ? "Their time is over. At the next sign-in they can only set up two-step, nothing else."
                  : `They must set it up by ${new Date(req.setup_deadline).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" })}.`}
              </div>
            )}
            {canEdit && !hasPerm("mfa.policy.manage") && (
              <div className="sp-muted mt-2">Only an owner can require two-step sign-in.</div>
            )}
          </SpCard>
        </div>

        <div className="sp-side">
          <SpCard icon={<FaEnvelope size={15} />} title="Email address" description="Where sign-in links and security notices go.">
            <Row title={user.email || "No email on this account"} tone={user.email ? "good" : "off"} text={pending?.new_email ? `Waiting for confirmation: ${pending.new_email}` : user.email ? "A change is only made after the new address confirms it." : "Add one if they will sign in on the website."}>
              {canEdit && !pending?.new_email && <Button variant="secondary" size="sm" onClick={() => setEmailOpen(true)}>{user.email ? "Change email" : "Add email"}</Button>}
              {canEdit && pending?.new_email && (
                <Button variant="danger-soft" size="sm" onClick={() => void run(async () => { await usersApi.cancelUserEmailChange(user.id); setPending(null); }, { success: "Email change cancelled." })}>Cancel request</Button>
              )}
            </Row>
          </SpCard>
          <SpCard icon={<FaCheckCircle size={15} />} title="Checklist" description="What keeps this account safe.">
            <ul className="sp-checks">
              {prot.done.map((d) => <li key={d} className="ok"><FaCheckCircle size={13} aria-hidden /> {d}</li>)}
              {prot.todo.map((d) => <li key={d} className="todo"><FaExclamationCircle size={13} aria-hidden /> {d} is missing</li>)}
            </ul>
          </SpCard>
        </div>
      </div>

      {reqOpen && (
        <RequireTwoStepModal
          open
          who="person"
          subjectLabel={user.name}
          current={req?.by_person?.grace_days ?? null}
          submitting={reqBusy}
          error={reqError}
          onClose={() => setReqOpen(false)}
          onSave={(days) => void saveRequirement(days)}
          onRemove={() => void saveRequirement(null)}
        />
      )}
      {resetMfa && (
        <ConfirmDialog
          open
          title="Reset two-step sign-in?"
          description={`${user.name}'s authenticator app stops working and they must set it up again at next sign-in. They are signed out everywhere.`}
          confirmLabel="Reset"
          danger
          requirePassword
          passwordLabel="Your password"
          error={mfaError}
          submitting={mfaBusy}
          onCancel={() => { setResetMfa(false); setMfaError(null); }}
          onConfirm={async (d) => {
            setMfaBusy(true);
            setMfaError(null);
            try {
              await usersApi.resetUser2fa(user.id, d.password || "");
              setResetMfa(false);
              await reload();
            } catch (err) {
              setMfaError(err instanceof ApiError ? err.message : "Could not reset it.");
            } finally {
              setMfaBusy(false);
            }
          }}
        />
      )}

      <Modal
        open={emailOpen}
        onClose={() => setEmailOpen(false)}
        title={user.email ? "Change email" : "Add email"}
        icon={<FaEnvelope size={15} />}
        description="We send a confirmation to the new address. Nothing changes until they confirm."
        size="sm"
        footer={
          <>
            <Button variant="secondary" onClick={() => setEmailOpen(false)}>Cancel</Button>
            <Button
              disabled={!newEmail || !pw || emailBusy}
              onClick={async () => {
                setEmailBusy(true);
                setEmailError(null);
                try {
                  setPending(await usersApi.requestUserEmailChange(user.id, { new_email: newEmail.trim(), password: pw }));
                  setEmailOpen(false);
                  setNewEmail("");
                  setPw("");
                } catch (err) {
                  setEmailError(err instanceof ApiError ? err.message : "Could not send the confirmation.");
                } finally {
                  setEmailBusy(false);
                }
              }}
            >
              Send confirmation
            </Button>
          </>
        }
      >
        <div className="d-flex flex-column gap-3">
          {emailError && <div className="alert alert-danger py-2 mb-0" role="alert" style={{ fontSize: "0.84rem" }}>{emailError}</div>}
          <FormField label="New email" required>{(p) => <input {...p} type="email" className="fv-input" value={newEmail} onChange={(e) => setNewEmail(e.target.value)} />}</FormField>
          <FormField label="Your password" required hint="We ask for it to make sure it is really you.">{(p) => <PasswordInput {...p} value={pw} onChange={(e) => setPw(e.target.value)} />}</FormField>
        </div>
      </Modal>
    </div>
  );
}
