"use client";

import { useCallback, useEffect, useState } from "react";
import { FaFingerprint } from "react-icons/fa";
import type { AttendanceApi, Me, Recorded } from "../../lib/api/attendanceApi";
import { dateTimeText, longDay, minutesText, SOURCE_TEXT, STATUS_TEXT, timeText } from "../../lib/attendanceText";
import { todayYmd } from "../../lib/cashText";
import { useAction } from "../../lib/useAction";
import Button from "../ui/Button";
import { ErrorState, LoadingState } from "../ui/StateBoxes";
import StatusChip from "../ui/StatusChip";
import MyRequestsSection from "./MyRequestsSection";
import PunchExtras, { extrasReady, type Extras } from "./PunchExtras";
import { errText, Note, PersonCell, StatusPill } from "./shared";

/** For a staff member who has a login: his own day, and a button to punch in or out from the app. */
export default function MyPanel({ api, refreshKey, ways, requestsOn, onChanged }: { api: AttendanceApi; refreshKey: number; ways: { counter: boolean; qr: boolean; device: boolean }; requestsOn: boolean; onChanged: () => void }) {
  const { busy, run } = useAction();
  const [me, setMe] = useState<Me | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [extras, setExtras] = useState<Extras>({ selfie: null, where: null });
  const [last, setLast] = useState<Recorded | null>(null);
  const [formError, setFormError] = useState<string | null>(null);

  const load = useCallback(async () => { try { setMe(await api.me()); setError(null); } catch (e) { setError(errText(e)); } }, [api]);
  useEffect(() => { const t = setTimeout(() => void load(), 0); return () => clearTimeout(t); }, [load, refreshKey]);

  if (error && !me) return <ErrorState message={error} onRetry={() => void load()} />;
  if (!me) return <LoadingState label="Opening your day..." />;
  if (!me.linked || !me.employee) return <Note>Your login is not linked to a staff record at this outlet, so there is nothing to punch. Ask your manager to link it.</Note>;

  const t = me.today;
  const inside = !!t?.in_at && !t.out_at;
  const m = me.methods;
  const ready = extrasReady(extras, m.selfie as "off" | "optional" | "required", m.location_required);

  const punch = async () => {
    setFormError(null);
    const r = await run(() => api.myPunch({ ...(extras.where ? { lat: extras.where.lat, lng: extras.where.lng } : {}), ...(extras.selfie ? { selfie: extras.selfie } : {}) }), { silent: true, onError: setFormError });
    if (r) { setLast(r); setExtras({ selfie: null, where: null }); onChanged(); void load(); }
  };

  const anyWay = m.self || ways.counter || ways.qr || ways.device;
  const first = me.employee.name.split(/\s+/)[0];
  const title = inside ? "You are inside" : t?.out_at ? "You have left for today" : anyWay ? "You have not punched in" : t?.status ? t.status_text || STATUS_TEXT[t.status].title : "Your day is not marked yet";
  return (
    <div className="at-me">
      <div className="d-flex flex-column gap-3">
        <section className={`at-metop${inside ? " in" : ""}`}>
          <div className="d-flex flex-wrap align-items-center justify-content-between gap-2">
            <PersonCell name={me.employee.name} code={me.employee.code} line={`Hello, ${first}`} />
            {t && <StatusPill status={t.status} text={t.status_text} />}
          </div>
          <div className="text-secondary mt-3" style={{ fontSize: "0.85rem" }}>{t ? longDay(t.date) : "Today"}</div>
          <div className="fw-bold" style={{ fontSize: "1.7rem", lineHeight: 1.2 }}>{title}</div>
          {anyWay && t && (
            <div className="at-tiles3">
              {[["Came", timeText(t.in_at)], ["Left", timeText(t.out_at)], ["Worked", t.worked_minutes ? minutesText(t.worked_minutes) : "-"]].map(([k, v]) => <div key={k}><span>{k}</span><b>{v}</b></div>)}
            </div>
          )}
          {t && t.late_minutes > 0 && <div className="mt-3"><StatusChip tone="warning">Late by {minutesText(t.late_minutes)}</StatusChip></div>}
          {t?.status && <div className="text-secondary mt-3" style={{ fontSize: "0.82rem" }}>{STATUS_TEXT[t.status].help}</div>}
        </section>

        {m.self && !m.needs_qr && (
          <>
            <PunchExtras selfieMode={m.selfie as "off" | "optional" | "required"} needLocation={m.location_required} value={extras} onChange={setExtras} />
            {formError && <div className="alert alert-danger py-2 px-3 mb-0" role="alert" style={{ fontSize: "0.85rem" }}>{formError}</div>}
            <Button size="lg" block leftIcon={<FaFingerprint />} loading={busy} disabled={!ready} onClick={() => void punch()} variant={inside ? "warning" : "primary"}>{inside ? "Punch out" : t?.in_at ? "Punch in again" : "Punch in"}</Button>
            {!ready && <div className="text-secondary text-center" style={{ fontSize: "0.8rem" }}>Add what is asked above to punch.</div>}
          </>
        )}
        {m.self && m.needs_qr && <Note tone="warning">This outlet wants you to scan the QR code on the wall. Open your phone camera, scan it, and punch on the page that opens.</Note>}
        {!m.self && (ways.counter || ways.qr) && <Note>Punching from the app is off here. Punch at the counter{ways.qr ? " or by the QR code on the wall" : ""}.</Note>}
        {!anyWay && <Note>Nobody punches here. Your manager marks your day, and you see it on this page.</Note>}
      {last && <Note tone="success">{last.duplicate ? "That was already recorded a moment ago." : `Done. Punched ${last.direction === "in" ? "in" : "out"} at ${timeText(last.punch.at)}.`}{last.day_locked && " The month is locked, so the day itself was not changed."}</Note>}

      {me.punches.length > 0 && (
        <section aria-label="Your punches today">
          <h3 className="at-h3 mb-2">Your punches today</h3>
          <ul className="list-unstyled mb-0 d-flex flex-column gap-2">
            {me.punches.map((p) => <li key={p.id} className="d-flex flex-wrap align-items-center gap-2 at-soft" style={{ opacity: p.ignored ? 0.55 : 1 }}>
              <strong style={{ fontVariantNumeric: "tabular-nums" }}>{dateTimeText(p.at)}</strong><StatusChip tone={p.direction === "out" ? "neutral" : "success"} dot={false}>{p.direction === "out" ? "Out" : "In"}</StatusChip>
              <span className="text-secondary" style={{ fontSize: "0.8rem" }}>{SOURCE_TEXT[p.source].title}{p.ignored ? " · dismissed" : ""}</span></li>)}
          </ul>
        </section>
      )}
      </div>
      <div className="d-flex flex-column gap-3">
        <MyRequestsSection api={api} today={todayYmd()} refreshKey={refreshKey} requestsOn={requestsOn} onChanged={onChanged} />
      </div>
    </div>
  );
}
