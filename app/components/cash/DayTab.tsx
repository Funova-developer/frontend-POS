"use client";

import { useCallback, useEffect, useState } from "react";
import { FaArrowDown, FaArrowUp, FaCheck, FaLock, FaLockOpen, FaMoon } from "react-icons/fa";
import type { CashApi, DayDoc } from "../../lib/api/cashApi";
import { cleanCounts, type Counts, dayText, denominationTotalPaise } from "../../lib/cashText";
import { formatRupees } from "../../lib/money";
import { useAction } from "../../lib/useAction";
import Button from "../ui/Button";
import ConfirmDialog from "../ui/ConfirmDialog";
import DatePicker from "../ui/DatePicker";
import FormField from "../ui/FormField";
import Modal from "../ui/Modal";
import { ErrorState, LoadingState } from "../ui/StateBoxes";
import CountCard, { Seg } from "./CountCard";
import Denominations from "./Denominations";
import { cardStyle, Chip, COLOR, errorStyle, Figure, Grid, noteStyle, Tile, td, th, tint } from "./ui";
import { errText, Money, RupeeInput, useRupees, when } from "./shared";

const Diff = ({ paise }: { paise: number | null }) => paise === null ? <span>-</span> : paise === 0 ? <Chip tone="green">Matches</Chip> : <Chip tone={paise < 0 ? "red" : "amber"}>{paise < 0 ? "Short" : "Over"} {formatRupees(Math.abs(paise))}</Chip>;

/** The end of the business day: count the safe and the petty box, compare with the book, and lock the day. */
const box: React.CSSProperties = { ...cardStyle, padding: "20px 24px" };

