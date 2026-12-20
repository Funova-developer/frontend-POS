"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { FaLock, FaShieldAlt } from "react-icons/fa";
import { useAuth } from "../../context/AuthContext";
import { useToast } from "../../context/ToastContext";
import { orgApi } from "../../lib/api/orgApi";
import type { MfaPolicyResponse, MfaPolicyRule, MfaRequirements } from "../../lib/api/types";
import { ApiError } from "../../lib/apiClient";
import Button from "../ui/Button";
import RequireTwoStepModal from "../ui/RequireTwoStepModal";
import Select from "../ui/Select";
import StatusChip from "../ui/StatusChip";

const LEVEL_TEXT: Record<string, { label: string; text: string }> = {
  none: { label: "Nobody by default", text: "Two-step is a personal choice, unless you require it below for a role or a person." },
  owners: { label: "Owners", text: "Owners of the business must use it." },
  management: { label: "Owners and managers", text: "Owners and everybody who manages a property or outlet." },
  back_office: { label: "All back-office staff", text: "Everybody who signs in on the website: owners, managers, accountants and auditors. Counter staff who use a PIN only are never asked." },
};

const when = (days: number) => (days === 0 ? "right away" : `${days} day${days === 1 ? "" : "s"}`);
const asRule = (v: MfaPolicyRule | string | undefined): MfaPolicyRule => (v && typeof v === "object" ? v : {});

