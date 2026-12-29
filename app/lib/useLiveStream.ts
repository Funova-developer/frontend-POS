"use client";

import { useEffect, useRef, useState } from "react";
import { ApiError } from "./apiClient";
import { CORE_API_BASE_URL, coreRequest } from "./coreApiClient";

/**
 * Live messages from the server for one outlet. The server only says WHAT changed (a guest order came, a table moved, a dish is ready);
 * the screen then reloads its own data. So a lost or repeated message can never leave a screen wrong, and the slow poll below is only a safety net.
 *
 * The messages are NAMED events, so `EventSource.onmessage` never hears them: each name must be listened to.
 * `service` carries guests (orders, calls, ratings, visits) and `kds` carries kitchen tickets and table moves.
 */
export const SERVICE_EVENTS = [
  "guest.order.pending", "guest.order.auto", "guest.order.cancelled", "guest.request", "guest.request.done", "guest.session.opened", "guest.session.closed", "guest.table.state",
  "guest.payment.claimed", "guest.payment.paid", "guest.payment.refund_due", "guest.feedback.low", "guest.look", "guest.settings", "lane.updated", "qr.state", "request.updated",
  "order.changed", "order.updated", "item.ready", "session.closed", "cash.changed",
] as const;
export const KDS_EVENTS = ["ticket.new", "ticket.moved", "item.cancelled", "item.status", "item.fired", "item.served", "order.cancelled", "table.changed", "settings.changed"] as const;
/** The messages that mean "a guest needs somebody": the console plays a sound for these. */
export const ATTENTION_EVENTS = new Set<string>(["guest.order.pending", "guest.request", "guest.payment.claimed", "guest.feedback.low"]);

interface Options {
  outletId: string | null;
  /** Channels to listen to. Default: both. */
  channels?: Array<"service" | "kds">;
  /** Called (after a short pause, once for a burst) when anything changed. */
  onChange: () => void;
  /** Called for every message, with its name. */
  onEvent?: (type: string) => void;
  /** Seconds between safety polls while the stream is down. */
  pollSeconds?: number;
  enabled?: boolean;
}

/** Returns whether the live stream is connected, so the screen can say "Live" or "Checking every few seconds". */
export function useLiveStream({ outletId, channels = ["service", "kds"], onChange, onEvent, pollSeconds = 12, enabled = true }: Options): boolean {
  const [live, setLive] = useState(false);
  const change = useRef(onChange);
  const event = useRef(onEvent);
  useEffect(() => { change.current = onChange; event.current = onEvent; });
  const key = channels.join(",");

  useEffect(() => {
    if (!enabled || !outletId) return;
    let cancelled = false;
    const sources = new Map<string, EventSource>();
    const open = new Set<string>();
    let pause: ReturnType<typeof setTimeout> | undefined;
    let retry: ReturnType<typeof setTimeout> | undefined;
    let fails = 0;
    const bump = () => { clearTimeout(pause); pause = setTimeout(() => change.current(), 250); };

    const connect = async (ch: "service" | "kds") => {
      try {
        const { ticket } = await coreRequest<{ ticket: string }>("/kds/stream-ticket", { method: "POST", outletId, body: { channel: ch } });
        if (cancelled || !ticket) return;
        const es = new EventSource(`${CORE_API_BASE_URL}/kds/stream?ticket=${encodeURIComponent(ticket)}`);
        sources.set(ch, es);
        es.addEventListener("hello", () => { fails = 0; open.add(ch); setLive(true); change.current(); });
        for (const name of ch === "service" ? SERVICE_EVENTS : KDS_EVENTS) es.addEventListener(name, () => { event.current?.(name); bump(); });
        // The server asks the browser to reconnect now and then (a new ticket each time).
        es.addEventListener("bye", () => { es.close(); open.delete(ch); if (!cancelled) void connect(ch); });
        es.onerror = () => {
          es.close(); open.delete(ch); if (open.size === 0) setLive(false);
          if (cancelled) return;
          fails += 1;
          retry = setTimeout(() => void connect(ch), Math.min(30000, 2000 * fails));
        };
      } catch (e) {
        if (e instanceof ApiError && e.status === 403) return;          // this person may not listen: the slow poll still keeps the screen fresh
        fails += 1;
        if (!cancelled) retry = setTimeout(() => void connect(ch), Math.min(30000, 3000 * fails));
      }
    };
    for (const ch of key.split(",") as Array<"service" | "kds">) void connect(ch);

    const poll = setInterval(() => { if (document.visibilityState === "visible") change.current(); }, Math.max(5, pollSeconds) * 1000);
    const onShow = () => { if (document.visibilityState === "visible") change.current(); };
    document.addEventListener("visibilitychange", onShow);
    return () => {
      cancelled = true; clearTimeout(pause); clearTimeout(retry); clearInterval(poll);
      document.removeEventListener("visibilitychange", onShow);
      for (const es of sources.values()) es.close();
      setLive(false);
    };
  }, [outletId, key, enabled, pollSeconds]);

  return live;
}

/** A short two-note beep for "a guest needs somebody". Silent where the browser blocks sound until the first tap. */
export function beep() {
  try {
    const Ctx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    const ctx = new Ctx();
    const tone = (f: number, at: number) => {
      const o = ctx.createOscillator(); const g = ctx.createGain();
      o.frequency.value = f; o.connect(g); g.connect(ctx.destination);
      g.gain.setValueAtTime(0.0001, ctx.currentTime + at); g.gain.exponentialRampToValueAtTime(0.18, ctx.currentTime + at + 0.02); g.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + at + 0.22);
      o.start(ctx.currentTime + at); o.stop(ctx.currentTime + at + 0.25);
    };
    tone(880, 0); tone(1175, 0.2);
    setTimeout(() => void ctx.close(), 700);
  } catch { /* no sound available */ }
}
