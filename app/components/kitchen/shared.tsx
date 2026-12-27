"use client";

import { useEffect, useRef, useState } from "react";

/** A short soft beep for a new ticket or a late one. Does nothing when the browser has not allowed sound yet. */
export function useBeep() {
  const ctx = useRef<AudioContext | null>(null);
  return (kind: "new" | "late") => {
    try {
      const AC = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!AC) return;
      ctx.current = ctx.current ?? new AC();
      const c = ctx.current;
      if (c.state === "suspended") void c.resume();
      const o = c.createOscillator(); const g = c.createGain();
      o.type = "sine"; o.frequency.value = kind === "new" ? 880 : 440;
      g.gain.setValueAtTime(0.0001, c.currentTime); g.gain.exponentialRampToValueAtTime(0.18, c.currentTime + 0.02); g.gain.exponentialRampToValueAtTime(0.0001, c.currentTime + (kind === "new" ? 0.35 : 0.6));
      o.connect(g); g.connect(c.destination); o.start(); o.stop(c.currentTime + 0.65);
    } catch { /* sound is a nicety, never a failure */ }
  };
}

/** A number that re-reads the clock every `every` ms so "5 min ago" and the offline timers stay true. */
export function useNow(every = 30000) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => { const t = setInterval(() => setNow(Date.now()), every); return () => clearInterval(t); }, [every]);
  return now;
}

/** One small number with a caption, used on the top rows of the pages. */
export function Stat({ label, value, tone }: { label: string; value: string | number; tone?: "danger" | "warning" | "success" }) {
  const color = tone === "danger" ? "var(--bs-danger, #b42318)" : tone === "warning" ? "var(--bs-warning-text-emphasis, #93370d)" : tone === "success" ? "var(--bs-success, #067647)" : undefined;
  return (
    <div className="pos-surface-muted rounded-3 px-3 py-2" style={{ minWidth: 120 }}>
      <div className="text-secondary" style={{ fontSize: "0.74rem" }}>{label}</div>
      <div className="fw-bold" style={{ fontSize: "1.25rem", color }}>{value}</div>
    </div>
  );
}
