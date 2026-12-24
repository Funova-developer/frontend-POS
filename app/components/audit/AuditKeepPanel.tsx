"use client";

import { useCallback, useEffect, useState } from "react";
import { FaCheckCircle, FaDownload, FaExclamationTriangle, FaLock, FaShieldAlt } from "react-icons/fa";
import { useAuth } from "../../context/AuthContext";
import { useToast } from "../../context/ToastContext";
import { ApiError } from "../../lib/apiClient";
import { formatDateTime } from "../../lib/format";
import { orgApi } from "../../lib/api/orgApi";
import { AuditPolicyView, AuditRule, AuditSegment, AuditSegmentCheck } from "../../lib/api/types";
import Button from "../ui/Button";
import ConfirmDialog from "../ui/ConfirmDialog";
import StatusChip from "../ui/StatusChip";
import { EmptyState, ErrorState, LoadingState } from "../ui/StateBoxes";
import { keepRuleText } from "./AuditLogPanel";

const MODE_TITLE: Record<AuditRule["mode"], string> = {
  keep: "Keep everything",
  archive: "Archive old entries",
  purge: "Delete old entries",
};
const MODE_HINT: Record<AuditRule["mode"], string> = {
  keep: "Nothing is ever moved or removed. The log only grows.",
  archive: "Old entries are sealed into a signed archive file you can still download and check. Recommended.",
  purge: "Old entries are deleted for good. Only a signed proof that they existed is kept.",
};
const STATE_TONE: Record<string, "success" | "info" | "warning" | "danger" | "neutral"> = {
  sealed: "success",
  active: "success",
  expired: "neutral",
  broken: "danger",
};

const sizeText = (b: number | null) => (b == null ? "-" : b < 1024 * 1024 ? `${Math.max(1, Math.round(b / 1024))} KB` : `${(b / 1024 / 1024).toFixed(1)} MB`);
const daysWord = (n: number) => (n === 0 ? "for ever" : n % 365 === 0 ? `${n / 365} year${n === 365 ? "" : "s"}` : `${n} days`);

