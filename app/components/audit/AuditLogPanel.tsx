"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import {
  FaCheckCircle,
  FaChevronLeft,
  FaChevronRight,
  FaDownload,
  FaExclamationTriangle,
  FaLock,
  FaSearch,
  FaShieldAlt,
  FaTimes,
} from "react-icons/fa";
import { useAuth } from "../../context/AuthContext";
import { useToast } from "../../context/ToastContext";
import { describeAudit, detailLines } from "../../lib/auditText";
import { ApiError } from "../../lib/apiClient";
import { formatDateTime, timeAgo } from "../../lib/format";
import { orgApi } from "../../lib/api/orgApi";
import {
  AuditActionCatalog,
  AuditEntryDetail,
  AuditEntryRow,
  AuditStatusResponse,
  AuditVerifyReport,
  ExportFormat,
} from "../../lib/api/types";
import Modal from "../ui/Modal";
import Select from "../ui/Select";
import StatusChip from "../ui/StatusChip";
import Button from "../ui/Button";
import { EmptyState, ErrorState, LoadingState } from "../ui/StateBoxes";

const SIZES = [25, 50, 100] as const;
const CATEGORY_LABEL: Record<string, string> = {
  sign_in: "Sign-ins",
  security: "Passwords and two-step",
  account: "People",
  access: "Roles and access",
  org: "Business setup",
  devices: "Counters",
  policy: "Rules",
  exports: "Downloads",
  integrity: "Log health",
  other: "Other",
};

const isoDay = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
const daysAgo = (n: number) => {
  const d = new Date();
  d.setDate(d.getDate() - n);
  return isoDay(d);
};

/** "Kept for 90 days, then sealed into archive files for 2 years" in plain words. */
export function keepRuleText(rule?: { mode?: string; live_days?: number; archive_days?: number } | null): string {
  if (!rule?.mode) return "-";
  const days = (n?: number) => (n && n % 365 === 0 ? `${n / 365} year${n === 365 ? "" : "s"}` : `${n} days`);
  if (rule.mode === "keep") return "Every entry is kept and stays searchable";
  if (rule.mode === "archive")
    return `Searchable for ${days(rule.live_days)}, then sealed into archive files kept ${rule.archive_days ? `for ${days(rule.archive_days)}` : "for ever"}`;
  return `Searchable for ${days(rule.live_days)}, then deleted for good`;
}

