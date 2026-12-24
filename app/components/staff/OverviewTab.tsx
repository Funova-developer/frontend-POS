"use client";

import { useState } from "react";
import { FaLockOpen, FaShieldAlt, FaUser, FaUserCheck, FaUserSlash } from "react-icons/fa";
import { useRouter } from "next/navigation";
import { useToast } from "../../context/ToastContext";
import { OffboardingPreview } from "../../lib/api/types";
import { usersApi } from "../../lib/api/usersApi";
import { ApiError } from "../../lib/apiClient";
import { useAction } from "../../lib/useAction";
import Button from "../ui/Button";
import ConfirmDialog from "../ui/ConfirmDialog";
import FormField from "../ui/FormField";
import SecretDialog from "../ui/SecretDialog";
import OffboardingSummary from "../OffboardingSummary";
import { fullDate, SectionCard, timeAgo } from "../profile/shared";
import type { StaffCtx } from "./shared";

function Fact({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="pos-surface-muted p-3 rounded-3 h-100">
      <div style={{ fontSize: "0.74rem", color: "var(--text-secondary)" }} className="mb-1">{label}</div>
      <div className="fw-semibold text-break" style={{ fontSize: "0.88rem" }}>{children}</div>
    </div>
  );
}

export default function OverviewTab({ ctx }: { ctx: StaffCtx }) {
  const { user, canEdit, reload } = ctx;
  const toast = useToast();
  const router = useRouter();
  const { run } = useAction();
  const [name, setName] = useState(user.name);
  const [phone, setPhone] = useState(user.phone || "");
  const [preview, setPreview] = useState<OffboardingPreview | null>(null);
  const [confirm, setConfirm] = useState<null | "disable" | "archive" | "restore">(null);
  const [confirmError, setConfirmError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [pin, setPin] = useState<string | null>(null);
  const dirty = name.trim() !== user.name || phone.trim() !== (user.phone || "");

  const confirmCopy = {
    disable: { title: "Disable this person?", description: `${user.name} is signed out now and cannot sign in until you enable them again. Their records are kept.`, label: "Disable", danger: false },
    archive: { title: "Archive this staff member?", description: `${user.name} is removed from the active team and can no longer sign in. You can restore them later.`, label: "Archive", danger: true },
    restore: { title: "Restore this staff member?", description: `${user.name} will be able to sign in again. A new counter PIN is created for them.`, label: "Restore", danger: false },
  } as const;

  const submit = async (data: { password?: string; reason?: string }) => {
    if (!confirm) return;
    setBusy(true);
    setConfirmError(null);
    try {
      if (confirm === "disable") await usersApi.disableUser(user.id, data.reason);
      if (confirm === "archive") await usersApi.archiveUser(user.id, { password: data.password || "" });
      if (confirm === "restore") {
        const res = await usersApi.restoreUser(user.id, { password: data.password || "", give_pin: true });
        const p = (res as { temporary_pin?: string } | undefined)?.temporary_pin;
        if (p) setPin(p);
      }
      toast.success(confirm === "disable" ? "Disabled." : confirm === "archive" ? "Archived." : "Restored.");
      setConfirm(null);
      setPreview(null);
      await reload();
    } catch (err) {
      setConfirmError(err instanceof ApiError ? err.message : "Something went wrong. Please try again.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="d-flex flex-column gap-0">
      <SecretDialog open={Boolean(pin)} title={`Counter PIN for ${user.name}`} subtitle="Share this one-time PIN privately." secretLabel="One-time counter PIN" secretValue={pin || ""} onClose={() => setPin(null)} />
      {confirm && (
        <ConfirmDialog
          open
          title={confirmCopy[confirm].title}
          description={confirmCopy[confirm].description}
          confirmLabel={confirmCopy[confirm].label}
          danger={confirmCopy[confirm].danger}
          requireReason={confirm === "disable"}
          reasonLabel="Why are you disabling this account?"
          reasonSuggestions={["Left the job", "On leave", "Security concern", "Role changed"]}
          requirePassword={confirm !== "disable"}
          passwordLabel="Your password"
          error={confirmError}
          submitting={busy}
          onCancel={() => { setConfirm(null); setConfirmError(null); }}
          onConfirm={submit}
        />
      )}

      <SectionCard title="Details" description="How to reach this person." icon={<FaUser size={14} />}>
        {canEdit ? (
          <form
            className="row g-3 align-items-end"
            onSubmit={(e) => {
              e.preventDefault();
              void run(() => usersApi.updateUser(user.id, { name: name.trim(), phone: phone.trim() || undefined }), { success: "Saved.", onSuccess: reload });
            }}
          >
            <div className="col-md-5">
              <FormField label="Full name">{(p) => <input {...p} className="fv-input" value={name} onChange={(e) => setName(e.target.value)} />}</FormField>
            </div>
            <div className="col-md-4">
              <FormField label="Phone" optional>{(p) => <input {...p} type="tel" className="fv-input" value={phone} onChange={(e) => setPhone(e.target.value)} />}</FormField>
            </div>
            <div className="col-md-3">
              <Button type="submit" className="w-100" disabled={!dirty || name.trim().length < 2}>Save changes</Button>
            </div>
          </form>
        ) : (
          <div className="row g-3">
            <div className="col-12 col-sm-6"><Fact label="Full name">{user.name}</Fact></div>
            <div className="col-12 col-sm-6"><Fact label="Phone">{user.phone || "None"}</Fact></div>
          </div>
        )}
        <div className="row g-3 mt-2 pt-3 border-top" style={{ borderColor: "var(--border-color)" }}>
          <div className="col-12 col-md-4"><Fact label="Email">{user.email || "No email (counter PIN only)"}</Fact></div>
          <div className="col-12 col-sm-6 col-md-4"><Fact label="Added">{user.created_at ? fullDate(user.created_at) : "—"}</Fact></div>
          <div className="col-12 col-sm-6 col-md-4"><Fact label="Last sign-in">{user.last_login_at ? timeAgo(user.last_login_at) : "Never signed in"}</Fact></div>
        </div>
      </SectionCard>

      {canEdit && (
        <SectionCard title="Account status" description="Pause the account, or take the person off the team." icon={<FaShieldAlt size={14} />}>
          <div className="d-flex flex-wrap gap-2">
            {user.status === "disabled" && (
              <Button variant="success" size="sm" leftIcon={<FaUserCheck size={12} />} onClick={() => void run(() => usersApi.enableUser(user.id), { success: "Enabled.", onSuccess: reload })}>Enable</Button>
            )}
            {user.status === "active" && (
              <Button variant="warning-soft" size="sm" leftIcon={<FaUserSlash size={12} />} onClick={() => setConfirm("disable")}>Disable</Button>
            )}
            {user.status === "locked" && (
              <Button variant="warning" size="sm" leftIcon={<FaLockOpen size={12} />} onClick={() => void run(() => usersApi.unlockUser(user.id), { success: "Unlocked.", onSuccess: reload })}>Unlock</Button>
            )}
            {user.status !== "archived" && (
              <Button variant="secondary" size="sm" aria-expanded={Boolean(preview)} onClick={() => (preview ? setPreview(null) : void run(async () => setPreview(await usersApi.getOffboarding(user.id)), {}))}>
                {preview ? "Hide what changes" : "What changes if archived?"}
              </Button>
            )}
          </div>
          {preview && <div className="mt-3"><OffboardingSummary preview={preview} /></div>}
          <div className="pos-surface-muted p-3 d-flex flex-wrap align-items-center justify-content-between gap-2 mt-3">
            <div style={{ fontSize: "0.82rem" }}>
              <div className="fw-semibold">{user.status === "archived" ? "Restore this person" : "Remove from the team"}</div>
              <div style={{ color: "var(--text-secondary)" }}>
                {user.status === "archived" ? "They will be able to sign in again after you confirm." : "They can no longer sign in. Their past work and records are kept."}
              </div>
            </div>
            {user.status === "archived" ? (
              <Button variant="success" size="sm" onClick={() => setConfirm("restore")}>Restore</Button>
            ) : (
              <Button variant="danger-soft" size="sm" onClick={() => setConfirm("archive")}>Archive</Button>
            )}
          </div>
        </SectionCard>
      )}
      {!canEdit && !ctx.isSelf && (
        <div style={{ fontSize: "0.8rem", color: "var(--text-secondary)" }}>
          Need a change? Ask someone with more access, or <button type="button" className="btn btn-link p-0 align-baseline" style={{ fontSize: "inherit" }} onClick={() => router.push("/staff")}>go back to the list</button>.
        </div>
      )}
    </div>
  );
}