export default function DayTab({ api, refreshKey, onChanged, canClose, canReopen, pettyOn, businessDate, autoClose, go }: {
  api: CashApi; refreshKey: number; onChanged: () => void; canClose: boolean; canReopen: boolean; pettyOn: boolean; businessDate: string; autoClose: { enabled: boolean; time: string }; go: (tab: "counters") => void;
}) {
  const [date, setDate] = useState(businessDate);
  const [d, setD] = useState<DayDoc | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [closing, setClosing] = useState(false);
  const [reopen, setReopen] = useState(false);
  const [reopenError, setReopenError] = useState<string | null>(null);
  const { busy, run } = useAction();
  const load = useCallback(async () => { try { setD(await api.day(date)); setError(null); } catch (e) { setError(errText(e)); } }, [api, date]);
  useEffect(() => { const t = setTimeout(() => void load(), 0); return () => clearTimeout(t); }, [load, refreshKey]);

  if (error && !d) return <ErrorState message={error} onRetry={() => void load()} />;
  if (!d) return <LoadingState label="Loading the day..." />;
  const closed = d.status === "closed";
  const isCurrent = date === businessDate;
  return (
    <div className="d-flex flex-column gap-3">
      <div className="d-flex flex-wrap align-items-end justify-content-between gap-2">
        <div className="d-flex align-items-end gap-2">
          <label className="d-flex flex-column gap-1" style={{ fontSize: 12.5, fontWeight: 600, color: COLOR.mute, width: 220 }}>Day<DatePicker value={date} max={businessDate} onChange={(v) => v && setDate(v)} aria-label="Day" /></label>
          {!isCurrent && <Button size="sm" variant="ghost" onClick={() => setDate(businessDate)}>Back to today</Button>}
        </div>
        <div className="d-flex align-items-center gap-2">
          <Chip tone={closed ? "grey" : "green"} size="md">{closed ? (d.auto_closed ? "Closed by itself" : "Closed") : "Open"}</Chip>
          {!closed && canClose && <Button leftIcon={<FaLock />} onClick={() => setClosing(true)}>Close this day</Button>}
          {closed && canReopen && isCurrent && <Button leftIcon={<FaLockOpen />} variant="soft" onClick={() => { setReopenError(null); setReopen(true); }}>Open this day again</Button>}
          {closed && !isCurrent && <span className="text-secondary" style={{ fontSize: "0.78rem" }}>A day can only be opened again on the same day.</span>}
        </div>
      </div>
      <div style={{ fontSize: 20, fontWeight: 700 }}>{dayText(d.business_date)}</div>

      <Grid min={220}>
        <Tile fill="theme" label="Safe at the start" value={formatRupees(d.opening_main_paise)} />
        <Figure icon={<FaArrowDown />} color={COLOR.good} label="Came in" value={`+${formatRupees(d.came_in_paise)}`} hint="Sales, cash added, other outlets" />
        <Figure icon={<FaArrowUp />} color={COLOR.bad} label="Went out" value={`−${formatRupees(d.went_out_paise)}`} hint="Expenses, bank, cash taken out" />
        <Tile fill="dark" label={closed ? "Book at closing" : "Book says now"} value={formatRupees((closed ? d.book_main_paise : d.book_now_main_paise) ?? 0)} hint={`${d.entries} entries`} />
      </Grid>

      <div>
        <div style={{ fontSize: 17, fontWeight: 700, marginBottom: 10 }}>{closed ? "How this day ended" : "Closing this day, step by step"}</div>
        {(() => {
          const steps = [
            { ok: d.shifts_open === 0, title: d.shifts_open === 0 ? `All ${d.shifts_closed} ${d.shifts_closed === 1 ? "counter is" : "counters are"} closed` : `${d.shifts_open} ${d.shifts_open === 1 ? "counter is" : "counters are"} still open`,
              help: d.shifts_open === 0 ? (d.shifts_with_difference ? `${d.shifts_with_difference} had a difference. Look at them under Counters.` : "No difference found.") : "Every counter must be counted and closed first.", action: d.shifts_open > 0 && !closed ? () => go("counters") : undefined, actionLabel: "Open Counters" },
            { ok: closed, title: closed ? "The safe" + (pettyOn ? " and the petty box were counted" : " was counted") : "Count the safe" + (pettyOn ? " and the petty box" : ""), help: closed ? `Book ${d.book_main_paise === null ? "-" : formatRupees(d.book_main_paise)}, counted ${d.counted_main_paise === null ? "-" : formatRupees(d.counted_main_paise)}.` : "Count what is really there. A difference is saved as its own entry with your reason." },
            { ok: closed, title: closed ? "The day is locked" : "The day gets locked", help: closed ? "No cash can move on this day until it is opened again, and that is possible only on the same day." : "After this, nothing can be added or taken out of this day." },
          ];
          const current = closed ? -1 : steps.findIndex((x) => !x.ok);
          return (
            <Grid min={290} gap={14}>
              {steps.map((st, i) => {
                const color = st.ok ? COLOR.good : i === current ? "var(--accent)" : COLOR.mute;
                return (
                  <div key={i} style={{ ...cardStyle, padding: "18px 20px", height: "100%", display: "flex", flexDirection: "column", gap: 10, background: st.ok ? tint(COLOR.good, 9) : undefined, border: `1px solid ${st.ok ? tint(COLOR.good, 38) : i === current ? "var(--accent)" : COLOR.line}`, boxShadow: i === current ? "0 0 0 3px var(--accent-soft)" : undefined }}>
                    <div className="d-flex align-items-center justify-content-between gap-2">
                      <span style={{ width: 36, height: 36, borderRadius: 12, display: "inline-flex", alignItems: "center", justifyContent: "center", fontWeight: 700, fontSize: 15, background: st.ok ? tint(COLOR.good, 24) : "transparent", border: st.ok ? "none" : `1.5px solid ${color}`, color }}>{st.ok ? <FaCheck size={13} /> : i + 1}</span>
                      <Chip tone={st.ok ? "green" : i === current ? "blue" : "grey"}>{st.ok ? "Done" : i === current ? "Next" : "Waiting"}</Chip>
                    </div>
                    <div style={{ fontSize: 16, fontWeight: 700, lineHeight: 1.3 }}>{st.title}</div>
                    <div style={{ fontSize: 13.5, color: COLOR.mute, flexGrow: 1 }}>{st.help}</div>
                    {st.action && <div><Button size="sm" onClick={st.action}>{st.actionLabel}</Button></div>}
                  </div>
                );
              })}
            </Grid>
          );
        })()}
        <div className="d-flex align-items-start gap-2" style={{ ...noteStyle, padding: "12px 16px", marginTop: 14, fontSize: 13.5 }}>
          <FaMoon style={{ color: "var(--accent)", marginTop: 3, flex: "none" }} />
          <span>{autoClose.enabled ? `If nobody closes it, the system closes this day by itself at ${autoClose.time}: forgotten counters go to the safe as the book expects, marked not counted. The day report then goes to the owner.` : "Auto-close is off. The owner can switch it on in Rules."}</span>
        </div>
      </div>

      {closed && (
        <div style={box}>
          <div className="fw-bold mb-2">How the day was closed</div>
          <div className="table-responsive">
            <table style={{ width: "100%", borderCollapse: "collapse" }}>
              <thead><tr><th style={th}>Box</th><th style={{ ...th, textAlign: "right" }}>Book said</th><th style={{ ...th, textAlign: "right" }}>Counted</th><th style={th}>Result</th></tr></thead>
              <tbody>
                <tr><td style={{ ...td, fontWeight: 600 }}>Safe</td><td style={{ ...td, textAlign: "right" }}><Money paise={d.book_main_paise} /></td><td style={{ ...td, textAlign: "right" }}><Money paise={d.counted_main_paise} strong /></td><td style={td}><Diff paise={d.variance_main_paise} /></td></tr>
                {pettyOn && <tr><td style={{ ...td, fontWeight: 600 }}>Petty box</td><td style={{ ...td, textAlign: "right" }}><Money paise={d.book_petty_paise} /></td><td style={{ ...td, textAlign: "right" }}><Money paise={d.counted_petty_paise} strong /></td><td style={td}><Diff paise={d.variance_petty_paise} /></td></tr>}
              </tbody>
            </table>
          </div>
          <p className="mb-0 mt-2 text-secondary" style={{ fontSize: "0.85rem" }}>Closed by {d.closed_by_name ?? "-"} on {when(d.closed_at)}.{d.note ? ` Note: ${d.note}` : ""}</p>
        </div>
      )}

      {d.events.length > 0 && (
        <div style={box}>
          <div className="fw-bold mb-2">What happened to this day</div>
          {d.events.map((e, i) => (
            <div key={i} className="py-1 border-top" style={{ fontSize: "0.88rem" }}>
              <strong>{e.kind === "closed" ? "Closed" : "Opened again"}</strong> by {e.by_name ?? "-"}, {when(e.at)}{e.reason ? <span className="text-secondary">: {e.reason}</span> : null}
            </div>
          ))}
        </div>
      )}

      {closing && <CloseDialog api={api} d={d} pettyOn={pettyOn} onClose={() => setClosing(false)} onDone={() => { onChanged(); void load(); }} />}
      <ConfirmDialog open={reopen} title="Open this day again?" confirmLabel="Open the day" requireReason reasonLabel="Why?" submitting={busy} error={reopenError}
        description="Cash can then move on this day again. You will have to close it again. The first closing stays in the history."
        onCancel={() => setReopen(false)}
        onConfirm={async ({ reason }) => {
          setReopenError(null);
          const ok = await run(() => api.reopenDay(d.business_date, reason ?? ""), { silent: true, success: "The day is open again", onError: (_m, e) => setReopenError(errText(e)) });
          if (ok) { setReopen(false); onChanged(); void load(); }
        }} />
    </div>
  );
}