/** Who must use two-step sign-in: the group rule, then single roles, then single people. Owners edit; others look. */
export default function TwoStepRules() {
  const { hasPerm } = useAuth();
  const toast = useToast();
  const canEdit = hasPerm("mfa.policy.manage");

  const [policy, setPolicy] = useState<MfaPolicyResponse | null>(null);
  const [reqs, setReqs] = useState<MfaRequirements | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [level, setLevel] = useState("owners");
  const [graceDays, setGraceDays] = useState("7");
  const [saving, setSaving] = useState(false);
  const [roleEdit, setRoleEdit] = useState<MfaRequirements["roles"][number] | null>(null);
  const [busy, setBusy] = useState(false);
  const [modalError, setModalError] = useState<string | null>(null);

  const apply = useCallback((p: MfaPolicyResponse, r: MfaRequirements) => {
    setPolicy(p);
    setReqs(r);
    const eff = asRule(p.effective);
    if (eff.required_for) setLevel(eff.required_for);
    if (eff.grace_days != null) setGraceDays(String(eff.grace_days));
    setLoadError(null);
  }, []);
  const fail = (err: unknown) => setLoadError(err instanceof ApiError ? err.message : "Could not load the two-step rules.");
  const load = useCallback(() => Promise.all([orgApi.getMfaPolicy(), orgApi.getMfaRequirements()]).then(([p, r]) => apply(p, r)), [apply]);
  useEffect(() => {
    let live = true;
    Promise.all([orgApi.getMfaPolicy(), orgApi.getMfaRequirements()])
      .then(([p, r]) => { if (live) apply(p, r); })
      .catch((err) => { if (live) fail(err); });
    return () => { live = false; };
  }, [apply]);

  const levels = useMemo(
    () => (policy?.levels ?? ["none", "owners", "management", "back_office"]).map((l) => (typeof l === "string" ? l : l.level)),
    [policy],
  );
  const floor = asRule(policy?.floor);
  const editable = canEdit && policy?.owner_can_edit !== false;
  const coverage = policy?.coverage ?? [];
  const covered = coverage.filter((c) => c.covered);
  const missing = covered.filter((c) => !c.mfa_enabled);
  const rolesMissing = (reqs?.roles ?? []).reduce((n, r) => n + (r.grace_days != null ? r.without_two_step : 0), 0);

  const saveGroup = async () => {
    const days = Number(graceDays);
    if (!Number.isInteger(days) || days < 0 || days > 30) { toast.error("Days must be between 0 and 30."); return; }
    setSaving(true);
    try {
      await orgApi.updateMfaPolicy({ required_for: level, grace_days: days });
      toast.success("Rule saved");
      await load();
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : "Could not save the rule.");
    } finally {
      setSaving(false);
    }
  };

  const saveRole = async (days: number | null) => {
    if (!roleEdit) return;
    setBusy(true);
    setModalError(null);
    try {
      setReqs(await orgApi.setRoleMfaRequirement(roleEdit.role_id, days));
      toast.success(days == null ? `Two-step is no longer required for ${roleEdit.name}` : `Two-step is now required for ${roleEdit.name}`);
      setRoleEdit(null);
    } catch (err) {
      setModalError(err instanceof ApiError ? err.message : "Could not save this.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <section className="pos-surface p-4 p-lg-4" aria-labelledby="two-step-rules-title">
      <div className="d-flex flex-wrap align-items-start justify-content-between gap-3 mb-3">
        <div className="d-flex align-items-start gap-3">
          <div className="fv-icon-tile"><FaShieldAlt size={16} /></div>
          <div>
            <h2 id="two-step-rules-title" className="h5 fw-bold mb-1">Two-step sign-in</h2>
            <p className="mb-0" style={{ fontSize: "0.86rem", color: "var(--text-secondary)", maxWidth: 640 }}>
              Choose who must confirm their sign-in with a code from an authenticator app. Give people time to set it up; after the time is over they can only set it up.
            </p>
          </div>
        </div>
        {coverage.length > 0 && (
          <div className="text-end" style={{ fontSize: "0.82rem" }}>
            <div className="fw-semibold">{covered.length - missing.length} of {covered.length} covered people have it on</div>
            {rolesMissing > 0 && <div style={{ color: "var(--text-secondary)" }}>{rolesMissing} more still to set it up for required roles</div>}
          </div>
        )}
      </div>

      {loadError && <div className="alert alert-danger py-2 px-3 small" role="alert">{loadError}</div>}
      {!canEdit && !loadError && (
        <div className="fv-notice mb-3 d-flex align-items-center gap-2"><FaLock size={12} /> Only an owner can change these rules. You can see them.</div>
      )}
      {canEdit && policy?.owner_can_edit === false && (
        <div className="fv-notice mb-3 d-flex align-items-center gap-2"><FaLock size={12} /> The platform team set this rule for your business. You can add more people, not remove its people.</div>
      )}

      {/* 1. The group rule */}
      <div className="fv-block">
        <div className="fv-section-title mb-2">1 · Everybody in a group</div>
        <div className="row g-3 align-items-end">
          <div className="col-12 col-md-5">
            <label className="form-label small fw-semibold" htmlFor="mfa-level">Who must use it</label>
            <Select id="mfa-level" aria-label="Who must use two-step" value={level} disabled={!editable} onChange={(e) => setLevel(e.target.value)} className="w-100">
              {levels.map((l) => (
                <option key={l} value={l} disabled={floor.required_for != null && levels.indexOf(l) < levels.indexOf(floor.required_for)}>
                  {LEVEL_TEXT[l]?.label ?? l}
                </option>
              ))}
            </Select>
          </div>
          <div className="col-6 col-md-3">
            <label className="form-label small fw-semibold" htmlFor="mfa-days">Time to set it up</label>
            <div className="input-group">
              <input id="mfa-days" type="number" min={0} max={30} className="pos-input form-control px-3 py-2" disabled={!editable} value={graceDays} onChange={(e) => setGraceDays(e.target.value)} />
              <span className="input-group-text">days</span>
            </div>
          </div>
          <div className="col-6 col-md-4">
            <Button onClick={() => void saveGroup()} loading={saving} disabled={!editable} className="w-100">Save rule</Button>
          </div>
        </div>
        <div className="fv-hint mt-2">{LEVEL_TEXT[level]?.text}{floor.required_for && floor.required_for !== "none" ? ` The platform requires at least “${LEVEL_TEXT[floor.required_for]?.label ?? floor.required_for}”.` : ""}</div>
      </div>

      {/* 2. Roles */}
      <div className="fv-block mt-4">
        <div className="fv-section-title mb-2">2 · One role</div>
        <div className="table-responsive">
          <table className="table align-middle mb-0 fv-table">
            <thead>
              <tr><th>Role</th><th className="text-end">People</th><th className="text-end">Not set up</th><th>Two-step</th><th /></tr>
            </thead>
            <tbody>
              {(reqs?.roles ?? []).filter((r) => r.people > 0 || r.grace_days != null).map((r) => (
                <tr key={r.role_id}>
                  <td className="fw-semibold">{r.name}</td>
                  <td className="text-end">{r.people}</td>
                  <td className="text-end">{r.grace_days != null ? r.without_two_step : <span className="text-secondary">–</span>}</td>
                  <td>{r.grace_days != null ? <StatusChip tone="success">Required · {when(r.grace_days)}</StatusChip> : <span className="text-secondary small">Not required</span>}</td>
                  <td className="text-end">
                    {canEdit && <Button size="sm" variant={r.grace_days != null ? "secondary" : "soft"} onClick={() => { setModalError(null); setRoleEdit(r); }}>{r.grace_days != null ? "Change" : "Require"}</Button>}
                  </td>
                </tr>
              ))}
              {reqs && reqs.roles.filter((r) => r.people > 0 || r.grace_days != null).length === 0 && (
                <tr><td colSpan={5} className="text-secondary small py-3">Nobody has a role yet.</td></tr>
              )}
            </tbody>
          </table>
        </div>
        <div className="fv-hint mt-2">When somebody gets a role that is required, they get their own time from that day. When their role changes, what applies to them changes at once.</div>
      </div>

      {/* 3. People */}
      <div className="fv-block mt-4">
        <div className="fv-section-title mb-2">3 · One person</div>
        {(reqs?.people ?? []).length === 0 ? (
          <div className="fv-hint">Nobody was picked personally. Open a person under <Link href="/staff">Staff</Link>, tab “Sign-in &amp; security”, and choose “Require two-step”.</div>
        ) : (
          <ul className="list-unstyled mb-0">
            {reqs!.people.map((p) => (
              <li key={p.user_id} className="d-flex flex-wrap align-items-center justify-content-between gap-2 py-2 border-bottom" style={{ borderColor: "var(--border-color)" }}>
                <div>
                  <Link href={`/staff/${p.user_id}?tab=security`} className="fw-semibold text-decoration-none">{p.name}</Link>
                  <div className="small text-secondary">{p.email}</div>
                </div>
                {p.mfa_enabled ? <StatusChip tone="success">Has it on</StatusChip> : <StatusChip tone="warning">Required · {when(p.grace_days)}</StatusChip>}
              </li>
            ))}
          </ul>
        )}
      </div>

      {/* Who is still missing */}
      {missing.length > 0 && (
        <div className="fv-block mt-4">
          <div className="fv-section-title mb-2">Still to set up ({missing.length})</div>
          <div className="d-flex flex-wrap gap-2">
            {missing.slice(0, 12).map((m) => (
              <Link key={m.id} href={`/staff/${m.id}?tab=security`} className="fv-chip fv-chip-warning text-decoration-none">
                {m.name}{m.setup_deadline ? ` · by ${new Date(m.setup_deadline).toLocaleDateString("en-IN", { day: "numeric", month: "short" })}` : ""}
              </Link>
            ))}
            {missing.length > 12 && <span className="small text-secondary align-self-center">and {missing.length - 12} more</span>}
          </div>
        </div>
      )}

      {roleEdit && (
        <RequireTwoStepModal
          open
          who="role"
          subjectLabel={`everybody with the role ${roleEdit.name}`}
          current={roleEdit.grace_days}
          submitting={busy}
          error={modalError}
          onClose={() => setRoleEdit(null)}
          onSave={(d) => void saveRole(d)}
          onRemove={() => void saveRole(null)}
        />
      )}
    </section>
  );
}
