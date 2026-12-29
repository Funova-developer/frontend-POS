"use client";

import { useCallback, useEffect, useState } from "react";
import { FaPaperPlane } from "react-icons/fa";
import type { CashApi, Handover } from "../../lib/api/cashApi";
import { formatRupees } from "../../lib/money";
import { useAction } from "../../lib/useAction";
import Button from "../ui/Button";
import ConfirmDialog from "../ui/ConfirmDialog";
import FormField from "../ui/FormField";
import Modal from "../ui/Modal";
import Select from "../ui/Select";
import { EmptyState, ErrorState, LoadingState, PagedControls } from "../ui/StateBoxes";
import { errText, Money, RupeeInput, useActionKey, useRupees, when } from "./shared";
import { Card, Chip, COLOR, Grid, Num } from "./ui";

const STATUS_TEXT = { pending: "On the way", received: "Received", cancelled: "Taken back" } as const;

/** Cash sent between outlets. It leaves the sender's safe at once, and reaches the other safe only when somebody there counts it. */
export default function HandoversTab({ api, outletId, refreshKey, onChanged, safePaise, closed }: { api: CashApi; outletId: string; refreshKey: number; onChanged: () => void; safePaise: number; closed: boolean }) {
  const [rows, setRows] = useState<Handover[] | null>(null);
  const [meta, setMeta] = useState({ pages: 1, total: 0, limit: 20 });
  const [page, setPage] = useState(1);
  const [status, setStatus] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [send, setSend] = useState(false);
  const [receive, setReceive] = useState<Handover | null>(null);
  const [cancel, setCancel] = useState<Handover | null>(null);
  const { busy, run } = useAction();
  const [cancelError, setCancelError] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      const r = await api.handovers({ page, limit: meta.limit, status: status || undefined });
      setRows(r.data); setMeta((m) => ({ ...m, pages: r.meta.pages, total: r.meta.total })); setError(null);
    } catch (e) { setError(errText(e)); }
  }, [api, page, meta.limit, status]);
  useEffect(() => { const t = setTimeout(() => void load(), 0); return () => clearTimeout(t); }, [load, refreshKey]);

  if (error && !rows) return <ErrorState message={error} onRetry={() => void load()} />;
  if (!rows) return <LoadingState label="Loading the cash between outlets..." />;
  const done = () => { onChanged(); void load(); };
  const pending = rows.filter((h) => h.status === "pending");
  return (
    <div className="d-flex flex-column gap-3">
      <div className="d-flex flex-wrap justify-content-between gap-2">
        <div style={{ width: 200 }}><Select value={status} onValueChange={(v) => { setStatus(v); setPage(1); }} aria-label="Status" options={[{ value: "", label: "All" }, { value: "pending", label: "On the way" }, { value: "received", label: "Received" }, { value: "cancelled", label: "Taken back" }]} /></div>
        <Button leftIcon={<FaPaperPlane />} onClick={() => setSend(true)} disabled={closed}>Send cash to another outlet</Button>
      </div>
      {pending.length > 0 && (
        <div>
          <div style={{ fontSize: 12.5, fontWeight: 700, letterSpacing: "0.06em", textTransform: "uppercase", color: COLOR.mute, marginBottom: 8 }}>Waiting · {pending.length}</div>
          <Grid min={420} gap={14}>
            {pending.map((h) => {
              const incoming = h.to_outlet_id === outletId;
              return (
                <Card key={h.id} pad="18px 22px" style={{ borderLeft: `5px solid ${incoming ? COLOR.good : COLOR.way}` }}>
                  <div className="d-flex flex-wrap gap-2 mb-2"><Chip tone="purple">On the way</Chip><Chip tone={incoming ? "green" : "blue"}>{incoming ? "Incoming" : "Outgoing"}</Chip></div>
                  <div className="d-flex justify-content-between align-items-start gap-3">
                    <div style={{ fontWeight: 700, fontSize: 16 }}>{h.from_outlet_name} <span style={{ color: COLOR.mute }}>→</span> {h.to_outlet_name}</div>
                    <Num size={26}><Money paise={h.amount_paise} /></Num>
                  </div>
                  <div style={{ fontSize: 13.5, color: COLOR.mute, marginTop: 6 }}>Sent by <strong style={{ color: COLOR.ink }}>{h.created_by_name ?? "-"}</strong> · {when(h.created_at)}</div>
                  {h.note && <div style={{ fontSize: 13.5, fontStyle: "italic", color: COLOR.mute }}>&ldquo;{h.note}&rdquo;</div>}
                  <div className="mt-3">
                    {incoming ? <Button size="sm" onClick={() => setReceive(h)} disabled={closed}>Count it and put it in the safe</Button>
                      : <Button size="sm" variant="secondary" onClick={() => { setCancelError(null); setCancel(h); }} disabled={closed}>Take it back</Button>}
                  </div>
                </Card>
              );
            })}
          </Grid>
        </div>
      )}
      {!rows.length ? <Card><EmptyState title="No cash sent or received yet" description="When cash goes to another outlet, it is on the way until somebody there counts it. Both outlets see it here." /></Card> : (
        <div>
          <div style={{ fontSize: 12.5, fontWeight: 700, letterSpacing: "0.06em", textTransform: "uppercase", color: COLOR.mute, margin: "4px 0 8px" }}>History</div>
          <div className="d-flex flex-column gap-3">
            {rows.filter((h) => h.status !== "pending").map((h) => {
              const incoming = h.to_outlet_id === outletId;
              const short = h.status === "received" && !!h.shortfall_paise;
              return (
                <Card key={h.id} pad="18px 22px">
                  <div className="d-flex justify-content-between align-items-start gap-3">
                    <div style={{ minWidth: 0 }}>
                      <div className="d-flex flex-wrap gap-2 mb-2">
                        <Chip tone={h.status === "received" ? "green" : "grey"}>{STATUS_TEXT[h.status]}</Chip>
                        <Chip tone={incoming ? "green" : "blue"}>{incoming ? "Incoming" : "Outgoing"}</Chip>
                      </div>
                      <div style={{ fontWeight: 700, fontSize: 16 }}>{h.from_outlet_name} <span style={{ color: COLOR.mute }}>→</span> {h.to_outlet_name}</div>
                      <div style={{ fontSize: 13.5, color: COLOR.mute, marginTop: 6 }}>Sent by <strong style={{ color: COLOR.ink }}>{h.created_by_name ?? "-"}</strong> · {when(h.created_at)}</div>
                      {h.note && <div style={{ fontSize: 13.5, fontStyle: "italic", color: COLOR.mute }}>&ldquo;{h.note}&rdquo;</div>}
                      {h.status === "received" && <div style={{ fontSize: 13.5, color: COLOR.mute }}>Received by <strong style={{ color: COLOR.ink }}>{h.received_by_name ?? "-"}</strong> · {when(h.received_at)}{h.receive_note ? ` · ${h.receive_note}` : ""}</div>}
                      {h.status === "cancelled" && h.cancel_reason && <div style={{ fontSize: 13.5, color: COLOR.mute }}>Taken back: {h.cancel_reason}</div>}
                    </div>
                    <div className="text-end" style={{ flex: "none" }}>
                      <Num size={26}><Money paise={h.amount_paise} /></Num>
                      {h.status === "received" && <div style={{ fontSize: 13, fontWeight: 600, color: short ? COLOR.bad : COLOR.good }}>{short ? `${formatRupees(h.shortfall_paise ?? 0)} less arrived` : "matched"}</div>}
                    </div>
                  </div>
                </Card>
              );
            })}
          </div>
        </div>
      )}
      {meta.pages > 1 && <PagedControls page={page} pages={meta.pages} total={meta.total} limit={meta.limit} onPageChange={setPage} />}
      {send && <SendDialog api={api} safePaise={safePaise} onClose={() => setSend(false)} onDone={done} />}
      {receive && <ReceiveDialog api={api} h={receive} onClose={() => setReceive(null)} onDone={done} />}
      <ConfirmDialog open={!!cancel} title="Take this cash back?" confirmLabel="Take it back" requireReason reasonLabel="Why?" submitting={busy} error={cancelError}
        description={cancel ? `${formatRupees(cancel.amount_paise)} that is on its way to ${cancel.to_outlet_name} comes back into your safe. Do this only if it was not handed over yet.` : ""}
        onCancel={() => setCancel(null)}
        onConfirm={async ({ reason }) => {
          if (!cancel) return;
          setCancelError(null);
          const ok = await run(() => api.cancelHandover(cancel.id, reason ?? ""), { silent: true, success: "The cash is back in the safe", onError: (_m, e) => setCancelError(errText(e)) });
          if (ok) { setCancel(null); done(); }
        }} />
    </div>
  );
}