export default function AuditKeepPanel() {
  const { hasPerm } = useAuth();
  const toast = useToast();
  const canEditPerm = hasPerm("audit.policy.manage");

  const [policy, setPolicy] = useState<AuditPolicyView | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [mode, setMode] = useState<AuditRule["mode"]>("archive");
  const [live, setLive] = useState(90);
  const [arch, setArch] = useState(730);
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [confirmPurge, setConfirmPurge] = useState(false);

  const [segments, setSegments] = useState<AuditSegment[]>([]);
  const [segError, setSegError] = useState<string | null>(null);
  const [segLoading, setSegLoading] = useState(true);
  const [checks, setChecks] = useState<Record<string, AuditSegmentCheck | "running">>({});

  const loadPolicy = useCallback(async () => {
    try {
      const p = await orgApi.getAuditPolicy();
      setPolicy(p);
      setError(null);
      setMode(p.effective.mode);
      setLive(p.effective.live_days);
      setArch(p.effective.archive_days);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Could not load the keeping rule.");
    }
  }, []);

  const loadSegments = useCallback(async () => {
    setSegLoading(true);
    try {
      const r = await orgApi.listAuditSegments({ page: 1, limit: 50 });
      setSegments(r.data);
      setSegError(null);
    } catch (err) {
      setSegError(err instanceof ApiError ? err.message : "Could not load the archive files.");
    } finally {
      setSegLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadPolicy();
    void loadSegments();
  }, [loadPolicy, loadSegments]);

  if (error) return <ErrorState message={error} onRetry={() => void loadPolicy()} />;
  if (!policy) return <LoadingState label="Loading..." />;

  const canEdit = canEditPerm && policy.owner_can_edit;
  const r = policy.ranges;
  const dirty = mode !== policy.effective.mode || (mode !== "keep" && live !== policy.effective.live_days) || (mode === "archive" && arch !== policy.effective.archive_days);
  const liveBad = mode !== "keep" && (live < r.live_days.min || live > r.live_days.max);
  const archBad = mode === "archive" && arch !== 0 && (arch < r.archive_days.min || arch > r.archive_days.max);
  const pv = policy.preview;

  const save = async (confirm: boolean) => {
    setSaving(true);
    setSaveError(null);
    try {
      const next = await orgApi.saveAuditPolicy(
        { mode, live_days: mode === "keep" ? null : live, archive_days: mode === "archive" ? arch : null },
        confirm
      );
      setPolicy(next);
      setConfirmPurge(false);
      toast.success("The audit log will be kept this way from now on.", "Rule saved");
      void loadSegments();
    } catch (err) {
      setSaveError(err instanceof ApiError ? err.message : "Could not save the rule.");
    } finally {
      setSaving(false);
    }
  };

  const check = async (id: string) => {
    setChecks((c) => ({ ...c, [id]: "running" }));
    try {
      const res = await orgApi.verifyAuditSegment(id);
      setChecks((c) => ({ ...c, [id]: res }));
    } catch (err) {
      setChecks((c) => {
        const { [id]: _drop, ...rest } = c;
        void _drop;
        return rest;
      });
      toast.error(err instanceof ApiError ? err.message : "The check could not run.", "Check failed");
    }
  };

  const download = async (id: string) => {
    try {
      await orgApi.downloadAuditSegment(id);
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : "The download failed.", "Download failed");
    }
  };

  return (
    <div className="d-flex flex-column gap-3">
      <div className="pos-surface p-3 p-md-4">
        <h2 className="h6 fw-bold mb-1">How long the audit log is kept</h2>
        <p className="small text-secondary mb-3">
          Right now: <strong>{keepRuleText(policy.effective)}</strong>.
        </p>

        {policy.legal_hold && (
          <div className="fv-note mb-3 d-flex gap-2 align-items-start" role="status">
            <FaLock size={13} className="mt-1" />
            <span>A legal hold is on. Nothing is archived or deleted until Funova support lifts it, whatever rule is chosen below.</span>
          </div>
        )}

        <div className="row g-2 mb-3">
          {policy.modes.map((m) => {
            const on = mode === m.mode;
            return (
              <div className="col-12 col-md-4" key={m.mode}>
                <button type="button" className="fv-choice h-100" role="radio" aria-checked={on} disabled={!canEdit}
                  onClick={() => { setMode(m.mode); setSaveError(null); }}>
                  <span className="fv-choice-text">
                    <span className="fv-choice-title">{MODE_TITLE[m.mode]}{policy.effective.mode === m.mode && <StatusChip tone="info" dot={false}>Now</StatusChip>}</span>
                    <span className="small text-secondary">{MODE_HINT[m.mode] ?? m.meaning}</span>
                  </span>
                </button>
              </div>
            );
          })}
        </div>

        {mode !== "keep" && (
          <div className="row g-3 mb-3">
            <div className="col-sm-6">
              <label className="fv-label" htmlFor="aud-live">Searchable for (days)</label>
              <input id="aud-live" type="number" className="fv-input" value={live} disabled={!canEdit} min={r.live_days.min} max={r.live_days.max}
                onChange={(e) => setLive(Number(e.target.value))} aria-invalid={liveBad} />
              <div className="fv-hint">Between {r.live_days.min} and {r.live_days.max} days. Minimum set by Funova: {daysWord(policy.floor.live_days)}.</div>
            </div>
            {mode === "archive" && (
              <div className="col-sm-6">
                <label className="fv-label" htmlFor="aud-arch">Then keep the archive (days)</label>
                <input id="aud-arch" type="number" className="fv-input" value={arch} disabled={!canEdit} min={0} max={r.archive_days.max}
                  onChange={(e) => setArch(Number(e.target.value))} aria-invalid={archBad} />
                <div className="fv-hint">Type 0 to keep for ever. Otherwise {r.archive_days.min} to {r.archive_days.max} days. Minimum: {daysWord(policy.floor.archive_days)}.</div>
              </div>
            )}
          </div>
        )}

        {dirty && !liveBad && !archBad && (
          <div className="pos-surface-muted p-3 mb-3 small">
            <div className="fv-hint mb-1">If you save this</div>
            {mode === "keep" ? "From now on nothing is moved or removed." : mode === "archive"
              ? `Entries older than ${daysWord(live)} are sealed into archive files and kept ${arch === 0 ? "for ever" : `for ${daysWord(arch)}`}.`
              : `Entries older than ${daysWord(live)} are deleted for good.`}
          </div>
        )}

        {!dirty && mode !== "keep" && (
          <div className="small text-secondary mb-3">
            {pv.blocked === "hold" ? "Paused: a legal hold is on." : pv.blocked === "integrity" ? "Paused: the log must pass a check first. Run “Check the log”." : pv.blocked === "keep" ? "" :
              pv.would_seal_entries > 0 ? `At the next run, ${pv.would_seal_entries.toLocaleString("en-IN")} entries older than ${formatDateTime(pv.cutoff)} will be ${mode === "archive" ? "archived" : "deleted"}.` : "Nothing is old enough to move yet."}
          </div>
        )}

        {saveError && <div className="fv-error mb-3" role="alert">{saveError}</div>}

        {canEdit ? (
          <div className="d-flex gap-2 flex-wrap">
            <Button disabled={!dirty || liveBad || archBad} loading={saving && !confirmPurge}
              variant={mode === "purge" ? "danger" : "primary"}
              onClick={() => (mode === "purge" ? setConfirmPurge(true) : void save(false))}>
              Save rule
            </Button>
            {dirty && <Button variant="ghost" onClick={() => { setMode(policy.effective.mode); setLive(policy.effective.live_days); setArch(policy.effective.archive_days); setSaveError(null); }}>Undo changes</Button>}
          </div>
        ) : (
          <div className="small text-secondary">{canEditPerm ? "Funova controls this rule for your business right now." : "Only the owner can change this rule."}</div>
        )}
      </div>

      <div className="pos-surface p-3 p-md-4">
        <h2 className="h6 fw-bold mb-1">Archive files</h2>
        <p className="small text-secondary mb-3">Old entries that were sealed away. Each file is signed, so you can download it and prove it has not been touched.</p>
        {segError ? <ErrorState message={segError} onRetry={() => void loadSegments()} /> : segLoading ? <LoadingState label="Loading archive files..." /> : segments.length === 0 ? (
          <EmptyState title="No archive files yet" description="They appear here once entries become older than the searchable period." />
        ) : (
          <div className="table-responsive">
            <table className="table fv-table align-middle mb-0">
              <thead><tr><th>Covers</th><th className="d-none d-md-table-cell">Entries</th><th>State</th><th className="d-none d-lg-table-cell">Kept until</th><th className="text-end">Actions</th></tr></thead>
              <tbody>
                {segments.map((s) => {
                  const c = checks[s.id];
                  return (
                    <tr key={s.id}>
                      <td><div className="fw-semibold">{formatDateTime(s.from)}</div><div className="small text-secondary">to {formatDateTime(s.to)} · {sizeText(s.bytes)}</div>
                        {c && c !== "running" && (
                          <div className="small mt-1 d-inline-flex align-items-center gap-1" style={{ color: c.ok ? "#15803d" : "#b91c1c" }}>
                            {c.ok ? <FaCheckCircle size={11} /> : <FaExclamationTriangle size={11} />}
                            {c.ok ? `Untouched (${c.entries_checked.toLocaleString("en-IN")} entries checked)` : c.problems[0]?.message ?? "Does not match"}
                          </div>
                        )}
                      </td>
                      <td className="d-none d-md-table-cell tabular-nums">{s.entries.toLocaleString("en-IN")}</td>
                      <td><StatusChip tone={STATE_TONE[s.state] ?? "neutral"}>{s.state_meaning || s.state}</StatusChip></td>
                      <td className="d-none d-lg-table-cell small">{s.expired_at ? "Removed" : s.keeps_until ? formatDateTime(s.keeps_until) : "For ever"}</td>
                      <td className="text-end" style={{ whiteSpace: "nowrap" }}>
                        <Button size="sm" variant="ghost" leftIcon={<FaShieldAlt size={11} />} loading={c === "running"} disabled={Boolean(s.expired_at)} onClick={() => void check(s.id)}>Check</Button>
                        <Button size="sm" variant="ghost" leftIcon={<FaDownload size={11} />} disabled={Boolean(s.expired_at) || !hasPerm("audit.export")} onClick={() => void download(s.id)}>Download</Button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      <ConfirmDialog
        open={confirmPurge}
        danger
        title="Delete old entries for good?"
        description={`Entries older than ${daysWord(live)} will be deleted and cannot be brought back. Only a signed proof that they existed stays.`}
        confirmLabel="Yes, delete old entries"
        requireConfirmText="DELETE"
        submitting={saving}
        error={saveError}
        onCancel={() => setConfirmPurge(false)}
        onConfirm={() => void save(true)}
      />
    </div>
  );
}
