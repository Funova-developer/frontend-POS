"use client";

import { useCallback, useEffect, useState } from "react";
import { FaArrowDown, FaArrowUp, FaLock, FaMoon } from "react-icons/fa";
import type { BookGroup, BookPage, CashApi, Overview } from "../../lib/api/cashApi";
import { dayText, rulesLine } from "../../lib/cashText";
import { formatRupees } from "../../lib/money";
import Button from "../ui/Button";
import { ErrorState, LoadingState } from "../ui/StateBoxes";
import { LineRow } from "./BookTab";
import MoneyDialog, { type MoneyMode } from "./MoneyDialog";
import { errText, Money, timeOnly, when } from "./shared";
import { Card, Chip, COLOR, Grid, H, Line, noteStyle, Num, Tile, type Tone } from "./ui";

export type CashTab = "today" | "book" | "counters" | "handovers" | "day" | "rules";

const IN_ROWS: Array<[BookGroup, string]> = [["sales", "Cash sales at counters"], ["other", "Cash added by managers"], ["handovers", "Received from other outlets"], ["bank", "Taken out of the bank"], ["corrections", "Corrections"]];
const OUT_ROWS: Array<[BookGroup, string]> = [["expenses", "Expenses"], ["bank", "Deposited in the bank"], ["other", "Cash taken out"], ["handovers", "Sent to other outlets"], ["sales", "Cash given back to guests"], ["corrections", "Corrections"]];