function SendDialog({ api, safePaise, onClose, onDone }: { api: CashApi; safePaise: number; onClose: () => void; onDone: () => void }) {
  const { busy, run } = useAction();
  const k = useActionKey();
  const [targets, setTargets] = useState<Array<{ id: string; name: string; code: string | null }> | null>(null);
  const [to, setTo] = useState(""); const [note, setNote] = useState("");
  const amount = useRupees();
  const [error, setError] = useState<string | null>(null);
  useEffect(() => { api.handoverTargets().then(setTargets).catch((e) => { setTargets([]); setError(errText(e)); }); }, [api]);
  const tooMuch = amount.paise !== null && amount.paise > safePaise;
  const ok = !!to && amount.paise !== null && amount.paise > 0 && !tooMuch && note.trim().length >= 3;
  const submit = async () => {
    setError(null);
    const r = await run(() => api.sendHandover({ to_outlet_id: to, amount_paise: amount.paise as number, note: note.trim() }, k.key()), { silent: true, success: "Cash sent. It stays on the way until it is counted.", onError: (_m, e) => setError(errText(e)) });
    if (r) { k.renew(); onDone(); onClose(); }
  };
  return (
    <Modal open onClose={onClose} title="Send cash to another outlet" description="It leaves your safe now. The other outlet counts it when it arrives, and then it goes into their safe." dismissible={!busy} dirty={amount.text !== "" || note !== ""}
      footer={<><Button variant="secondary" onClick={onClose} disabled={busy}>Cancel</Button><Button onClick={() => void submit()} loading={busy} disabled={!ok || busy}>Send cash</Button></>}>
      <div className="d-flex flex-column gap-3">
        {error && <div className="alert alert-danger py-2 px-3 mb-0" role="alert" style={{ fontSize: "0.85rem" }}>{error}</div>}
        {targets && !targets.length && !error && <div className="fv-banner fv-banner-warn">There is no other outlet to send cash to.</div>}
        <FormField label="Send to" required>{(p) => <Select id={p.id} value={to} onValueChange={setTo} placeholder="Choose an outlet" options={(targets ?? []).map((t) => ({ value: t.id, label: t.name, description: t.code ?? undefined }))} aria-label="Outlet" />}</FormField>
        <FormField label="Amount" required error={amount.invalid ? "Type an amount like 5000" : tooMuch ? `There is only ${formatRupees(safePaise)} in the safe.` : null} hint={`In the safe now: ${formatRupees(safePaise)}`}>{(p) => <RupeeInput {...p} value={amount.text} onChange={amount.setText} invalid={amount.invalid || tooMuch} />}</FormField>
        <FormField label="What is it for?" required hint="For example: float for the weekend.">{(p) => <input {...p} className="fv-input" value={note} maxLength={400} onChange={(e) => setNote(e.target.value)} />}</FormField>
      </div>
    </Modal>
  );
}

