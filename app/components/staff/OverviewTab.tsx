"use client";

import { useState } from "react";
import { FaCheckCircle, FaExclamationCircle, FaIdCard, FaLockOpen, FaUserCheck, FaUserCog, FaUserSlash } from "react-icons/fa";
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
import { protectionScore } from "../../lib/staffAttendance";
import { placeLabel } from "../../lib/staffText";

function Fact({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div>
      <div style={{ fontSize: "0.74rem", color: "var(--text-secondary)" }}>{label}</div>
      <div className="fw-semibold" style={{ fontSize: "0.88rem" }}>{children}</div>
    </div>
  );
}

export default function OverviewTab({ ctx, onTab }: { ctx: StaffCtx; onTab?: (tab: string) => void }) {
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

  const prot = protectionScore(user);
  const lines = (user.roles?.length ? user.roles : (user.assignments ?? []).filter((a) => a.status !== "ended")) as Array<{ role_name?: string; scope_type?: string; scope_name?: string | null; ends_at?: string | null }>;

  return (
    <div className="sp-two">
      <div className="d-flex flex-column gap-0 sp-main">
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

      <SectionCard title="Details" description="How to reach this person." icon={<FaIdCard size={15} />}>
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
          <div className="d-flex flex-wrap gap-5">
            <Fact label="Full name">{user.name}</Fact>
            <Fact label="Phone">{user.phone || "None"}</Fact>
          </div>
        )}
        <div className="d-flex flex-wrap gap-5 mt-4 pt-3 border-top" style={{ borderColor: "var(--border-color)" }}>
          <Fact label="Email">{user.email || "No email (counter PIN only)"}</Fact>
          <Fact label="Added">{user.created_at ? fullDate(user.created_at) : "—"}</Fact>
          <Fact label="Last sign-in">{user.last_login_at ? timeAgo(user.last_login_at) : "Never signed in"}</Fact>
        </div>
      </SectionCard>

      {canEdit && (
        <SectionCard title="Account status" description="Pause the account, or take the person off the team." icon={<FaUserCog size={15} />}>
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

      <aside className="sp-side" aria-label="At a glance">
        <section className="sp-card">
          <header className="sp-card-head"><h3>Roles and places</h3>{onTab && <button type="button" className="sp-linkbtn" onClick={() => onTab("access")}>Manage</button>}</header>
          {lines.length === 0 ? (
            <div className="sp-muted">No role yet. Give one on the Access tab.</div>
          ) : (
            <ul className="sp-rolelist">
              {lines.map((l, i) => (
                <li key={i}>
                  <strong>{l.role_name}</strong>
                  <span>{placeLabel({ roles: [{ role_name: l.role_name ?? "", scope_type: (l.scope_type ?? "outlet") as "tenant" | "property" | "outlet", scope_name: l.scope_name ?? null }] }).full}</span>
                  {l.ends_at && <em>until {fullDate(l.ends_at)}</em>}
                </li>
              ))}
            </ul>
          )}
        </section>
        <section className="sp-card">
          <header className="sp-card-head"><h3>Protection</h3>{onTab && <button type="button" className="sp-linkbtn" onClick={() => onTab("security")}>Open</button>}</header>
          <div className="sp-meter" aria-hidden><i style={{ width: `${prot.score}%` }} /></div>
          <ul className="sp-checks">
            {prot.done.map((d) => <li key={d} className="ok"><FaCheckCircle size={13} aria-hidden /> {d}</li>)}
            {prot.todo.map((d) => <li key={d} className="todo"><FaExclamationCircle size={13} aria-hidden /> {d} is missing</li>)}
          </ul>
        </section>
      </aside>
    </div>
  );
}