/** The state of the outlet's cash right now: where the money is, where today's money came from and went, the open counters and the latest things that happened. */
export default function TodayTab({ api, refreshKey, onChanged, go }: { api: CashApi; refreshKey: number; onChanged: () => void; go: (tab: CashTab, shiftId?: string) => void }) {
  const [o, setO] = useState<Overview | null>(null);
  const [bk, setBk] = useState<BookPage | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [dialog, setDialog] = useState<MoneyMode | null>(null);
  const load = useCallback(async () => {
    try {
      const ov = await api.overview();
      const b = await api.book({ limit: 6, from: ov.business_date, to: ov.business_date });
      setO((prev) => (JSON.stringify(prev) === JSON.stringify(ov) ? prev : ov)); setBk((prev) => (JSON.stringify(prev) === JSON.stringify(b) ? prev : b)); setError(null);
    } catch (e) { setError(errText(e)); }
  }, [api]);
  useEffect(() => { const t = setTimeout(() => void load(), 0); return () => clearTimeout(t); }, [load, refreshKey]);

  if (error && !o) return <ErrorState message={error} onRetry={() => void load()} />;
  if (!o || !bk) return <LoadingState label="Counting the cash..." />;
  const pettyOn = o.settings.petty_enabled;
  const closed = o.day.status === "closed";
  const lowPetty = pettyOn && o.settings.petty_low_paise > 0 && o.petty_paise < o.settings.petty_low_paise;
  const run = o.auto_close.last_run;
  const grp = (g: BookGroup) => bk.summary.by_group.find((x) => x.group === g);
  const inRows = IN_ROWS.map(([g, label]) => ({ label, v: grp(g)?.in_paise ?? 0, n: grp(g)?.lines ?? 0 }));
  const outRows = OUT_ROWS.map(([g, label]) => ({ label, v: grp(g)?.out_paise ?? 0, n: grp(g)?.lines ?? 0 }));
  const shown = (rows: typeof inRows) => rows.filter((r, i) => r.v > 0 || i < 3);
  const allCash = o.main_paise + o.petty_paise + o.in_drawers_paise;

  return (
    <div className="d-flex flex-column gap-3">
      <div className="d-flex flex-wrap align-items-center gap-2">
        {o.auto_close.enabled ? <Chip tone="grey"><FaMoon size={10} />Closes by itself at {o.auto_close.time}</Chip> : <Chip tone="grey">Auto-close is off</Chip>}
        {closed ? <Chip tone="grey" size="md"><FaLock size={10} />Day closed</Chip> : <Chip tone="green" size="md">Day open</Chip>}
        <span style={{ fontSize: 13, color: COLOR.mute }}>{rulesLine(o.settings)}</span>
        {error && <Chip tone="amber">Not updating</Chip>}
      </div>

      {run && (run.problem || run.shifts_closed > 0) && (
        <div className={`fv-banner ${run.problem ? "fv-banner-warn" : ""}`} role="status">
          <span>
            <strong>{run.problem ? "Auto-close could not finish" : "Closed by itself"}</strong> for {dayText(run.business_date)}, {when(run.ran_at)}.{" "}
            {run.shifts_closed > 0 && <>{run.shifts_closed} {run.shifts_closed === 1 ? "counter" : "counters"} closed without a count, <Money paise={run.moved_to_safe_paise} /> moved to the safe. </>}
            {run.problem}
          </span>
        </div>
      )}

      <Grid min={220}>
        <Tile fill="theme" label="In the safe" value={formatRupees(o.main_paise)} hint="As the book says" />
        {pettyOn
          ? <Tile fill="amber" label="In the petty box" value={formatRupees(o.petty_paise)} right={lowPetty ? <span style={{ fontSize: 12, fontWeight: 700, background: "rgba(255,255,255,0.25)", padding: "2px 10px", borderRadius: 999 }}>Low</span> : undefined} hint={lowPetty ? `Below ${formatRupees(o.settings.petty_low_paise)}. Top it up from the safe.` : "For small daily spends"} />
          : <Tile fill="amber" label="Petty box" value="Not used" hint="The owner can switch it on in Rules" />}
        <Tile fill="teal" label="In the counters" value={formatRupees(o.in_drawers_paise)} hint={`${o.drawers.length} ${o.drawers.length === 1 ? "drawer" : "drawers"} open now`} />
        <Tile fill="dark" label="All cash in this outlet" value={formatRupees(allCash)} hint="Safe + petty box + counters" />
      </Grid>

      <Card pad="16px 22px">
        <div className="d-flex flex-wrap align-items-center gap-2" style={{ fontSize: 14 }}>
          <strong style={{ marginRight: 4 }}>How cash moves here</strong>
          <Chip tone="teal" size="md">Sale at a counter</Chip><span style={{ color: COLOR.mute }}>→ shift closes →</span>
          <Chip tone="blue" size="md">Safe</Chip><span style={{ color: COLOR.mute }}>→ bank, expenses, other outlets</span>
          {pettyOn && <><span style={{ color: COLOR.mute }}>·</span><Chip tone="amber" size="md">Petty box</Chip><span style={{ color: COLOR.mute }}>for small spends</span></>}
        </div>
      </Card>

      {o.can.move && (
        <div className="d-flex flex-wrap gap-2 align-items-center">
          <Button leftIcon={<FaArrowDown />} onClick={() => setDialog("add")} disabled={closed}>Add cash</Button>
          <Button leftIcon={<FaArrowUp />} variant="secondary" onClick={() => setDialog("takeOut")} disabled={closed}>Take cash out</Button>
          <Button variant="secondary" onClick={() => setDialog("bank")} disabled={closed}>Deposit in bank</Button>
          {pettyOn && <Button variant="secondary" onClick={() => setDialog("transfer")} disabled={closed}>Move between safe and petty box</Button>}
          {o.can.adjust && <Button variant="ghost" onClick={() => setDialog("adjust")} disabled={closed}>Correct a balance</Button>}
          {closed && <span style={{ fontSize: 13, color: COLOR.mute }}>The day is closed. Open it again from &ldquo;Close the day&rdquo; to move cash.</span>}
        </div>
      )}

      <Grid min={380}>
        <Card>
          <H right={<span style={{ fontSize: 20, fontWeight: 700, color: COLOR.good }}>+{formatRupees(bk.summary.came_in_paise)}</span>} sub="Where today's money came from">Came in today</H>
          {shown(inRows).map((r, i) => <Line key={r.label} first={i === 0} muted={r.v === 0} right={formatRupees(r.v)}>{r.label}{r.n > 0 && <span style={{ color: COLOR.mute }}> · {r.n} {r.n === 1 ? "entry" : "entries"}</span>}</Line>)}
          <div style={{ marginTop: 8 }}><Button variant="ghost" size="sm" onClick={() => go("book")}>See every sale in the cash book</Button></div>
        </Card>
        <Card>
          <H right={<span style={{ fontSize: 20, fontWeight: 700, color: COLOR.bad }}>−{formatRupees(bk.summary.went_out_paise)}</span>} sub="Where today's money went">Went out today</H>
          {shown(outRows).map((r, i) => <Line key={r.label} first={i === 0} muted={r.v === 0} right={formatRupees(r.v)}>{r.label}{r.n > 0 && <span style={{ color: COLOR.mute }}> · {r.n} {r.n === 1 ? "entry" : "entries"}</span>}</Line>)}
          <div style={{ marginTop: 8 }}><Button variant="ghost" size="sm" onClick={() => go("book")}>See every expense with its bill</Button></div>
        </Card>
      </Grid>

      <Card>
        <H right={<Button size="sm" variant="ghost" onClick={() => go("counters")}>All counters</Button>}>Counters open right now</H>
        {!o.drawers.length ? <p style={{ fontSize: 14, color: COLOR.mute, margin: "8px 0 0" }}>No counter is open. When a cashier opens a shift, the drawer shows up here, live.</p> : (
          <Grid min={320} gap={14}>
            {o.drawers.map((d) => (
              <button key={d.shift_id} type="button" onClick={() => go("counters", d.shift_id)} className="bg-transparent" style={{ textAlign: "left", border: `1px solid ${d.forgotten ? COLOR.bad : COLOR.line}`, borderRadius: 12, padding: "16px 18px", marginTop: 8 }}>
                <div className="d-flex justify-content-between align-items-center"><div style={{ fontWeight: 700, fontSize: 16 }}>{d.register_name}</div>{d.forgotten ? <Chip tone="red">Not closed since {d.business_date}</Chip> : <Chip tone="teal">Open since {timeOnly(d.opened_at)}</Chip>}</div>
                <div style={{ fontSize: 13, color: COLOR.mute, margin: "2px 0 12px" }}>{d.cashier_name ?? "Cashier"}</div>
                <Line first right={formatRupees(d.opening_cash_paise)}><span style={{ color: COLOR.mute }}>Started with</span></Line>
                <Line first right={formatRupees(d.cash_taken_paise)}><span style={{ color: COLOR.mute }}>Cash sales</span></Line>
                <div className="d-flex justify-content-between" style={{ fontSize: 15, padding: "8px 0 0", borderTop: `1px solid ${COLOR.line}`, marginTop: 6 }}><strong>Should hold</strong><Num size={18}>{formatRupees(d.expected_cash_paise)}</Num></div>
              </button>
            ))}
          </Grid>
        )}
      </Card>

      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(340px, 1fr))", gap: 16, alignItems: "start" }}>
        <Card style={{ gridColumn: "span 2" }}>
          <H right={<Button size="sm" variant="ghost" onClick={() => go("book")}>Open cash book</Button>}>Latest movements</H>
          {!bk.data.length ? <p style={{ fontSize: 14, color: COLOR.mute, margin: "8px 0 0" }}>Nothing yet today. Every sale, expense and cash move will be listed here with who did it.</p> : bk.data.map((l) => <LineRow key={l.id} l={l} />)}
        </Card>
        <div className="d-flex flex-column gap-3">
          <Card pad="20px 22px">
            <H>Needs a look{o.attention.length > 0 && ` · ${o.attention.length}`}</H>
            {!o.attention.length ? <div style={{ fontSize: 14, color: COLOR.mute, paddingTop: 6 }}>Nothing. All counters and boxes are in order.</div> : o.attention.map((a, i) => {
              const t: Tone = a.severity === "critical" ? "red" : a.severity === "warning" ? "amber" : "blue";
              const target = a.code === "HANDOVER_WAITING" ? () => go("handovers") : a.code === "DAY_CLOSED" ? () => go("day") : a.shift_id ? () => go("counters", a.shift_id) : undefined;
              return (
                <div key={`${a.code}-${i}`} className="d-flex align-items-start gap-2" style={{ padding: "10px 0", borderTop: `1px solid ${COLOR.line}` }}>
                  <Chip tone={t}>{a.severity === "critical" ? "Act now" : a.severity === "warning" ? "Check" : "Note"}</Chip>
                  <span style={{ fontSize: 14, flex: 1 }}>{a.text}</span>
                  {target && <Button size="sm" variant="ghost" onClick={target}>Open</Button>}
                </div>
              );
            })}
          </Card>
          <Card pad="18px 22px" style={noteStyle}>
            <div style={{ fontSize: 15, fontWeight: 700 }}>Books are checked</div>
            <div style={{ fontSize: 14, marginTop: 6, color: COLOR.mute }}>Every entry is chained to the one before it, so nothing can be changed or deleted afterwards. A mistake is fixed with a new line.</div>
          </Card>
        </div>
      </div>

      {dialog && <MoneyDialog api={api} mode={dialog} open onClose={() => setDialog(null)} onDone={() => { onChanged(); void load(); }} pettyOn={pettyOn} main={o.main_paise} petty={o.petty_paise} />}
    </div>
  );
}