function ReceiveDialog({ api, h, onClose, onDone }: { api: CashApi; h: Handover; onClose: () => void; onDone: () => void }) {
  const { busy, run } = useAction();
  const counted = useRupees(String(h.amount_paise / 100));
  const [note, setNote] = useState("");
  const [error, setError] = useState<string | null>(null);
  const less = counted.paise !== null && counted.paise < h.amount_paise;
  const more = counted.paise !== null && counted.paise > h.amount_paise;
  const ok = counted.paise !== null && !more && (!less || note.trim().length >= 3);
  const submit = async () => {
    setError(null);
    const r = await run(() => api.receiveHandover(h.id, { received_paise: counted.paise as number, note: note.trim() || undefined }), { silent: true, success: "Cash received into the safe", onError: (_m, e) => setError(errText(e)) });
    if (r) { onDone(); onClose(); }
  };
  return (
    <Modal open onClose={onClose} title="Count the cash" description={`${h.from_outlet_name ?? "Another outlet"} sent ${formatRupees(h.amount_paise)}${h.note ? `: ${h.note}` : ""}. Count what you really got.`} dismissible={!busy}
      footer={<><Button variant="secondary" onClick={onClose} disabled={busy}>Cancel</Button><Button onClick={() => void submit()} loading={busy} disabled={!ok || busy}>Put it in the safe</Button></>}>
      <div className="d-flex flex-column gap-3">
        {error && <div className="alert alert-danger py-2 px-3 mb-0" role="alert" style={{ fontSize: "0.85rem" }}>{error}</div>}
        <FormField label="Cash you counted" required error={counted.invalid ? "Type an amount like 5000" : more ? `More than ${formatRupees(h.amount_paise)} cannot be received.` : null}>{(p) => <RupeeInput {...p} value={counted.text} onChange={counted.setText} invalid={counted.invalid || more} autoFocus />}</FormField>
        {less && <div className="fv-banner fv-banner-warn" role="status">{formatRupees(h.amount_paise - (counted.paise ?? 0))} less than what was sent. Write what happened. Both outlets will see it.</div>}
        <FormField label={less ? "What happened?" : "Note"} required={less} optional={!less}>{(p) => <input {...p} className="fv-input" value={note} maxLength={400} onChange={(e) => setNote(e.target.value)} />}</FormField>
      </div>
    </Modal>
  );
}
