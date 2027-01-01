"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { FaBackspace, FaCheckCircle, FaExpand, FaTimesCircle } from "react-icons/fa";
import type { AttendanceApi, Direction, WhoPunched } from "../../lib/api/attendanceApi";
import { ApiError } from "../../lib/apiClient";
import { expandCode, minutesText, pinOk, STATUS_TEXT, timeText } from "../../lib/attendanceText";
import Button from "../ui/Button";
import { errText, Note } from "./shared";

type Field = "code" | "pin";
const KEYS = ["1", "2", "3", "4", "5", "6", "7", "8", "9"];

/** The counter terminal: staff type their code and PIN on a big keypad. The answer fills the screen for a few seconds and then it resets for the next person. */
export default function KioskPanel({ api, enabled }: { api: AttendanceApi; enabled: boolean }) {
  const [code, setCode] = useState(""); const [pin, setPin] = useState(""); const [field, setField] = useState<Field>("code");
  const [dir, setDir] = useState<"" | Direction>("");
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<{ ok: true; r: WhoPunched } | { ok: false; text: string } | null>(null);
  const box = useRef<HTMLDivElement>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const reset = useCallback(() => { setCode(""); setPin(""); setField("code"); setDir(""); setResult(null); }, []);
  useEffect(() => () => { if (timer.current) clearTimeout(timer.current); }, []);

  const press = (k: string) => { if (field === "code") setCode((c) => (c.length < 12 ? c + k : c)); else setPin((p) => (p.length < 6 ? p + k : p)); };
  const back = () => { if (field === "code") setCode((c) => c.slice(0, -1)); else setPin((p) => p.slice(0, -1)); };

  const submit = async () => {
    if (busy) return;
    if (!code.trim()) { setField("code"); return; }
    if (!pinOk(pin)) { setField("pin"); return; }
    setBusy(true);
    try {
      const r = await api.kioskPunch({ code: expandCode(code), pin, ...(dir ? { direction: dir } : {}) });
      setResult({ ok: true, r });
    } catch (e) {
      setResult({ ok: false, text: errText(e) });
      if (!(e instanceof ApiError) || e.status !== 401) { /* any other trouble also resets quickly */ }
    } finally {
      setBusy(false);
      if (timer.current) clearTimeout(timer.current);
      timer.current = setTimeout(reset, 4500);
    }
  };

  // A real keyboard works too: digits, letters for a custom code, Backspace, Tab / Enter.
  const onKey = (e: React.KeyboardEvent) => {
    if (result) return;
    if (e.key === "Enter") { e.preventDefault(); if (field === "code" && code) setField("pin"); else void submit(); }
    else if (e.key === "Backspace") { e.preventDefault(); back(); }
    else if (e.key === "Tab") { e.preventDefault(); setField(field === "code" ? "pin" : "code"); }
    else if (e.key.length === 1 && !e.ctrlKey && !e.metaKey) { e.preventDefault(); if (field === "pin" ? /\d/.test(e.key) : /[A-Za-z0-9-]/.test(e.key)) press(field === "pin" ? e.key : e.key.toUpperCase()); }
  };

  if (!enabled) return <Note tone="warning">The counter terminal is switched off at this outlet. A manager can switch it on in Setup, under &quot;Basics&quot;.</Note>;

  const full = () => { if (document.fullscreenElement) void document.exitFullscreen(); else void box.current?.requestFullscreen?.(); };
  const ok = result?.ok ? result.r : null;

  return (
    <div ref={box} tabIndex={0} onKeyDown={onKey} className="d-flex flex-column align-items-center justify-content-center p-3 p-md-4" style={{ minHeight: "70vh", background: "var(--bg-app)", borderRadius: 16, outline: "none" }} aria-label="Punch at the counter">
      <div className="d-flex justify-content-end w-100"><Button variant="ghost" size="sm" leftIcon={<FaExpand />} onClick={full}>Full screen</Button></div>

      {result ? (
        <div role="status" aria-live="assertive" className="text-center d-flex flex-column align-items-center gap-2 py-5" style={{ minHeight: 420, justifyContent: "center", maxWidth: 520 }}>
          {ok ? <FaCheckCircle size={84} style={{ color: "var(--fv-green-700)" }} aria-hidden="true" /> : <FaTimesCircle size={84} style={{ color: "var(--fv-red)" }} aria-hidden="true" />}
          {ok ? (
            <>
              <div className="fw-bold" style={{ fontSize: "2rem" }}>{ok.duplicate ? "Already done" : ok.direction === "in" ? "Welcome" : "Goodbye"}, {ok.employee.name.split(" ")[0]}</div>
              <div style={{ fontSize: "1.2rem" }}>{ok.duplicate ? "Your punch was just recorded" : `Punched ${ok.direction === "in" ? "in" : "out"} at ${timeText(ok.punch.at)}`}</div>
              {ok.day && <div className="text-secondary">{STATUS_TEXT[ok.day.status].title}{ok.day.late_minutes ? ` · late by ${minutesText(ok.day.late_minutes)}` : ""}{ok.direction === "out" && ok.day.worked_minutes ? ` · worked ${minutesText(ok.day.worked_minutes)}` : ""}</div>}
              {ok.day_locked && <div className="text-secondary" style={{ fontSize: "0.85rem" }}>This month is locked, so your day was not changed. Tell your manager.</div>}
            </>
          ) : (
            <><div className="fw-bold" style={{ fontSize: "1.6rem" }}>Not done</div><div style={{ fontSize: "1.1rem" }}>{result.ok === false ? result.text : ""}</div></>
          )}
          <Button variant="secondary" onClick={reset}>Next person</Button>
        </div>
      ) : (
        <div className="w-100" style={{ maxWidth: 420 }}>
          <div className="text-center mb-3"><Clock /><div className="fw-bold" style={{ fontSize: "1.5rem" }}>Punch in or out</div><div className="text-secondary" style={{ fontSize: "0.9rem" }}>Type your code, then your PIN</div></div>
          <button type="button" onClick={() => setField("code")} className="w-100 text-start border rounded-3 px-3 py-2 mb-2" aria-label="Your code" aria-pressed={field === "code"} style={{ background: "var(--bg-surface)", borderColor: field === "code" ? "var(--accent)" : "var(--border-color)", boxShadow: field === "code" ? "var(--focus-ring)" : undefined }}>
            <div className="text-secondary" style={{ fontSize: "0.72rem" }}>Your code</div>
            <div className="fw-bold" style={{ fontSize: "1.5rem", minHeight: 36, letterSpacing: 1 }}>{code ? expandCode(code) : <span className="text-secondary fw-normal">for example 7</span>}</div>
          </button>
          <button type="button" onClick={() => setField("pin")} className="w-100 text-start border rounded-3 px-3 py-2 mb-3" aria-label="Your PIN" aria-pressed={field === "pin"} style={{ background: "var(--bg-surface)", borderColor: field === "pin" ? "var(--accent)" : "var(--border-color)", boxShadow: field === "pin" ? "var(--focus-ring)" : undefined }}>
            <div className="text-secondary" style={{ fontSize: "0.72rem" }}>Your PIN</div>
            <div className="fw-bold" style={{ fontSize: "1.5rem", minHeight: 36, letterSpacing: 6 }}>{pin ? "•".repeat(pin.length) : <span className="text-secondary fw-normal" style={{ letterSpacing: 0 }}>4 to 6 digits</span>}</div>
          </button>
          <div className="d-grid gap-2" style={{ gridTemplateColumns: "repeat(3, 1fr)" }}>
            {KEYS.map((k) => <Button key={k} variant="secondary" size="lg" onClick={() => press(k)} style={{ fontSize: "1.5rem", height: 64 }}>{k}</Button>)}
            <Button variant="ghost" size="lg" onClick={back} aria-label="Delete the last digit" style={{ height: 64 }}><FaBackspace size={22} /></Button>
            <Button variant="secondary" size="lg" onClick={() => press("0")} style={{ fontSize: "1.5rem", height: 64 }}>0</Button>
            <Button variant="soft" size="lg" onClick={() => { setCode(""); setPin(""); setField("code"); }} style={{ height: 64 }}>Clear</Button>
          </div>
          <div className="d-flex gap-2 mt-3" role="group" aria-label="In or out">
            {([["", "Work it out"], ["in", "In"], ["out", "Out"]] as const).map(([v, label]) => <button key={v} type="button" aria-pressed={dir === v} className={`pos-pill flex-fill ${dir === v ? "active" : ""}`} onClick={() => setDir(v)}>{label}</button>)}
          </div>
          <Button size="lg" block className="mt-3" loading={busy} onClick={() => void submit()} disabled={!code || !pinOk(pin)}>Punch</Button>
        </div>
      )}
    </div>
  );
}

/** The time and day, big, so a person at the counter knows it is the right moment and the right place. */
function Clock() {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => { const t = setInterval(() => setNow(new Date()), 1000 * 15); return () => clearInterval(t); }, []);
  return <div className="mb-2"><div className="fw-bold" style={{ fontSize: "2.6rem", lineHeight: 1, fontVariantNumeric: "tabular-nums" }}>{now.toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit", hour12: true })}</div><div className="text-secondary" style={{ fontSize: "0.88rem" }}>{now.toLocaleDateString("en-IN", { weekday: "long", day: "numeric", month: "long" })}</div></div>;
}
