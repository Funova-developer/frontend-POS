"use client";

import { useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useState } from "react";
import { FaBullhorn, FaChevronRight, FaDownload, FaPlus, FaSearch, FaTags, FaTrashAlt, FaUndo, FaUserFriends } from "react-icons/fa";
import "../customers.css";
import { useAuth } from "../context/AuthContext";
import { type CustomerRow, type CustomerSummary, type SegmentKey, type SortKey, type TagCount, customerBookApi } from "../lib/api/customerBookApi";
import { ApiError } from "../lib/apiClient";
import { SEGMENT_TEXT, SORT_TEXT, displayName, isQuiet, lastVisitText } from "../lib/customerText";
import { formatRupees } from "../lib/money";
import { useAction } from "../lib/useAction";
import PageHeader from "./PageHeader";
import ReadOnlyNote from "./setup/ReadOnlyNote";
import { CuAvatar, TagPill } from "./customers/Bits";
import CustomerFormModal from "./customers/CustomerFormModal";
import DeleteCustomers from "./customers/DeleteCustomers";
import OfferModal, { type Audience } from "./customers/OfferModal";
import TagModal from "./customers/TagModal";
import Button from "./ui/Button";
import Select from "./ui/Select";
import { EmptyState, ErrorState, LoadingState, PagedControls } from "./ui/StateBoxes";

const LIMIT = 25;
type View = "active" | "deleted";

