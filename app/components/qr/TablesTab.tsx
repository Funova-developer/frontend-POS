"use client";

import { useCallback, useMemo, useState } from "react";
import { useSearchParams } from "next/navigation";
import { FaCopy, FaPrint, FaQrcode, FaSlidersH } from "react-icons/fa";
import { type PickupQr, type QrState, type QrTable, type QrApi } from "../../lib/api/qrApi";
import { ApiError } from "../../lib/apiClient";
import { useToast } from "../../context/ToastContext";
import { distanceText, qrErrorText, STATE_LOOK } from "../../lib/qrText";
import { printSheet, type PrintItem } from "../../lib/qrPrint";
import { timeAgo } from "../../lib/format";
import { useAction } from "../../lib/useAction";
import Button from "../ui/Button";
import ConfirmDialog from "../ui/ConfirmDialog";
import FormField from "../ui/FormField";
import Modal from "../ui/Modal";
import QrCodeSvg from "../ui/QrCodeSvg";
import StatusChip from "../ui/StatusChip";
import { EmptyState, ErrorState, LoadingState } from "../ui/StateBoxes";
import { Choice, Section, usePolling } from "./shared";

/** The QR of every table: print it, pause it, switch it off, retire it, and give a table its own range. */
/** One dot per seat: filled for each person sitting and ordering, empty for a free seat. */
function Seats({ seats, taken }: { seats: number; taken: number }) {
  const n = Math.min(Math.max(seats, 0), 16);
  const on = Math.min(taken, n);
  return (
    <div className="qc-seats" role="img" aria-label={`${on} of ${seats} seats taken`}>
      {Array.from({ length: n }, (_, i) => <i key={i} className={i < on ? "on" : ""} />)}
      {taken > seats ? <small>+{taken - seats}</small> : null}
    </div>
  );
}