function CloseDialog({ api, d, pettyOn, onClose, onDone }: { api: CashApi; d: DayDoc; pettyOn: boolean; onClose: () => void; onDone: () => void }) {
  const { busy, run } = useAction();
  const main = useRupees(); const petty = useRupees();
  const [useNotes, setUseNotes] = useState(false);
  const [mainNotes, setMainNotes] = useState<Counts>({}); const [pettyNotes, setPettyNotes] = useState<Counts>({});
  const [note, setNote] = useState("");
  const [error, setError] = useState<string | null>(null);
  const mainPaise = useNotes ? denominationTotalPaise(mainNotes) : main.paise;
  const pettyPaise = !pettyOn ? 0 : useNotes ? denominationTotalPaise(pettyNotes) : petty.paise;
  const ready = mainPaise !== null && (!pettyOn || pettyPaise !== null) && (useNotes || (!main.invalid && !petty.invalid));
  const diffMain = mainPaise === null ? null : mainPaise - d.book_now_main_paise;
  const diffPetty = pettyPaise === null || !pettyOn ? null : pettyPaise - d.book_now_petty_paise;
  const anyDiff = (diffMain ?? 0) !== 0 || (diffPetty ?? 0) !== 0;
  const needNote = anyDiff && note.trim().length < 3;
  const submit = async () => {
    setError(null);
    const r = await run(() => api.closeDay({
      business_date: d.business_date, counted_main_paise: mainPaise as number, ...(pettyOn ? { counted_petty_paise: pettyPaise as number } : {}),
      ...(useNotes ? { denominations: { main: cleanCounts(mainNotes), ...(pettyOn ? { petty: cleanCounts(pettyNotes) } : {}) } } : {}), note: note.trim() || undefined,
    }), { silent: true, success: "The day is closed", onError: (_m, e) => setError(errText(e)) });
    if (r) { onDone(); onClose(); }
  };
  return (
    <Modal open onClose={onClose} size="lg" title="Close the day" description="Count what is really in the safe and the petty box, then compare with the book. Any difference is saved as its own entry, so the book matches again." dismissible={!busy} dirty={main.text !== "" || petty.text !== ""}
      footer={<><Button variant="secondary" onClick={onClose} disabled={busy}>Cancel</Button><Button onClick={() => void submit()} loading={busy} disabled={!ready || needNote || busy}>Close the day</Button></>}>
      <div className="d-flex flex-column gap-3">
        {error && <div role="alert" style={errorStyle}>{error}</div>}
        <Seg label="How to count" value={useNotes ? "notes" : "total"} onChange={(v) => setUseNotes(v === "notes")} options={[{ value: "total", label: "Type the totals" }, { value: "notes", label: "Count notes and coins" }]} />
        <div className="row g-3">
          <div className={pettyOn ? "col-12 col-lg-6" : "col-12"}>
            <CountCard title="Safe" expected={d.book_now_main_paise} counted={mainPaise} />
            <div className="mt-3">{useNotes ? <Denominations value={mainNotes} onChange={setMainNotes} hideTotal /> : (
              <FormField label="Cash counted in the safe" required error={main.invalid ? "Type an amount like 25000" : null}>{(p) => <RupeeInput {...p} value={main.text} onChange={main.setText} invalid={main.invalid} autoFocus />}</FormField>
            )}</div>
          </div>
          {pettyOn && (
            <div className="col-12 col-lg-6">
              <CountCard title="Petty box" expected={d.book_now_petty_paise} counted={pettyPaise} />
              <div className="mt-3">{useNotes ? <Denominations value={pettyNotes} onChange={setPettyNotes} hideTotal /> : (
                <FormField label="Cash counted in the petty box" required error={petty.invalid ? "Type an amount like 1500" : null}>{(p) => <RupeeInput {...p} value={petty.text} onChange={petty.setText} invalid={petty.invalid} />}</FormField>
              )}</div>
            </div>
          )}
        </div>
        <FormField label={anyDiff ? "What happened to the difference?" : "Note"} required={anyDiff} optional={!anyDiff} hint={anyDiff ? "It is saved with the day and every manager sees it." : undefined}>
          {(p) => <input {...p} className="fv-input" value={note} maxLength={400} onChange={(e) => setNote(e.target.value)} />}
        </FormField>
      </div>
    </Modal>
  );
}
