"use client";

import { useEffect, useRef, useState } from "react";

export interface Mark { text: string; logo: boolean }

/** An A4 sheet is 210 mm wide: 794 px at 96 dpi. The invoice page is drawn at exactly that width and then shrunk to fit the window. */
const PAPER_W = 794;
const PAPER_MIN_H = 1123;

/** Put the watermark on the page that is already drawn (a word, or the logo of the page): nothing is fetched, so it changes at once. */
function applyMark(doc: Document, mark: Mark) {
  doc.querySelectorAll(".wm").forEach((e) => e.remove());
  const text = mark.text.trim();
  const holder = doc.createElement("div");
  holder.className = "wm";
  if (text) {
    const span = doc.createElement("span");
    span.textContent = text;
    holder.appendChild(span);
  } else if (mark.logo) {
    const logo = doc.querySelector("img.logo") as HTMLImageElement | null;
    if (!logo) return;
    const img = doc.createElement("img");
    img.alt = "";
    img.src = logo.src;
    holder.appendChild(img);
  } else return;
  doc.body.insertBefore(holder, doc.body.children[1] ?? null);
}

/**
 * The invoice paper, exactly as the server draws it for PDF and print: a white A4 page with a soft shadow, scaled to the width of the window.
 * `html` is the page without a watermark; `mark` is laid over it on the spot.
 */
export default function PaperFrame({ html, mark, title, busy }: { html: string; mark: Mark; title: string; busy?: boolean }) {
  const box = useRef<HTMLDivElement>(null);
  const frame = useRef<HTMLIFrameElement>(null);
  const latest = useRef(mark);
  const [width, setWidth] = useState(0);
  const [height, setHeight] = useState(PAPER_MIN_H);

  useEffect(() => {
    const el = box.current;
    if (!el) return;
    const ro = new ResizeObserver(() => setWidth(el.clientWidth));
    ro.observe(el);
    const t = setTimeout(() => setWidth(el.clientWidth), 0);
    return () => { ro.disconnect(); clearTimeout(t); };
  }, []);

  const sync = () => {
    const d = frame.current?.contentDocument;
    if (!d?.body) return;
    applyMark(d, latest.current);
    setHeight(Math.max(PAPER_MIN_H, d.documentElement.scrollHeight));
  };
  useEffect(() => { latest.current = mark; sync(); }, [mark.text, mark.logo]); // eslint-disable-line react-hooks/exhaustive-deps

  const scale = width ? Math.min(1, width / PAPER_W) : 1;
  return (
    <div style={{ background: "var(--bg-surface-muted, #eef1f6)", borderRadius: 14, padding: "18px 14px", position: "relative" }}>
      {busy && <span aria-live="polite" style={{ position: "absolute", top: 10, right: 14, fontSize: 12, fontWeight: 600, color: "var(--text-muted, #6b7385)" }}>Updating…</span>}
      <div ref={box} style={{ width: "100%" }}>
        <div style={{ width: PAPER_W * scale, height: height * scale, margin: "0 auto", background: "#fff", borderRadius: 4, boxShadow: "0 6px 28px rgba(15,23,42,0.22)", overflow: "hidden" }}>
          <iframe ref={frame} title={title} srcDoc={html} sandbox="allow-same-origin" onLoad={sync} scrolling="no"
            style={{ width: PAPER_W, height, border: 0, display: "block", background: "#fff", transform: `scale(${scale})`, transformOrigin: "0 0" }} />
        </div>
      </div>
    </div>
  );
}
