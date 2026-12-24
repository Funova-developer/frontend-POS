"use client";

import { useCallback, useEffect, useState } from "react";
import { FaClipboardCheck, FaPlus } from "react-icons/fa";
import { useToast } from "../../context/ToastContext";
import type { Count, CountRow, StockApi, StockItem, Unit } from "../../lib/api/stockApi";
import { fmtNum, parseQty, signed, UNIT_SHORT } from "../../lib/stockText";
import { useAction } from "../../lib/useAction";
import Button from "../ui/Button";
import ConfirmDialog from "../ui/ConfirmDialog";
import FormField from "../ui/FormField";
import Modal from "../ui/Modal";
import Select from "../ui/Select";
import StatusChip from "../ui/StatusChip";
import { EmptyState, ErrorState, LoadingState } from "../ui/StateBoxes";
import { errText, QtyInput, useAllItems } from "./shared";

const when = (iso: string) => new Date(iso).toLocaleString("en-IN", { day: "numeric", month: "short", hour: "numeric", minute: "2-digit" });

/** A stocktake: walk the shelves, type what you count, and post the differences in one go. */
export default function StocktakeTab({ api, canCount, refreshKey, onChanged }: { api: StockApi; canCount: boolean; refreshKey: number; onChanged: () => void }) {
  const toast = useToast();
  const { busy, run } = useAction();
  const [rows, setRows] = useState<CountRow[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [open, setOpen] = useState<string | null>(null);
  const [starting, setStarting] = useState(false);
  const [title, setTitle] = useState("");
  const [problem, setProblem] = useState<string | null>(null);
  const load = useCallback(async () => { try { setRows((await api.counts({ limit: 30 })).data); setError(null); } catch (e) { setError(errText(e)); } }, [api]);
  useEffect(() => { const t = setTimeout(() => void load(), 0); return () => clearTimeout(t); }, [load, refreshKey]);
  if (error && !rows) return <ErrorState message={error} onRetry={() => void load()} />;
  if (!rows) return <LoadingState label="Loading counts..." />;
  const current = rows.find((r) => r.status === "open");
  const start = async () => {
    setProblem(null);
    const r = await run(() => api.startCount({ title: title.trim() || `Count of ${new Date().toLocaleDateString("en-IN", { day: "numeric", month: "short" })}` }), { silent: true, onError: (_m, e) => setProblem(errText(e)) });
    if (r) { setStarting(false); setTitle(""); toast.success("Count started. Type what you see on the shelves.", "Count started"); void load(); setOpen(r.id); }
  };
  return (
    <div>
      <p className="text-secondary" style={{ fontSize: "0.86rem" }}>Count the shelves now and then (weekly is good). You only type the items you counted. When you post the count, each of those items is set to what you counted and the difference is written in the history.</p>
      {current && <div className="fv-banner d-flex flex-wrap justify-content-between align-items-center gap-2 mb-3"><span><FaClipboardCheck className="me-2" /><strong>{current.title}</strong> is still open ({current.line_count} items counted).</span><Button size="sm" onClick={() => setOpen(current.id)}>Continue counting</Button></div>}
      {canCount && !current && <div className="mb-3"><Button leftIcon={<FaPlus />} onClick={() => setStarting(true)}>Start a count</Button></div>}
      {!rows.length ? <EmptyState title="No counts yet" description="Start one when you are ready to check the shelves." /> : (
        <div className="table-responsive"><table className="pos-table w-100"><thead><tr><th>Count</th><th>Started</th><th className="text-end">Items</th><th>Status</th><th /></tr></thead><tbody>
          {rows.map((r) => (
            <tr key={r.id}><td className="fw-semibold">{r.title}<div className="text-secondary fw-normal" style={{ fontSize: "0.78rem" }}>{r.started_by_name ?? ""}</div></td><td>{when(r.created_at)}</td><td className="text-end">{r.line_count}</td>
              <td>{r.status === "open" ? <StatusChip tone="info">Open</StatusChip> : r.status === "posted" ? <StatusChip tone="success">Posted</StatusChip> : <StatusChip tone="neutral">Cancelled</StatusChip>}</td>
              <td className="text-end"><Button variant="ghost" size="sm" onClick={() => setOpen(r.id)}>{r.status === "open" && canCount ? "Continue" : "Open"}</Button></td></tr>
          ))}
        </tbody></table></div>
      )}
      {starting && (
        <Modal open onClose={() => setStarting(false)} title="Start a count" size="sm" dismissible={!busy} footer={<><Button variant="ghost" onClick={() => setStarting(false)} disabled={busy}>Cancel</Button><Button onClick={() => void start()} loading={busy}>Start</Button></>}>
          <FormField label="Name" optional hint="For example: Weekly count, Month end.">{(p) => <input {...p} className="fv-input" value={title} maxLength={120} autoFocus onChange={(e) => setTitle(e.target.value)} />}</FormField>
          {problem && <div className="fv-banner fv-banner-warn mt-3" role="alert">{problem}</div>}
        </Modal>
      )}
      {open && <CountSheet api={api} id={open} canCount={canCount} onClose={() => { setOpen(null); void load(); }} onPosted={() => { setOpen(null); onChanged(); void load(); }} />}
    </div>
  );
}

function CountSheet({ api, id, canCount, onClose, onPosted }: { api: StockApi; id: string; canCount: boolean; onClose: () => void; onPosted: () => void }) {
  const toast = useToast();
  const { busy, run } = useAction();
  const { items } = useAllItems(api);
  const [c, setC] = useState<Count | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const [item, setItem] = useState(""); const [qty, setQty] = useState(""); const [unit, setUnit] = useState<Unit>("kg");
  const [confirm, setConfirm] = useState<"post" | "cancel" | null>(null);
  useEffect(() => { api.count(id).then(setC).catch((e) => setError(errText(e))); }, [api, id]);
  const editable = canCount && c?.status === "open";
  const chosen: StockItem | undefined = items?.find((i) => i.id === item);
  const add = async () => {
    setProblem(null);
    if (!chosen) { setProblem("Choose the item you counted."); return; }
    const n = parseQty(qty, { allowZero: true }); if (n === null) { setProblem("Type what you counted, like 3 or 0.5. Type 0 if the shelf is empty."); return; }
    const r = await run(() => api.saveCountLines(id, [{ item_id: chosen.id, counted: n, unit }]), { silent: true, onError: (_m, e) => setProblem(errText(e)) });
    if (r) { setC(r); setItem(""); setQty(""); }
  };
  const diff = c?.lines.filter((l) => l.difference !== 0).length ?? 0;
  return (
    <Modal open onClose={onClose} title={c?.title ?? "Count"} size="lg" description={c ? `Started ${when(c.created_at)}${c.started_by_name ? ` by ${c.started_by_name}` : ""}` : undefined}
      footer={editable ? <><Button variant="ghost" className="me-auto" onClick={() => setConfirm("cancel")}>Cancel this count</Button><Button variant="secondary" onClick={onClose}>Save for later</Button><Button onClick={() => setConfirm("post")} disabled={!c?.lines.length}>Post the count</Button></> : <Button variant="secondary" onClick={onClose}>Close</Button>}>
      {error ? <ErrorState message={error} /> : !c || !items ? <LoadingState label="Opening the count..." /> : (
        <>
          {c.status !== "open" && <div className="fv-note mb-3">{c.status === "posted" ? `Posted${c.posted_at ? ` on ${when(c.posted_at)}` : ""}${c.posted_by_name ? ` by ${c.posted_by_name}` : ""}. The shelf was set to these numbers.` : "This count was cancelled. Nothing was changed."}</div>}
          {editable && (
            <div className="row g-2 align-items-end mb-3">
              <div className="col-12 col-md-5"><FormField label="Item">{(p) => <Select id={p.id} value={item} onValueChange={(v) => { setItem(v); const it = items.find((i) => i.id === v); if (it) setUnit(it.display_unit); }} searchable placeholder="Choose the item" options={items.filter((i) => i.is_active).map((i) => ({ value: i.id, label: i.name, description: `${i.quantity_text} expected` }))} />}</FormField></div>
              <div className="col-8 col-md-4"><FormField label="You counted">{(p) => <QtyInput id={p.id} value={qty} onChange={setQty} unit={unit} onUnit={setUnit} base={chosen?.unit ?? "g"} />}</FormField></div>
              <div className="col-4 col-md-3"><Button className="w-100" onClick={() => void add()} loading={busy}>Add</Button></div>
            </div>
          )}
          {problem && <div className="fv-banner fv-banner-warn mb-3" role="alert">{problem}</div>}
          {!c.lines.length ? <p className="text-secondary">{editable ? "Nothing counted yet. Pick an item above and type what is on the shelf." : "No items were counted."}</p> : (
            <div className="table-responsive"><table className="pos-table w-100"><thead><tr><th>Item</th><th className="text-end">Expected</th><th className="text-end">Counted</th><th className="text-end">Difference</th>{editable && <th />}</tr></thead><tbody>
              {c.lines.map((l) => (
                <tr key={l.item_id}><td className="fw-semibold">{l.name}</td><td className="text-end text-secondary">{fmtNum(l.expected)} {UNIT_SHORT[l.unit]}</td><td className="text-end">{fmtNum(l.counted)} {UNIT_SHORT[l.unit]}</td>
                  <td className="text-end fw-semibold" style={{ color: l.difference < 0 ? "#b42318" : l.difference > 0 ? "#067647" : undefined }}>{l.difference === 0 ? "Matches" : signed(l.difference, l.unit)}</td>
                  {editable && <td className="text-end"><Button variant="ghost" size="sm" onClick={() => void (async () => { const r = await run(() => api.removeCountLine(id, l.item_id), { silent: true, onError: (_m, e) => setProblem(errText(e)) }); if (r) setC(r); })()}>Remove</Button></td>}</tr>
              ))}
            </tbody></table></div>
          )}
        </>
      )}
      {confirm === "post" && c && <ConfirmDialog open title="Post this count?" description={`${c.lines.length} ${c.lines.length === 1 ? "item" : "items"} will be set to what you counted. ${diff ? `${diff === 1 ? (c.lines.length === 1 ? "It differs" : "1 of them differs") : `${diff} of them differ`} from what the system expected.` : "Everything matches."} Sales made while you were counting are taken into account.`} confirmLabel="Post the count" submitting={busy} hint="It cannot be undone, but you can correct any item later."
        onCancel={() => setConfirm(null)} onConfirm={() => void run(() => api.postCount(id), { silent: true, onSuccess: () => { toast.success("The shelves now show your counted numbers.", "Count posted"); setConfirm(null); onPosted(); }, onError: (_m, e) => { setProblem(errText(e)); setConfirm(null); } })} />}
      {confirm === "cancel" && <ConfirmDialog open danger title="Cancel this count?" description="What you typed is thrown away. The shelves stay as they are." confirmLabel="Cancel the count" submitting={busy}
        onCancel={() => setConfirm(null)} onConfirm={() => void run(() => api.cancelCount(id), { silent: true, onSuccess: () => { setConfirm(null); onClose(); }, onError: (_m, e) => { setProblem(errText(e)); setConfirm(null); } })} />}
    </Modal>
  );
}
