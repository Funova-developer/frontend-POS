"use client";

import { Suspense, useEffect, useState } from "react";
import { useParams } from "next/navigation";
import { FaCheckCircle, FaTimesCircle } from "react-icons/fa";
import BrandMark from "../../components/ui/BrandMark";
import Button from "../../components/ui/Button";
import FormField from "../../components/ui/FormField";
import { LoadingState } from "../../components/ui/StateBoxes";
import PunchExtras, { extrasReady, type Extras } from "../../components/attendance/PunchExtras";
import { errText, Note } from "../../components/attendance/shared";
import { publicAttendanceApi, type Direction, type PublicInfo, type WhoPunched } from "../../lib/api/attendanceApi";
import { expandCode, minutesText, pinOk, STATUS_TEXT, timeText } from "../../lib/attendanceText";
import { BRAND_NAME } from "../../lib/brand";

/** The page a staff member reaches by scanning the QR code on the wall. No sign-in: his code and PIN are the proof. Made for a phone. */
function PunchPage() {
  const { token } = useParams<{ token: string }>();
  const [info, setInfo] = useState<PublicInfo | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [code, setCode] = useState(""); const [pin, setPin] = useState(""); const [dir, setDir] = useState<"" | Direction>("");
  const [extras, setExtras] = useState<Extras>({ selfie: null, where: null });
  const [busy, setBusy] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [done, setDone] = useState<WhoPunched | null>(null);

  useEffect(() => {
    let live = true;
    if (!token) return;
    publicAttendanceApi.info(token).then((r) => { if (live) setInfo(r); }).catch((e) => { if (live) setError(errText(e)); });
    return () => { live = false; };
  }, [token]);

  const ready = !!info && code.trim().length > 0 && pinOk(pin) && extrasReady(extras, info.selfie, info.location_required);
  const go = async () => {
    if (!ready || busy) return;
    setBusy(true); setFormError(null);
    try {
      const r = await publicAttendanceApi.punch({ qr: token, code: expandCode(code), pin, ...(dir ? { direction: dir } : {}), ...(extras.where ? { lat: extras.where.lat, lng: extras.where.lng } : {}), ...(extras.selfie ? { selfie: extras.selfie } : {}) });
      setDone(r); setPin("");
    } catch (e) { setFormError(errText(e)); setPin(""); }
    finally { setBusy(false); }
  };

  return (
    <main className="min-vh-100 d-flex flex-column align-items-center py-4 px-3" style={{ background: "var(--bg-app)" }}>
      <div className="w-100" style={{ maxWidth: 420 }}>
        <div className="d-flex align-items-center gap-2 mb-3 justify-content-center"><BrandMark size={34} /><span className="fw-bold">{BRAND_NAME}</span></div>
        <div className="pos-surface p-3 p-md-4 d-flex flex-column gap-3">
          {error ? (
            <div className="text-center py-3"><FaTimesCircle size={48} style={{ color: "var(--fv-red)" }} aria-hidden="true" /><div className="fw-bold mt-2">This code cannot be used</div><div className="text-secondary mt-1">{error}</div></div>
          ) : !info ? <LoadingState label="Opening..." /> : !info.enabled ? (
            <Note tone="warning">Punching with the QR code is switched off at {info.outlet_name}. Punch at the counter or ask your manager.</Note>
          ) : done ? (
            <div className="text-center py-3 d-flex flex-column align-items-center gap-2" role="status" aria-live="polite">
              <FaCheckCircle size={64} style={{ color: "var(--fv-green-700)" }} aria-hidden="true" />
              <div className="fw-bold" style={{ fontSize: "1.4rem" }}>{done.duplicate ? "Already done" : done.direction === "in" ? "Welcome" : "Goodbye"}, {done.employee.name.split(" ")[0]}</div>
              <div>{done.duplicate ? "Your punch was just recorded." : `Punched ${done.direction === "in" ? "in" : "out"} at ${timeText(done.punch.at)}`}</div>
              {done.day && <div className="text-secondary" style={{ fontSize: "0.9rem" }}>{STATUS_TEXT[done.day.status].title}{done.day.late_minutes ? ` · late by ${minutesText(done.day.late_minutes)}` : ""}</div>}
              {done.day_locked && <div className="text-secondary" style={{ fontSize: "0.82rem" }}>This month is locked, so your day was not changed. Tell your manager.</div>}
              <Button variant="secondary" onClick={() => { setDone(null); setCode(""); setPin(""); setDir(""); setExtras({ selfie: null, where: null }); }}>Another person</Button>
            </div>
          ) : (
            <>
              <div className="text-center"><div className="text-secondary" style={{ fontSize: "0.82rem" }}>You are at</div><div className="fw-bold" style={{ fontSize: "1.3rem" }}>{info.outlet_name}</div></div>
              <FormField label="Your code" hint="For example 7, or EMP-0007">{(p) => <input className="fv-input w-100" style={{ fontSize: "1.2rem" }} autoComplete="off" autoCapitalize="characters" maxLength={20} value={code} onChange={(e) => { setCode(e.target.value); setFormError(null); }} {...p} />}</FormField>
              <FormField label="Your PIN">{(p) => <input type="password" className="fv-input w-100" style={{ fontSize: "1.2rem", letterSpacing: 4 }} inputMode="numeric" autoComplete="off" maxLength={6} value={pin} onChange={(e) => { setPin(e.target.value.replace(/\D/g, "")); setFormError(null); }} onKeyDown={(e) => { if (e.key === "Enter") void go(); }} {...p} />}</FormField>
              <PunchExtras selfieMode={info.selfie} needLocation={info.location_required} value={extras} onChange={setExtras} />
              <div className="d-flex gap-2" role="group" aria-label="In or out">
                {([["", "Work it out"], ["in", "In"], ["out", "Out"]] as const).map(([v, label]) => <button key={v} type="button" aria-pressed={dir === v} className={`pos-pill flex-fill ${dir === v ? "active" : ""}`} onClick={() => setDir(v)}>{label}</button>)}
              </div>
              {formError && <div className="alert alert-danger py-2 px-3 mb-0" role="alert" style={{ fontSize: "0.88rem" }}>{formError}</div>}
              <Button size="lg" block loading={busy} disabled={!ready} onClick={() => void go()}>Punch</Button>
              {!ready && (code || pin) && <div className="text-secondary text-center" style={{ fontSize: "0.78rem" }}>{!pinOk(pin) ? "The PIN is 4 to 6 digits." : "Add what is asked above to punch."}</div>}
            </>
          )}
        </div>
        <div className="text-center text-secondary mt-3" style={{ fontSize: "0.75rem" }}>Your punch is saved with the time of the server, not your phone&apos;s clock.</div>
      </div>
    </main>
  );
}

export default function Page() {
  return <Suspense fallback={null}><PunchPage /></Suspense>;
}