export default function AuditLogPanel() {
  const { hasPerm } = useAuth();
  const toast = useToast();
  const router = useRouter();
  const pathname = usePathname();
  const url = useSearchParams();

  // Everything the person chose lives in the address, so a filtered view can be reloaded, bookmarked or sent to someone.
  const [q, setQ] = useState(() => url.get("q") ?? "");
  const [debouncedQ, setDebouncedQ] = useState(() => (url.get("q") ?? "").trim());
  const [category, setCategory] = useState(() => url.get("category") ?? "");
  const [action, setAction] = useState(() => url.get("action") ?? "");
  const [from, setFrom] = useState(() => url.get("from") ?? "");
  const [to, setTo] = useState(() => url.get("to") ?? "");
  const [actor, setActor] = useState(() => (url.get("actor") ? { id: url.get("actor")!, name: url.get("actor_name") ?? "this person" } : null));
  const [target, setTarget] = useState(() => (url.get("target") ? { id: url.get("target")!, name: url.get("target_name") ?? "this item" } : null));
  const [sort, setSort] = useState<"newest" | "oldest">(() => (url.get("sort") === "oldest" ? "oldest" : "newest"));
  const [size, setSize] = useState<number>(() => (SIZES as readonly number[]).includes(Number(url.get("size"))) ? Number(url.get("size")) : 25);
  const [page, setPage] = useState(() => Math.max(1, Number(url.get("page")) || 1));

  const [rows, setRows] = useState<AuditEntryRow[]>([]);
  const [meta, setMeta] = useState({ page: 1, limit: 25, total: 0, pages: 1 });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [status, setStatus] = useState<AuditStatusResponse | null>(null);
  const [catalog, setCatalog] = useState<AuditActionCatalog | null>(null);
  const [open, setOpen] = useState<AuditEntryRow | null>(null);
  const [verifyOpen, setVerifyOpen] = useState(false);
  const request = useRef(0);

  const canExport = hasPerm("audit.export");
  const canVerify = hasPerm("audit.verify");

  useEffect(() => {
    const id = setTimeout(() => {
      const next = q.trim();
      setDebouncedQ((cur) => {
        if (cur !== next) setPage(1);
        return next;
      });
    }, 350);
    return () => clearTimeout(id);
  }, [q]);

  // keep the address in step with the choices (the open tab is kept as it is)
  useEffect(() => {
    const sp = new URLSearchParams(url.toString());
    const set = (k: string, v: string | null | undefined) => (v ? sp.set(k, v) : sp.delete(k));
    set("q", debouncedQ);
    set("category", category);
    set("action", action);
    set("from", from);
    set("to", to);
    set("actor", actor?.id);
    set("actor_name", actor?.name);
    set("target", target?.id);
    set("target_name", target?.name);
    set("sort", sort === "oldest" ? "oldest" : "");
    set("size", size === 25 ? "" : String(size));
    set("page", page > 1 ? String(page) : "");
    const next = sp.toString();
    if (next !== url.toString()) router.replace(next ? `${pathname}?${next}` : pathname, { scroll: false });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [debouncedQ, category, action, from, to, actor, target, sort, size, page]);

  const filters = useMemo(
    () => ({
      q: debouncedQ || undefined,
      category: category || undefined,
      action: action || undefined,
      from: from || undefined,
      to: to || undefined,
      actor_user_id: actor?.id,
      target_id: target?.id,
      sort,
    }),
    [debouncedQ, category, action, from, to, actor, target, sort]
  );

  const load = useCallback(async () => {
    const mine = ++request.current;
    setLoading(true);
    setError(null);
    try {
      const res = await orgApi.listAuditPage({ ...filters, page, limit: size });
      if (mine !== request.current) return;
      setRows(res.data);
      setMeta(res.meta);
    } catch (err) {
      if (mine !== request.current) return;
      setRows([]);
      setError(err instanceof ApiError ? err.message : "Could not load the audit log.");
    } finally {
      if (mine === request.current) setLoading(false);
    }
  }, [filters, page, size]);

  useEffect(() => {
    const id = setTimeout(() => void load(), 0);
    return () => clearTimeout(id);
  }, [load]);

  const loadStatus = useCallback(async () => {
    const [s, c] = await Promise.allSettled([orgApi.getAuditStatus(), orgApi.getAuditActions()]);
    if (s.status === "fulfilled") setStatus(s.value);
    if (c.status === "fulfilled") setCatalog(c.value);
  }, []);
  useEffect(() => {
    const id = setTimeout(() => void loadStatus(), 0);
    return () => clearTimeout(id);
  }, [loadStatus]);

  const activeCount = [debouncedQ, category, action, from, to, actor, target, sort === "oldest" ? "1" : ""].filter(Boolean).length;
  const clearAll = () => {
    setQ("");
    setDebouncedQ("");
    setCategory("");
    setAction("");
    setFrom("");
    setTo("");
    setActor(null);
    setTarget(null);
    setSort("newest");
    setPage(1);
  };
  const change = <T,>(setter: (v: T) => void) => (v: T) => {
    setter(v);
    setPage(1);
  };

  const categoryOptions = [
    { value: "", label: "All kinds" },
    ...(catalog?.categories ?? []).map((c) => ({ value: c.key, label: CATEGORY_LABEL[c.key] ?? c.key, description: c.meaning })),
  ];
  const actionOptions = [
    { value: "", label: "Anything" },
    ...(catalog?.actions ?? [])
      .filter((a) => !category || a.category === category)
      .map((a) => ({ value: a.action, label: describeAudit({ action: a.action }).label, description: `${a.count.toLocaleString("en-IN")} in the log` })),
  ];

  const runExport = async (fmt: ExportFormat) => {
    try {
      await orgApi.exportAudit(fmt, { ...filters });
      toast.success("Your file is downloading.", "Download ready");
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : "The download failed.", "Download failed");
    }
  };

  const from1 = meta.total === 0 ? 0 : (meta.page - 1) * meta.limit + 1;
  const to1 = Math.min(meta.total, meta.page * meta.limit);
  const lastCheck = status?.last_check;
  const checkOk = lastCheck ? lastCheck.ok === true : null;
  const lastPoint = typeof status?.last_checkpoint === "object" && status?.last_checkpoint ? status.last_checkpoint.taken_at : null;

  return (
    <div className="d-flex flex-column gap-3">
      {/* How is the log doing */}
      <div className="row g-3">
        <div className="col-6 col-lg-3">
          <div className="pos-surface p-3 h-100">
            <div className="small text-secondary">Entries you can search</div>
            <div className="h4 fw-bold mb-0 tabular-nums">{status?.entries_in_live_log?.toLocaleString("en-IN") ?? "-"}</div>
            <div className="small text-secondary">{status?.oldest_live_entry_at ? `Oldest: ${formatDateTime(status.oldest_live_entry_at)}` : "\u00a0"}</div>
          </div>
        </div>
        <div className="col-6 col-lg-3">
          <div className="pos-surface p-3 h-100">
            <div className="small text-secondary">Is it untouched?</div>
            <div className="mt-1">
              {checkOk === null ? <StatusChip tone="neutral">Not checked yet</StatusChip> : checkOk ? <StatusChip tone="success">Untouched</StatusChip> : <StatusChip tone="danger">Problem found</StatusChip>}
            </div>
            <div className="small text-secondary mt-1">{lastCheck?.at ? `Checked ${timeAgo(lastCheck.at)}` : "Checked every day"}</div>
          </div>
        </div>
        <div className="col-6 col-lg-3">
          <div className="pos-surface p-3 h-100">
            <div className="small text-secondary">Last daily seal</div>
            <div className="fw-semibold mt-1">{lastPoint ? timeAgo(lastPoint) : "None yet"}</div>
            <div className="small text-secondary">A signed snapshot that proves nothing was removed</div>
          </div>
        </div>
        <div className="col-6 col-lg-3">
          <div className="pos-surface p-3 h-100">
            <div className="small text-secondary">How long it is kept</div>
            <div className="fw-semibold mt-1" style={{ fontSize: "0.86rem", lineHeight: 1.35 }}>{keepRuleText(status?.rule)}</div>
            {status?.legal_hold?.on && (
              <div className="small mt-1 d-inline-flex align-items-center gap-1" style={{ color: "var(--fv-amber)" }}>
                <FaLock size={10} /> Legal hold: nothing is removed
              </div>
            )}
          </div>
        </div>
      </div>

      <div className="pos-surface p-3 p-md-4">
        <div className="d-flex flex-wrap justify-content-between align-items-center gap-2 mb-3">
          <div>
            <h2 className="h6 fw-bold mb-0">What happened in your business</h2>
            <div className="small text-secondary">Every important action, with who did it and when. Nobody can change or remove an entry.</div>
          </div>
          <div className="d-flex flex-wrap gap-2">
            {canVerify && (
              <Button variant="secondary" size="sm" leftIcon={<FaShieldAlt size={12} />} onClick={() => setVerifyOpen(true)}>
                Check the log
              </Button>
            )}
            {canExport && (
              <div className="dropdown">
                <button type="button" className="fv-btn fv-btn-secondary fv-btn-sm dropdown-toggle" data-bs-toggle="dropdown" aria-expanded="false">
                  <FaDownload size={11} /> Download
                </button>
                <ul className="dropdown-menu dropdown-menu-end">
                  {([["csv", "Spreadsheet (CSV)"], ["xlsx", "Excel"], ["pdf", "PDF"], ["json", "JSON"]] as [ExportFormat, string][]).map(([fmt, label]) => (
                    <li key={fmt}>
                      <button type="button" className="dropdown-item" style={{ fontSize: "0.84rem" }} onClick={() => void runExport(fmt)}>
                        {label}
                      </button>
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </div>
        </div>

        {/* Filters */}
        <div className="d-flex flex-column gap-2 mb-3">
          <div className="row g-2">
            <div className="col-12 col-lg-4">
              <label className="fv-search">
                <FaSearch size={12} aria-hidden />
                <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search a name, an action or an address" aria-label="Search the audit log" />
              </label>
            </div>
            <div className="col-6 col-lg-2">
              <Select value={category} onValueChange={(v) => { setCategory(v); setAction(""); setPage(1); }} options={categoryOptions} size="sm" placeholder="All kinds" />
            </div>
            <div className="col-6 col-lg-3">
              <Select value={action} onValueChange={change(setAction)} options={actionOptions} size="sm" placeholder="Anything" searchable />
            </div>
            <div className="col-12 col-lg-3">
              <Select
                value={sort}
                onValueChange={(v) => { setSort(v as "newest" | "oldest"); setPage(1); }}
                options={[{ value: "newest", label: "Newest first" }, { value: "oldest", label: "Oldest first" }]}
                size="sm"
              />
            </div>
          </div>
          <div className="d-flex flex-wrap align-items-center gap-2">
            <span className="small text-secondary">When:</span>
            {([["Today", 0], ["Last 7 days", 7], ["Last 30 days", 30], ["Last 90 days", 90]] as [string, number][]).map(([label, n]) => {
              const active = from === daysAgo(n) && !to;
              return (
                <button key={label} type="button" className={`fv-chip-btn ${active ? "is-on" : ""}`} aria-pressed={active}
                  onClick={() => { setFrom(daysAgo(n)); setTo(""); setPage(1); }}>
                  {label}
                </button>
              );
            })}
            <label className="d-inline-flex align-items-center gap-1 small text-secondary">
              From <input type="date" className="fv-input" style={{ width: 150, padding: "5px 8px" }} value={from} max={to || undefined} onChange={(e) => { setFrom(e.target.value); setPage(1); }} aria-label="From date" />
            </label>
            <label className="d-inline-flex align-items-center gap-1 small text-secondary">
              to <input type="date" className="fv-input" style={{ width: 150, padding: "5px 8px" }} value={to} min={from || undefined} onChange={(e) => { setTo(e.target.value); setPage(1); }} aria-label="To date" />
            </label>
          </div>
          {(actor || target) && (
            <div className="d-flex flex-wrap gap-2">
              {actor && (
                <span className="fv-filter-tag">
                  Done by {actor.name}
                  <button type="button" aria-label="Remove this filter" onClick={() => { setActor(null); setPage(1); }}><FaTimes size={10} /></button>
                </span>
              )}
              {target && (
                <span className="fv-filter-tag">
                  About {target.name}
                  <button type="button" aria-label="Remove this filter" onClick={() => { setTarget(null); setPage(1); }}><FaTimes size={10} /></button>
                </span>
              )}
            </div>
          )}
          <div className="d-flex justify-content-between align-items-center small text-secondary">
            <span>{loading ? "Loading..." : meta.total === 0 ? "No entries" : `${from1.toLocaleString("en-IN")}-${to1.toLocaleString("en-IN")} of ${meta.total.toLocaleString("en-IN")}`}</span>
            {activeCount > 0 && (
              <button type="button" className="fv-link-btn" onClick={clearAll}>Clear all filters</button>
            )}
          </div>
        </div>

        {error ? (
          <ErrorState message={error} onRetry={() => void load()} />
        ) : loading && rows.length === 0 ? (
          <LoadingState label="Loading the audit log..." />
        ) : rows.length === 0 ? (
          <EmptyState
            title={activeCount ? "Nothing matches" : "Nothing recorded yet"}
            description={activeCount ? "Try other words or dates, or clear the filters." : "Important actions will show up here as they happen."}
            action={activeCount ? <Button variant="secondary" size="sm" onClick={clearAll}>Clear all filters</Button> : undefined}
          />
        ) : (
          <div className="table-responsive" style={{ opacity: loading ? 0.6 : 1, transition: "opacity .15s" }}>
            <table className="table fv-table align-middle mb-0">
              <thead>
                <tr>
                  <th>What happened</th>
                  <th className="d-none d-md-table-cell">Kind</th>
                  <th className="d-none d-lg-table-cell">Done by</th>
                  <th className="d-none d-xl-table-cell">From</th>
                  <th>When</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((r) => {
                  const d = describeAudit(r);
                  return (
                    <tr key={r.id} tabIndex={0} role="button" style={{ cursor: "pointer" }} onClick={() => setOpen(r)}
                      onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); setOpen(r); } }}>
                      <td style={{ minWidth: 240 }}>
                        <div className="fw-semibold">{d.sentence}</div>
                        {d.details.length > 0 && <div className="small text-secondary">{d.details.join(" · ")}</div>}
                      </td>
                      <td className="d-none d-md-table-cell"><StatusChip tone={d.tone}>{d.label}</StatusChip></td>
                      <td className="d-none d-lg-table-cell">{r.actor_name || "The system"}</td>
                      <td className="d-none d-xl-table-cell small text-secondary">{d.where || "-"}</td>
                      <td className="small text-secondary" style={{ whiteSpace: "nowrap" }} title={d.when}>{timeAgo(r.created_at)}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}

        {meta.total > 0 && (
          <div className="d-flex flex-wrap justify-content-between align-items-center gap-2 mt-3">
            <div style={{ width: 150 }}>
              <Select
                value={String(size)}
                onValueChange={(v) => { setSize(Number(v)); setPage(1); }}
                options={SIZES.map((n) => ({ value: String(n), label: `${n} per page` }))}
                size="sm"
              />
            </div>
            {meta.pages > 1 && (
              <nav className="fv-pager" style={{ gap: 12 }} aria-label="Pages">
                <button type="button" disabled={page <= 1 || loading} onClick={() => setPage((p) => p - 1)} aria-label="Previous page"><FaChevronLeft size={11} /></button>
                <span>Page {meta.page} of {meta.pages}</span>
                <button type="button" disabled={page >= meta.pages || loading} onClick={() => setPage((p) => p + 1)} aria-label="Next page"><FaChevronRight size={11} /></button>
              </nav>
            )}
          </div>
        )}
      </div>

      <EntryModal
        key={open?.id ?? "none"}
        entry={open}
        onClose={() => setOpen(null)}
        onOnlyActor={(id, name) => { setActor({ id, name }); setPage(1); setOpen(null); }}
        onOnlyTarget={(id, name) => { setTarget({ id, name }); setPage(1); setOpen(null); }}
        categoryMeaning={(k) => catalog?.categories.find((c) => c.key === k)?.meaning}
      />
      <VerifyModal key={String(verifyOpen)} open={verifyOpen} onClose={() => setVerifyOpen(false)} onDone={() => void loadStatus()} />
    </div>
  );
}

/* ---------------------------------------------------------------- one entry */

function EntryModal({
  entry,
  onClose,
  onOnlyActor,
  onOnlyTarget,
  categoryMeaning,
}: {
  entry: AuditEntryRow | null;
  onClose: () => void;
  onOnlyActor: (id: string, name: string) => void;
  onOnlyTarget: (id: string, name: string) => void;
  categoryMeaning: (key: string) => string | undefined;
}) {
  const [proof, setProof] = useState<AuditEntryDetail | null>(null);
  const [proofError, setProofError] = useState(false);

  useEffect(() => {
    if (!entry) return;
    let live = true;
    orgApi.getAuditEntry(entry.id).then((r) => live && setProof(r)).catch(() => live && setProofError(true));
    return () => { live = false; };
  }, [entry]);

  const d = entry ? describeAudit(entry) : null;
  const lines = entry ? detailLines(entry) : [];
  const verdict = !proof
    ? null
    : proof.integrity.hash_ok === true && proof.integrity.links_to_previous !== false
      ? { tone: "success" as const, text: "This entry is exactly as it was written and joins up with the one before it." }
      : proof.integrity.hash_ok === false || proof.integrity.links_to_previous === false
        ? { tone: "danger" as const, text: "This entry does not match what was written. Contact support." }
        : { tone: "info" as const, text: "This entry could not be checked here (it was sealed into an archive or signed with an older key)." };

  return (
    <Modal open={Boolean(entry)} onClose={onClose} title={d?.label ?? "Entry"} description={d?.sentence} size="lg">
      {entry && d && (
        <div className="d-flex flex-column gap-3">
          <div className="row g-3">
            <Fact label="When" value={`${d.when}`} />
            <Fact label="Done by" value={entry.actor_name || "The system"} sub={entry.actor_email ?? undefined} />
            <Fact label="About" value={entry.target_name || (entry.target_type ? `a ${entry.target_type.replace(/_/g, " ")}` : "-")} />
            <Fact label="From" value={d.where || "-"} />
            <Fact label="Kind" value={categoryMeaning(entry.category) ?? entry.category} />
            <Fact label="Entry number" value={`#${entry.seq}`} />
          </div>
          {lines.length > 0 && (
            <div className="pos-surface-muted p-3">
              <div className="fv-hint mb-1">Details</div>
              <ul className="mb-0 ps-3" style={{ fontSize: "0.9rem", lineHeight: 1.7 }}>
                {lines.map((l) => <li key={l}>{l}</li>)}
              </ul>
            </div>
          )}
          <div className="d-flex flex-wrap gap-2">
            {entry.actor_user_id && (
              <Button variant="soft" size="sm" onClick={() => onOnlyActor(entry.actor_user_id!, entry.actor_name || "this person")}>
                Show everything {entry.actor_name ? `by ${entry.actor_name}` : "by this person"}
              </Button>
            )}
            {entry.target_id && (
              <Button variant="soft" size="sm" onClick={() => onOnlyTarget(entry.target_id!, entry.target_name || "this item")}>
                Show everything about {entry.target_name || "this item"}
              </Button>
            )}
          </div>
          <div className="pos-surface-muted p-3">
            <div className="fv-hint mb-1">Is this entry untouched?</div>
            {proofError ? (
              <div className="small text-secondary">The proof could not be loaded right now.</div>
            ) : !verdict ? (
              <div className="small text-secondary">Checking...</div>
            ) : (
              <div className="d-flex gap-2 align-items-start">
                <StatusChip tone={verdict.tone} dot>{verdict.tone === "success" ? "Untouched" : verdict.tone === "danger" ? "Changed" : "Not checked"}</StatusChip>
                <span className="small">{verdict.text}</span>
              </div>
            )}
            {proof && (
              <details className="mt-2 small text-secondary">
                <summary style={{ cursor: "pointer" }}>For your auditor</summary>
                <div className="mt-1" style={{ wordBreak: "break-all", fontFamily: "ui-monospace, monospace", fontSize: "0.72rem" }}>
                  Fingerprint: {proof.integrity.row_hash}<br />
                  Follows: {proof.integrity.prev_hash}<br />
                  Signed with key: {proof.integrity.key_id}
                </div>
              </details>
            )}
          </div>
        </div>
      )}
    </Modal>
  );
}

function Fact({ label, value, sub }: { label: string; value: string; sub?: string }) {
  return (
    <div className="col-sm-6">
      <div className="fv-hint">{label}</div>
      <div className="fw-semibold" style={{ wordBreak: "break-word" }}>{value}</div>
      {sub && <div className="small text-secondary">{sub}</div>}
    </div>
  );
}

/* --------------------------------------------------------- check the log */

function VerifyModal({ open, onClose, onDone }: { open: boolean; onClose: () => void; onDone: () => void }) {
  const [running, setRunning] = useState<"recent" | "full" | null>(null);
  const [report, setReport] = useState<AuditVerifyReport | null>(null);
  const [error, setError] = useState<string | null>(null);

  const run = async (scope: "recent" | "full") => {
    setRunning(scope);
    setError(null);
    try {
      setReport(await orgApi.verifyAuditChain(scope));
      onDone();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "The check could not run.");
    } finally {
      setRunning(null);
    }
  };

  return (
    <Modal open={open} onClose={onClose} title="Check the audit log" size="md" dismissible={!running}
      description="This proves that no entry was changed, removed or added by anyone, including us.">
      <div className="d-flex flex-column gap-3">
        {!report && (
          <div className="d-flex flex-column gap-2">
            <button type="button" className="fv-choice" disabled={Boolean(running)} onClick={() => void run("recent")}>
              <span className="fv-choice-text">
                <span className="fv-choice-title">Quick check</span>
                <span className="small text-secondary">Only what was written since the last daily seal. Takes a moment.</span>
              </span>
              {running === "recent" && <span className="fv-spinner" style={{ width: 20, height: 20, borderWidth: 2 }} />}
            </button>
            <button type="button" className="fv-choice" disabled={Boolean(running)} onClick={() => void run("full")}>
              <span className="fv-choice-text">
                <span className="fv-choice-title">Full check</span>
                <span className="small text-secondary">Everything from the very first entry. Can take longer if the log is big.</span>
              </span>
              {running === "full" && <span className="fv-spinner" style={{ width: 20, height: 20, borderWidth: 2 }} />}
            </button>
          </div>
        )}
        {error && <div className="fv-error" role="alert">{error}</div>}
        {report && (
          <div className="d-flex flex-column gap-2" aria-live="polite">
            <div className="d-flex align-items-center gap-2">
              {report.ok ? <FaCheckCircle size={22} color="var(--fv-green, #16a34a)" /> : <FaExclamationTriangle size={22} color="var(--fv-red, #dc2626)" />}
              <div className="fw-bold">{report.ok ? "All good. Nothing was changed, removed or added." : "Something does not match."}</div>
            </div>
            <div className="small text-secondary">
              {report.entries_checked.toLocaleString("en-IN")} entries checked
              {report.checkpoints_checked ? `, ${report.checkpoints_checked} daily seals` : ""}
              {report.segments_checked ? `, ${report.segments_checked} archive files` : ""} · {report.scope === "full" ? "full check" : "quick check"} · {formatDateTime(report.verified_at)}
            </div>
            {!report.ok && (
              <div className="pos-surface-muted p-3">
                <div className="fv-hint mb-1">What was found</div>
                <ul className="mb-0 ps-3" style={{ fontSize: "0.86rem", lineHeight: 1.6 }}>
                  {report.problems.map((p, i) => <li key={i}>{p.seq ? `Entry ${p.seq}: ` : ""}{p.message}</li>)}
                  {report.more_problems > 0 && <li>{report.more_problems} more</li>}
                </ul>
                <div className="small text-secondary mt-2">Do not delete anything. Contact Funova support and tell them the time of this check.</div>
              </div>
            )}
            <div className="d-flex justify-content-end gap-2 mt-1">
              <Button variant="secondary" size="sm" onClick={() => setReport(null)}>Check again</Button>
              <Button size="sm" onClick={onClose}>Done</Button>
            </div>
          </div>
        )}
      </div>
    </Modal>
  );
}