export default function TablesTab({ api }: { api: QrApi }) {
  const [data, setData] = useState<{ site_url: string | null; rows: QrTable[] } | null>(null);
  const [rangeMeters, setRangeMeters] = useState<number | null>(null);
  const [pickup, setPickup] = useState<PickupQr | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [showQr, setShowQr] = useState<QrTable | "pickup" | null>(null);
  const [manage, setManage] = useState<QrTable | null>(null);
  const [renewAll, setRenewAll] = useState(false);
  const [q, setQ] = useState("");
  const [floor, setFloor] = useState("all");
  // Coming from a table card on the Tables page (?table=<id>): open that table's QR straight away.
  const wanted = useSearchParams().get("table");
  const [wantedClosed, setWantedClosed] = useState(false);
  const { run, busy } = useAction();
  const toast = useToast();

  const load = useCallback(async () => {
    try {
      const [t, p, s] = await Promise.all([api.tables(), api.pickup().catch(() => null), api.settings().catch(() => null)]);
      setData({ site_url: t.site_url, rows: t.data }); setPickup(p); setRangeMeters(s?.location_check ? s.range_meters : null); setError(null);
    } catch (e) { setError(e instanceof ApiError ? e.message : "Could not load the tables."); }
  }, [api]);
  usePolling(load, 30000);

  const floors = useMemo(() => {
    const m = new Map<string, QrTable[]>();
    for (const t of data?.rows ?? []) m.set(t.floor_name, [...(m.get(t.floor_name) ?? []), t]);
    return [...m.entries()];
  }, [data]);

  const needle = q.trim().toLowerCase();

  if (error && !data) return <ErrorState message={error} onRetry={() => void load()} />;
  if (!data) return <LoadingState label="Loading tables..." />;
  if (data.rows.length === 0) return <EmptyState title="No tables yet" description="Add your floors and tables first (the Tables page). Each table then gets its own QR here." />;

  const qrLink = (url: string | null, token?: string | null) => {
    if (url) return url;
    if (!token) return null;
    const origin = typeof window !== "undefined" ? window.location.origin : "http://localhost:3000";
    return `${origin}/qr/${token}`;
  };

  const shown: QrTable | "pickup" | null = showQr ?? (!wantedClosed && wanted ? data.rows.find((r) => r.table_id === wanted) ?? null : null);
  const printable: PrintItem[] = data.rows
    .filter((t) => t.state !== "discontinued")
    .flatMap((t) => {
      const url = qrLink(t.url, t.token);
      return url ? [{ title: t.table_name, subtitle: t.floor_name, url }] : [];
    });
  const doPrint = (items: PrintItem[]) => { if (!printSheet(items, "Table QR codes")) toast.warning("Your browser blocked the print window. Allow pop-ups for this site and try again.", "Could not open"); };

  return (
    <div>
      {!data.site_url && (
        <div className="alert alert-warning" role="alert">
          The address of the guest page is not set on the server yet, so QR links cannot be made. Ask Funova to set it up. Everything else here still works.
        </div>
      )}
      <div className="qc-filters">
        <input className="qc-search" type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search a table" aria-label="Search a table" />
        <button type="button" className={`pos-pill ${floor === "all" ? "active" : ""}`} aria-pressed={floor === "all"} onClick={() => setFloor("all")}>All floors</button>
        {floors.map(([f]) => <button key={f} type="button" className={`pos-pill ${floor === f ? "active" : ""}`} aria-pressed={floor === f} onClick={() => setFloor(f)}>{f}</button>)}
        <span className="ms-auto d-flex align-items-center gap-2">
          <span className="text-secondary small">{data.rows.length} tables · {data.rows.filter((t) => t.state === "on").length} taking orders</span>
          <Button variant="secondary" leftIcon={<FaPrint size={12} />} disabled={printable.length === 0} onClick={() => doPrint(printable)}>Print all</Button>
        </span>
      </div>

      {pickup && (
        <Section title="Pickup QR" subtitle="Put it at the counter or on a poster. Guests order takeaway with their name and phone.">
          <div className="qc-pickup">
            <span className={`qc-chip ${pickup.enabled ? "good" : "warn"}`}>{pickup.enabled ? "Taking pickup orders" : "Pickup is switched off in Rules"}</span>
            <Button variant="secondary" leftIcon={<FaQrcode size={12} />} disabled={!pickup.url} onClick={() => setShowQr("pickup")}>Show QR</Button>
          <div className="d-flex flex-wrap justify-content-between align-items-center gap-2">
            <StatusChip tone={pickup.enabled ? "success" : "neutral"}>{pickup.enabled ? "On" : "Off in the rules"}</StatusChip>
            <Button variant="secondary" leftIcon={<FaQrcode size={12} />} disabled={!qrLink(pickup.url, pickup.token)} onClick={() => setShowQr("pickup")}>Show QR</Button>
          </div>
        </Section>
      )}

      {floors.filter(([f]) => floor === "all" || f === floor).map(([f, rows]) => {
        const list = rows.filter((t) => !needle || t.table_name.toLowerCase().includes(needle));
        if (!list.length) return null;
        return (
          <Section key={f} title={f} subtitle={`${list.length} ${list.length === 1 ? "table" : "tables"}`}>
            <div className="qc-tiles">
              {list.map((t) => {
                const look = STATE_LOOK[t.state];
                return (
                  <div key={t.table_id} className={`qc-tile${t.session_id ? " busy" : ""}`}>
                    <div className="d-flex justify-content-between align-items-start gap-2">
                      <b>{t.table_name}</b>
                      <StatusChip tone={look.tone}>{look.label}</StatusChip>
                    </div>
                    <Seats seats={t.seats} taken={t.session_id ? t.guests_now ?? 0 : 0} />
                    <small>{t.seats} seats · {t.session_id ? `Guests ordering${t.session_opened_at ? ` · ${timeAgo(t.session_opened_at)}` : ""}` : "Empty"}{t.range_meters ? ` · range ${distanceText(t.range_meters)}` : ""}</small>
                    {t.pending_orders ? <span className="qc-chip warn">{t.pending_orders} to accept</span> : null}
                    {t.state_note ? <small>&ldquo;{t.state_note}&rdquo;</small> : null}
                    <div className="d-flex flex-wrap gap-2 mt-auto">
                      <Button size="sm" variant="secondary" leftIcon={<FaQrcode size={11} />} disabled={!t.url || t.state === "discontinued"} onClick={() => setShowQr(t)}>QR</Button>
                      <Button size="sm" variant="soft" leftIcon={<FaSlidersH size={11} />} onClick={() => setManage(t)}>Manage</Button>
                    </div>
                  </div>
                );
              })}
            </div>
          </Section>
        );
      })}

      <div className="qc-danger">
        <p><b>Replace every QR at once.</b> Use this only if QR codes were leaked or shared online. Every printed table QR stops working and all of them must be printed and stuck again.</p>
        <Button variant="warning-soft" onClick={() => setRenewAll(true)}>Make all QR codes new</Button>
      </div>
      {floors.map(([floor, rows]) => (
        <Section key={floor} title={floor}>
          <div className="table-responsive">
            <table className="table pos-table align-middle mb-0">
              <thead><tr><th>Table</th><th>QR</th><th>Range</th><th>Now</th><th /></tr></thead>
              <tbody>
                {rows.map((t) => {
                  const look = STATE_LOOK[t.state];
                  return (
                    <tr key={t.table_id}>
                      <td className="fw-semibold">{t.table_name}<div className="text-secondary small fw-normal">{t.seats} seats</div></td>
                      <td><StatusChip tone={look.tone}>{look.label}</StatusChip>{t.state_note ? <div className="text-secondary small mt-1">&ldquo;{t.state_note}&rdquo;</div> : null}</td>
                      <td className="small">{t.range_meters ? `${distanceText(t.range_meters)} (own)` : rangeMeters ? `${distanceText(rangeMeters)}` : "-"}</td>
                      <td className="small">{t.session_id ? <>Guests ordering{t.session_opened_at ? ` · ${timeAgo(t.session_opened_at)}` : ""}{t.pending_orders ? <StatusChip tone="warning">{t.pending_orders} to accept</StatusChip> : null}</> : <span className="text-secondary">Empty</span>}</td>
                      <td className="text-end text-nowrap">
                        <Button size="sm" variant="secondary" className="me-1" leftIcon={<FaQrcode size={11} />} disabled={!qrLink(t.url, t.token) || t.state === "discontinued"} onClick={() => setShowQr(t)}>QR</Button>
                        <Button size="sm" variant="soft" leftIcon={<FaSlidersH size={11} />} onClick={() => setManage(t)}>Manage</Button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </Section>
      ))}

      {shown && (
        <QrModal who={shown === "pickup" ? { name: "Pickup", url: qrLink(pickup?.url ?? null, pickup?.token), floor: "Takeaway", state: pickup?.enabled ? "on" : "off" } : { name: shown.table_name, url: qrLink(shown.url, shown.token), floor: shown.floor_name, state: shown.state }}
          onClose={() => { setShowQr(null); setWantedClosed(true); }} onPrint={(i) => doPrint([i])}
          onRenew={async () => {
            const ok = await run(() => (shown === "pickup" ? api.renewPickup() : api.renewTable(shown.table_id)), { success: "The old printed QR no longer works.", successTitle: "New QR made" });
            if (ok) { await load(); setShowQr(null); setWantedClosed(true); }
          }} busy={busy} />
      )}
      {manage && <ManageModal api={api} table={manage} rangeMeters={rangeMeters} onClose={() => setManage(null)} onSaved={async () => { setManage(null); await load(); }} />}
      <ConfirmDialog open={renewAll} title="Make every QR new?" description="All printed table QR codes stop working at once. You must print and stick the new ones before guests can order again."
        confirmLabel="Make all new" danger submitting={busy} onCancel={() => setRenewAll(false)}
        onConfirm={async () => { const ok = await run(() => api.renewAll(), { success: "Print the new codes now.", successTitle: "All QR codes are new" }); if (ok) { setRenewAll(false); await load(); } }} />
    </div>
  );
}

function QrModal({ who, onClose, onPrint, onRenew, busy }: { who: { name: string; url: string | null; floor: string; state: QrState }; onClose: () => void; onPrint: (i: PrintItem) => void; onRenew: () => void; busy: boolean }) {
  const toast = useToast();
  const [askRenew, setAskRenew] = useState(false);
  const copy = async () => { try { await navigator.clipboard.writeText(who.url ?? ""); toast.success("Link copied.", "Copied"); } catch { toast.warning("Could not copy. Select the link and copy it by hand.", "Copy failed"); } };
  return (
    <Modal open onClose={onClose} title={`${who.name} QR`} description={who.floor} size="sm"
      footer={<><Button variant="warning-soft" onClick={() => setAskRenew(true)}>Make a new QR</Button><Button leftIcon={<FaPrint size={12} />} disabled={!who.url} onClick={() => who.url && onPrint({ title: who.name, subtitle: who.floor, url: who.url })}>Print</Button></>}>
      <div className="text-center">
        {who.url ? <div className="d-flex justify-content-center"><QrCodeSvg value={who.url} size={220} label={`QR code of ${who.name}`} /></div> : null}
        {who.state !== "on" && <p className="text-warning-emphasis small mt-2 mb-0">This QR is {STATE_LOOK[who.state].label.toLowerCase()}. Guests who scan it see a message instead of the menu.</p>}
        <div className="d-flex align-items-center gap-2 mt-3">
          <input className="fv-input" readOnly value={who.url ?? ""} aria-label="QR link" onFocus={(e) => e.currentTarget.select()} />
          <Button variant="secondary" iconOnly aria-label="Copy link" onClick={() => void copy()}><FaCopy size={12} /></Button>
        </div>
      </div>
      <ConfirmDialog open={askRenew} title="Make a new QR?" description="The printed QR stops working at once. Print and stick the new one before guests scan again." confirmLabel="Make new QR" danger submitting={busy}
        onCancel={() => setAskRenew(false)} onConfirm={() => { setAskRenew(false); onRenew(); }} />
    </Modal>
  );
}

const STATE_CHOICES: Array<{ value: QrState; label: string; help: string }> = [
  { value: "on", label: STATE_LOOK.on.label, help: STATE_LOOK.on.help },
  { value: "paused", label: STATE_LOOK.paused.label, help: STATE_LOOK.paused.help },
  { value: "off", label: STATE_LOOK.off.label, help: STATE_LOOK.off.help },
  { value: "discontinued", label: STATE_LOOK.discontinued.label, help: "Kill this printed QR for good (for example it was shared online)." },
];

function ManageModal({ api, table, rangeMeters, onClose, onSaved }: { api: QrApi; table: QrTable; rangeMeters: number | null; onClose: () => void; onSaved: () => void | Promise<void> }) {
  const { run, busy } = useAction();
  const [state, setState] = useState<QrState>(table.state);
  const [note, setNote] = useState(table.state_note ?? "");
  const [range, setRange] = useState(table.range_meters ? String(table.range_meters) : "");
  const [askRetire, setAskRetire] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const retired = table.state === "discontinued";

  const rangeNum = range.trim() === "" ? null : Number(range);
  const rangeBad = rangeNum !== null && (!Number.isInteger(rangeNum) || rangeNum < 10 || rangeNum > 1000);
  const changed = state !== table.state || (state === "paused" || state === "off" ? note.trim() !== (table.state_note ?? "") : false) || rangeNum !== table.range_meters;

  const save = async () => {
    if (rangeBad) return;
    const body: { state?: QrState; state_note?: string | null; range_meters?: number | null } = {};
    if (state !== table.state) body.state = state;
    if ((state === "paused" || state === "off")) body.state_note = note.trim() || null; else if (state === "on") body.state_note = null;
    if (rangeNum !== table.range_meters) body.range_meters = rangeNum;
    const ok = await run(() => api.setTable(table.table_id, body), {
      success: state === "discontinued" ? "This QR is retired for good." : `${table.table_name} saved.`, successTitle: "Saved", silent: true,
      onError: (m, e) => setFormError(qrErrorText(e instanceof ApiError ? e.code : undefined, m)),
    });
    if (ok) await onSaved();
  };

  if (retired) {
    return (
      <Modal open onClose={onClose} title={`${table.table_name} is retired`} size="sm" description="Its printed QR was killed for good. Make a new QR to use this table again."
        footer={<><Button variant="secondary" onClick={onClose}>Close</Button><Button loading={busy} onClick={async () => { const ok = await run(() => api.renewTable(table.table_id), { success: "Print the new QR and stick it on the table.", successTitle: "New QR made" }); if (ok) await onSaved(); }}>Make a new QR</Button></>}>
        <p className="mb-0 text-secondary small">The new QR starts as &ldquo;Taking orders&rdquo;.</p>
      </Modal>
    );
  }
  return (
    <Modal open onClose={onClose} title={`Manage ${table.table_name}`} size="lg" dismissible={!busy} dirty={changed}
      footer={<><Button variant="secondary" onClick={onClose} disabled={busy}>Cancel</Button><Button loading={busy} disabled={!changed || rangeBad} onClick={() => (state === "discontinued" ? setAskRetire(true) : void save())}>Save</Button></>}>
      <div className="d-flex flex-column gap-3">
        <FormField label="What guests can do">
          {() => <Choice label="QR state" value={state} onChange={setState} options={STATE_CHOICES} />}
        </FormField>
        {(state === "paused" || state === "off") && (
          <FormField label="Message for guests" optional hint="Shown on their phone, for example “Back in 10 minutes”.">
            {(p) => <input className="fv-input" {...p} value={note} maxLength={200} onChange={(e) => setNote(e.target.value)} />}
          </FormField>
        )}
        <FormField label="Own range for this table (metres)" optional error={rangeBad ? "Use 10 to 1000, or leave empty." : null}
          hint={rangeMeters ? `Empty means the restaurant's range of ${distanceText(rangeMeters)}. A garden or rooftop table may need a longer one.` : "Only used when the place check is on in the rules."}>
          {(p) => <input className="fv-input" {...p} inputMode="numeric" value={range} onChange={(e) => setRange(e.target.value.replace(/[^\d]/g, ""))} />}
        </FormField>
        {table.session_id && state !== "on" && state !== table.state ? <div className="alert alert-info mb-0" role="status">Guests are ordering at this table. Their phones are told at once and cannot send new orders.</div> : null}
        {formError && <div className="alert alert-danger mb-0" role="alert">{formError}</div>}
      </div>
      <ConfirmDialog open={askRetire} title="Retire this QR for good?" description="The printed QR stops working and cannot be switched back on. You can make a new QR for the table later." confirmLabel="Retire for good" danger submitting={busy}
        onCancel={() => setAskRetire(false)} onConfirm={() => { setAskRetire(false); void save(); }} />
    </Modal>
  );
}
