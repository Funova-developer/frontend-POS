"use client";

import { useEffect, useRef, useState } from "react";
import { billApi, type BillConfig, type PreviewLanguage } from "../../lib/api/billApi";
import { entryProblem, LANGUAGE_OPTIONS, PAPER_OPTIONS } from "../../lib/billText";
import { errorMessage } from "../../lib/useAction";
import Seg from "./Seg";
import Select from "../ui/Select";

/**
 * The bill as the server will print it, redrawn a moment after each change (the design does not have to be saved).
 * It shows a sample order, so the numbers are not real.
 */
export default function BillPreview({ outletId, config, refreshKey }: { outletId: string; config: BillConfig; refreshKey: string }) {
  const [language, setLanguage] = useState<PreviewLanguage>("en");
  const [tax, setTax] = useState<"inclusive" | "exclusive">("inclusive");
  const [paperPick, setPaperPick] = useState<string | null>(null);
  const paper = paperPick ?? config.paper;
  const setPaper = (v: string) => setPaperPick(v);
  const [html, setHtml] = useState<string>("");
  const [state, setState] = useState<"loading" | "ok" | "error">("loading");
  const [error, setError] = useState("");
  const seq = useRef(0);
  const iframe = useRef<HTMLIFrameElement>(null);
  const [height, setHeight] = useState(520);

  const invalid = config.qr.find((e) => entryProblem(e));
  const body = JSON.stringify(config);

  useEffect(() => {
    if (invalid) return; // a half-typed code would only give an error; keep the last good picture
    const mine = ++seq.current;
    const t = setTimeout(() => {
      setState((s) => (s === "ok" ? s : "loading"));
      billApi.preview(outletId, { config: JSON.parse(body) as BillConfig, paper, language, tax_display: tax })
        .then((h) => { if (mine === seq.current) { setHtml(h); setState("ok"); } })
        .catch((e) => { if (mine === seq.current) { setError(errorMessage(e, "The preview could not be drawn.")); setState("error"); } });
    }, 350);
    return () => clearTimeout(t);
  }, [outletId, body, paper, language, tax, invalid, refreshKey]);

  const fit = () => {
    const doc = iframe.current?.contentDocument;
    if (doc?.body) setHeight(Math.max(320, Math.min(2400, doc.documentElement.scrollHeight + 8)));
  };

  return (
    <section className="pos-surface p-3 df-bill-preview" aria-label="Bill preview">
      <div className="d-flex flex-wrap align-items-center justify-content-between gap-2 mb-2">
        <h3 className="h6 fw-bold mb-0">Preview</h3>
        <div className="small text-secondary">Sample order. Updates as you change things.</div>
      </div>
      <div className="d-flex flex-wrap gap-2 mb-3">
        <Seg value={language} onChange={setLanguage} label="Bill language" options={LANGUAGE_OPTIONS.map((o) => ({ id: o.id as PreviewLanguage, name: o.name }))} />
        <Seg value={tax} onChange={setTax} label="Tax shown" options={[{ id: "inclusive", name: "GST included" }, { id: "exclusive", name: "GST extra" }]} />
        <div style={{ minWidth: 150 }}>
          <Select value={paper} onValueChange={setPaper} aria-label="Preview paper" options={PAPER_OPTIONS.map((p) => ({ value: p.id, label: p.name }))} />
        </div>
      </div>
      <div className="df-bill-stage">
        {state === "error" && <div className="df-bill-msg" role="alert">{error}</div>}
        {state === "loading" && !html && <div className="df-bill-msg">Drawing the bill…</div>}
        {invalid && <div className="df-bill-note">A QR code is not complete yet, so the preview shows the last good version.</div>}
        {html && (
          <iframe
            ref={iframe}
            title="Bill preview"
            sandbox="allow-same-origin"
            srcDoc={html}
            onLoad={fit}
            style={{ height }}
            className={`df-bill-frame ${state === "loading" ? "is-stale" : ""}`}
          />
        )}
      </div>
    </section>
  );
}