/** The customer book: numbers on top, search, groups, labels, and a big readable table. Click a row to open the guest. */
export default function CustomersView() {
  const router = useRouter();
  const { canAnywhere } = useAuth();
  const canManage = canAnywhere("customer.manage");
  const canMarket = canAnywhere("marketing.manage");
  // What to show comes from the answer of the server (it is empty when the feature is off), not from a remembered plan,
  // so switching udhaar or loyalty on or off shows up at once, on the next load or when you come back to this tab.
  const [summary, setSummary] = useState<CustomerSummary | null>(null);
  const showPoints = summary?.points_outstanding != null;
  const showOwes = summary?.credit_due_paise != null;
  const { run, busy } = useAction();

  const [search, setSearch] = useState("");
  const [term, setTerm] = useState("");
  const [segment, setSegment] = useState<SegmentKey | "">("");
  const [tag, setTag] = useState("");
  const [sort, setSort] = useState<SortKey>("recent");
  const [view, setView] = useState<View>("active");
  const [page, setPage] = useState(1);
  const [rows, setRows] = useState<CustomerRow[] | null>(null);
  const [meta, setMeta] = useState({ total: 0, pages: 1 });
  const [error, setError] = useState<string | null>(null);
  const [tags, setTags] = useState<TagCount[]>([]);
  const [picked, setPicked] = useState<Set<string>>(new Set());
  const [editing, setEditing] = useState<CustomerRow | "new" | null>(null);
  const [deleting, setDeleting] = useState<{ ids: string[]; label: string } | null>(null);
  const [tagging, setTagging] = useState<"add" | "remove" | null>(null);
  const [offer, setOffer] = useState<Audience | null>(null);

  useEffect(() => { const t = setTimeout(() => { setTerm(search.trim()); setPage(1); }, 350); return () => clearTimeout(t); }, [search]);

  const load = useCallback(async () => {
    try {
      const res = await customerBookApi.list({ search: term || undefined, page, limit: LIMIT, segment: segment || undefined, tag: tag || undefined, sort, dir: sort === "name" ? "asc" : "desc", state: view });
      setRows(res.data); setMeta({ total: res.meta.total, pages: res.meta.pages }); setError(null);
    } catch (e) { setError(e instanceof ApiError ? e.message : "Could not load the customers."); }
  }, [term, page, segment, tag, sort, view]);
  const loadSide = useCallback(async () => {
    try { const [s, t] = await Promise.all([customerBookApi.summary(), customerBookApi.tags()]); setSummary(s); setTags(t); } catch { /* the numbers are a bonus: the list still works */ }
  }, []);
  useEffect(() => { const t = setTimeout(() => void load(), 0); return () => clearTimeout(t); }, [load]);
  useEffect(() => { const t = setTimeout(() => void loadSide(), 0); return () => clearTimeout(t); }, [loadSide]);
  useEffect(() => {
    const again = () => { if (document.visibilityState === "visible") { void load(); void loadSide(); } };
    document.addEventListener("visibilitychange", again); window.addEventListener("focus", again);
    return () => { document.removeEventListener("visibilitychange", again); window.removeEventListener("focus", again); };
  }, [load, loadSide]);
  const reload = async () => { setPicked(new Set()); await Promise.all([load(), loadSide()]); };

  const back = () => { setPage(1); setPicked(new Set()); };
  const pickSegment = (s: SegmentKey | "") => { setSegment(s); back(); };
  const pickTag = (t: string) => { setTag(tag === t ? "" : t); back(); };
  const allOnPage = !!rows?.length && rows.every((r) => picked.has(r.id));
  const toggleAll = () => setPicked(allOnPage ? new Set() : new Set(rows?.map((r) => r.id)));
  const toggle = (id: string) => setPicked((p) => { const n = new Set(p); if (n.has(id)) n.delete(id); else n.add(id); return n; });
  const ids = useMemo(() => Array.from(picked), [picked]);

  const chips: Array<{ key: SegmentKey | ""; label: string; n?: number | null }> = [
    { key: "", label: "All", n: summary?.total },
    { key: "new", label: SEGMENT_TEXT.new, n: summary?.new_30d },
    { key: "regular", label: SEGMENT_TEXT.regular },
    { key: "lapsed", label: SEGMENT_TEXT.lapsed, n: summary?.lapsed },
    { key: "never", label: SEGMENT_TEXT.never, n: summary?.never_billed },
    ...(showOwes ? [{ key: "due" as const, label: SEGMENT_TEXT.due, n: summary?.credit_due_count }] : []),
    ...(showPoints ? [{ key: "points" as const, label: SEGMENT_TEXT.points }] : []),
    { key: "birthday", label: SEGMENT_TEXT.birthday },
  ];

  const offerAudience = (): Audience => ids.length ? { label: `${ids.length} selected ${ids.length === 1 ? "customer" : "customers"}`, segment: { customer_ids: ids } }
    : tag ? { label: `everyone labelled ${tag}`, segment: { tag } } : { label: "all your customers", segment: {} };

  const exportCsv = () => {
    if (!rows?.length) return;
    const q = (v: string | number | null) => `"${String(v ?? "").replace(/"/g, '""')}"`;
    const head = ["Name", "Phone", "Email", "Labels", "Visits", "Spent (Rs)", "Last visit", ...(showPoints ? ["Points"] : []), ...(showOwes ? ["Owes (Rs)"] : [])];
    const lines = rows.map((r) => [r.name, r.phone, r.email, r.tags.join(" "), r.visits, Math.round(r.spend_paise / 100), r.last_visit_at?.slice(0, 10) ?? "", ...(showPoints ? [r.loyalty_points] : []), ...(showOwes ? [Math.round((r.credit_due_paise ?? 0) / 100)] : [])].map(q).join(","));
    const url = URL.createObjectURL(new Blob([`\uFEFF${[head.map(q).join(","), ...lines].join("\n")}`], { type: "text/csv;charset=utf-8" }));
    const a = Object.assign(document.createElement("a"), { href: url, download: "customers.csv" });
    a.click(); URL.revokeObjectURL(url);
  };
  const restore = (r: CustomerRow) => void run(async () => { await customerBookApi.restore(r.id); await reload(); }, { success: `${displayName(r)} is back in your list.`, successTitle: "Restored" });

  const deleted = view === "deleted";
  const filtered = !!(term || segment || tag);

  return (
    <div className="d-flex flex-column gap-3">
      <PageHeader badge="Customers" title="Customers" icon={<FaUserFriends />}
        subtitle="Everyone who has eaten with you. Open a guest to see every bill, their points and what they like."
        actions={<div className="d-flex flex-wrap gap-2">
          <Button variant="secondary" leftIcon={<FaDownload size={12} />} onClick={exportCsv} disabled={!rows?.length}>Export list</Button>
          {canMarket && !deleted && <Button variant="soft" leftIcon={<FaBullhorn size={12} />} onClick={() => setOffer(offerAudience())}>Send an offer</Button>}
          {canManage && <Button leftIcon={<FaPlus size={12} />} onClick={() => setEditing("new")}>Add customer</Button>}
        </div>} />
      {!canManage && <ReadOnlyNote what="the customers" />}

      {!deleted && (
        <div className="cu-stats">
          <Stat label="Customers" value={summary ? String(summary.total) : "-"} note={summary ? `${summary.new_30d} joined in 30 days` : ""} onClick={() => pickSegment("")} />
          <Stat label="Came in the last 30 days" value={summary ? String(summary.active_30d) : "-"} note={summary?.total ? `${Math.round((summary.active_30d / summary.total) * 100)}% of everyone` : ""} />
          {showOwes && <Stat label="Owed on account" value={summary?.credit_due_paise != null ? formatRupees(summary.credit_due_paise) : "-"} note={summary?.credit_due_count != null ? `${summary.credit_due_count} ${summary.credit_due_count === 1 ? "customer" : "customers"} owe money` : ""} tone="bad" onClick={() => pickSegment("due")} />}
          {showPoints ? <Stat label="Points out there" value={summary?.points_outstanding != null ? summary.points_outstanding.toLocaleString("en-IN") : "-"} note="Not spent yet" onClick={() => pickSegment("points")} />
            : <Stat label="Spent in total" value={summary ? formatRupees(summary.lifetime_spend_paise) : "-"} note="Across all paid bills" />}
          <Stat label="Birthdays this week" value={summary ? String(summary.birthdays_7d) : "-"} note="See this month" onClick={() => pickSegment("birthday")} />
        </div>
      )}

      <div className="pos-surface p-3 p-md-4 d-flex flex-column gap-3">
        <div className="d-flex flex-wrap gap-3 align-items-center">
          <div className="cu-search"><FaSearch size={14} /><input className="fv-input" placeholder="Search by name or phone" value={search} onChange={(e) => setSearch(e.target.value)} aria-label="Search customers" /></div>
          <div style={{ minWidth: 200 }}><Select value={sort} onValueChange={(v) => { setSort(v as SortKey); setPage(1); }} aria-label="Sort by"
            options={(Object.keys(SORT_TEXT) as SortKey[]).filter((k) => (k !== "points" || showPoints) && (k !== "due" || showOwes)).map((k) => ({ value: k, label: SORT_TEXT[k] }))} /></div>
          {deleted && <Button variant="secondary" onClick={() => { setView("active"); back(); }}>Back to customers</Button>}
        </div>

        {!deleted && (
          <>
            <div className="cu-chips" role="group" aria-label="Groups">
              {chips.map((c) => <button key={c.key || "all"} type="button" className={`cu-chip ${segment === c.key ? "active" : ""}`} onClick={() => pickSegment(c.key)}>{c.label}{c.n != null && <span className="n">{c.n}</span>}</button>)}
            </div>
            {(tags.length > 0 || (summary?.deleted ?? 0) > 0) && (
              <div className="cu-chips" role="group" aria-label="Labels">
                {tags.map((t) => <button key={t.tag} type="button" className={`cu-chip tag ${tag === t.tag ? "active" : ""}`} onClick={() => pickTag(t.tag)}>{t.tag === "vip" ? "★ VIP" : `#${t.tag}`}<span className="n">{t.customers}</span></button>)}
                {(summary?.deleted ?? 0) > 0 && <button type="button" className="cu-chip tag ms-auto" onClick={() => { setView("deleted"); setSegment(""); setTag(""); back(); }}><FaTrashAlt size={12} /> Deleted customers<span className="n">{summary?.deleted}</span></button>}
              </div>
            )}
          </>
        )}
        {deleted && <div className="cu-muted">These customers are hidden from billing. Their bills and points are kept. Restore one to use it again.</div>}

        {ids.length > 0 && !deleted && (
          <div className="cu-bulk" role="status">
            <span className="grow">{ids.length} selected</span>
            {canMarket && <Button size="sm" variant="soft" leftIcon={<FaBullhorn size={11} />} onClick={() => setOffer(offerAudience())}>Send a coupon</Button>}
            {canManage && <Button size="sm" variant="secondary" leftIcon={<FaTags size={11} />} onClick={() => setTagging("add")}>Add label</Button>}
            {canManage && <Button size="sm" variant="secondary" onClick={() => setTagging("remove")}>Remove label</Button>}
            {canManage && <Button size="sm" variant="danger-soft" leftIcon={<FaTrashAlt size={11} />} onClick={() => setDeleting({ ids, label: `${ids.length} customers` })}>Delete</Button>}
            <Button size="sm" variant="ghost" onClick={() => setPicked(new Set())}>Clear</Button>
          </div>
        )}

        {error ? <ErrorState message={error} onRetry={() => void load()} /> : rows === null ? <LoadingState label="Loading customers..." /> : rows.length === 0 ? (
          <EmptyState title={deleted ? "No deleted customers" : filtered ? "Nobody matches that" : "No customers yet"}
            description={deleted ? "Customers you delete show up here, so you can bring them back." : filtered ? "Try a shorter name, or clear the group and the label." : canManage ? "Add a guest here, or pick one on a bill. Their visits and spending collect on their own page." : "Guests picked on a bill will show up here."}
            action={canManage && !filtered && !deleted ? <Button onClick={() => setEditing("new")}>Add customer</Button> : filtered ? <Button variant="secondary" onClick={() => { setSearch(""); setSegment(""); setTag(""); }}>Clear search</Button> : undefined} />
        ) : (
          <div>
            <table className="cu-table">
              <thead><tr>
                {canManage && !deleted && <th style={{ width: 44 }}><input type="checkbox" className="cu-check" aria-label="Select everyone on this page" checked={allOnPage} onChange={toggleAll} /></th>}
                <th>Customer</th><th>Labels</th><th className="num">Visits</th><th className="num">Spent</th><th>Last visit</th>
                {showPoints && <th className="num">Points</th>}{showOwes && !deleted && <th className="num">Owes</th>}<th style={{ width: 40 }} />
              </tr></thead>
              <tbody>
                {rows.map((r) => {
                  const quiet = isQuiet(r.last_visit_at);
                  return (
                    <tr key={r.id} className={picked.has(r.id) ? "sel" : ""} onClick={() => deleted ? undefined : router.push(`/customers/profile?id=${r.id}`)} style={deleted ? { cursor: "default" } : undefined}>
                      {canManage && !deleted && <td className="cu-pick" onClick={(e) => e.stopPropagation()}><input type="checkbox" className="cu-check" aria-label={`Select ${displayName(r)}`} checked={picked.has(r.id)} onChange={() => toggle(r.id)} /></td>}
                      <td className="cu-first"><div className="d-flex align-items-center gap-3"><CuAvatar name={displayName(r)} seed={r.id} size={38} />
                        <div style={{ minWidth: 0 }}><div className="cu-name">{displayName(r)}</div><div className="cu-sub">{r.phone && r.name !== r.phone ? r.phone : r.email ?? (r.phone ? "" : "No phone saved")}</div></div></div></td>
                      <td data-label="Labels"><div className="d-flex flex-wrap gap-1 justify-content-end justify-content-md-start">{r.tags.length ? r.tags.map((t) => <TagPill key={t} tag={t} />) : <span className="text-secondary">-</span>}</div></td>
                      <td data-label="Visits" className="num fw-semibold">{r.visits}</td>
                      <td data-label="Spent" className="num fw-semibold">{r.spend_paise ? formatRupees(r.spend_paise) : <span className="text-secondary">-</span>}</td>
                      <td data-label="Last visit" className={quiet ? "cu-warn fw-semibold" : ""}>{deleted && r.deleted_at ? `Deleted ${lastVisitText(r.deleted_at).toLowerCase()}` : lastVisitText(r.last_visit_at)}</td>
                      {showPoints && <td data-label="Points" className="num fw-semibold">{r.loyalty_points || <span className="text-secondary">-</span>}</td>}
                      {showOwes && !deleted && <td data-label="Owes" className="num">{r.credit_due_paise ? <span className="cu-owes">{formatRupees(r.credit_due_paise)}</span> : <span className="text-secondary">-</span>}</td>}
                      <td className="cu-go text-end text-secondary" onClick={deleted ? (e) => e.stopPropagation() : undefined}>
                        {deleted ? (canManage ? <Button size="sm" variant="soft" leftIcon={<FaUndo size={11} />} disabled={busy} onClick={() => restore(r)}>Restore</Button> : null) : <FaChevronRight size={13} aria-hidden="true" />}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
            <div className="cu-footer"><span>Showing {rows.length} of {meta.total} {meta.total === 1 ? "customer" : "customers"}</span></div>
            <PagedControls page={page} pages={meta.pages} total={meta.total} limit={LIMIT} onPageChange={(p) => { setPage(p); setPicked(new Set()); }} />
          </div>
        )}
      </div>

      {editing && <CustomerFormModal customer={editing === "new" ? null : editing} onClose={() => setEditing(null)} onSaved={reload} />}
      {deleting && <DeleteCustomers ids={deleting.ids} label={deleting.label} onClose={() => setDeleting(null)} onDone={reload} />}
      {tagging && <TagModal mode={tagging} ids={ids} onClose={() => setTagging(null)} onDone={reload} />}
      {offer && <OfferModal audience={offer} onClose={() => setOffer(null)} />}
    </div>
  );
}

function Stat({ label, value, note, tone, onClick }: { label: string; value: string; note?: string; tone?: "bad"; onClick?: () => void }) {
  const inner = (<><div className="cu-stat-label">{label}</div><div className={`cu-stat-value ${tone === "bad" ? "cu-bad" : ""}`}>{value}</div>{note ? <div className="cu-stat-note">{note}</div> : null}</>);
  return onClick ? <button type="button" className="cu-stat" onClick={onClick}>{inner}</button> : <div className="cu-stat">{inner}</div>;
}
