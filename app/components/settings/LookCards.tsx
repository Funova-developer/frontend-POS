"use client";

import { FaMinus, FaPlus } from "react-icons/fa";
import Button from "../ui/Button";
import type { BillConfig } from "../../lib/api/billApi";
import { DARKNESS_LABEL, DIVIDER_OPTIONS, SHOW_OPTIONS, SPACING_OPTIONS } from "../../lib/billText";
import Seg from "./Seg";

type Patch = (p: Partial<BillConfig>) => void;

/** How the printed bill looks: darkness, line spacing, divider, text size. */
export function LookCard({ config, patch }: { config: BillConfig; patch: Patch }) {
  const d = DARKNESS_LABEL[config.darkness] ?? DARKNESS_LABEL[3];
  return (
    <section id="bill-look" className="pos-surface df-card" aria-labelledby="look-h">
      <h3 id="look-h" className="df-card-h">Print look</h3>
      <div className="df-card-sub">Make the slip match your printer and your taste. The preview on the right changes as you choose.</div>

      <div className="mb-4">
        <div className="d-flex justify-content-between align-items-baseline mb-1">
          <label htmlFor="darkness" className="small fw-semibold">Print darkness</label>
          <span className="small fw-semibold" style={{ color: "var(--accent)" }}>{config.darkness} · {d.name}</span>
        </div>
        <input id="darkness" type="range" min={1} max={5} step={1} value={config.darkness} className="df-range" aria-valuetext={`${config.darkness}, ${d.name}`}
          onChange={(e) => patch({ darkness: Number(e.target.value) })} />
        <div className="d-flex justify-content-between small text-secondary" aria-hidden="true"><span>Light</span><span>Normal</span><span>Dark</span></div>
        <div className="small text-secondary mt-1">{d.hint} Your printer&apos;s own heat setting also matters, so do a test print.</div>
      </div>

      <div className="row g-3">
        <div className="col-12 col-lg-6">
          <div className="small fw-semibold mb-1">Space between lines</div>
          <Seg value={config.line_spacing} onChange={(v) => patch({ line_spacing: v })} label="Line spacing" options={SPACING_OPTIONS.map((o) => ({ id: o.id, name: o.name, hint: o.hint }))} />
        </div>
        <div className="col-12 col-lg-6">
          <div className="small fw-semibold mb-1">Text size</div>
          <Seg value={config.font_size} onChange={(v) => patch({ font_size: v })} label="Text size" options={[{ id: "small", name: "Small" }, { id: "normal", name: "Normal" }, { id: "large", name: "Large" }]} />
        </div>
        <div className="col-12">
          <div className="small fw-semibold mb-1">Line between sections</div>
          <div className="df-divider-grid" role="radiogroup" aria-label="Line between sections">
            {DIVIDER_OPTIONS.map((o) => (
              <button key={o.id} type="button" role="radio" aria-checked={config.divider === o.id} className={`df-divider ${config.divider === o.id ? "is-on" : ""}`} onClick={() => patch({ divider: o.id })}>
                <span className={`df-divider-sample df-divider-${o.id}`} aria-hidden="true" />
                <span>{o.name}</span>
              </button>
            ))}
          </div>
        </div>
      </div>
    </section>
  );
}

/** Lines under the name and at the bottom, and what the bill shows. */
export function ContentCard({ config, patch }: { config: BillConfig; patch: Patch }) {
  const lines = (key: "header_lines" | "footer_lines", title: string, hint: string, placeholder: string) => {
    const list = config[key];
    const set = (next: string[]) => patch({ [key]: next } as Partial<BillConfig>);
    return (
      <div>
        <div className="small fw-semibold">{title}</div>
        <div className="small text-secondary mb-2">{hint}</div>
        <div className="d-flex flex-column gap-2">
          {list.map((l, i) => (
            <div key={i} className="d-flex gap-2">
              <input className="fv-input" value={l} maxLength={120} placeholder={placeholder} aria-label={`${title}, line ${i + 1}`} onChange={(e) => set(list.map((x, j) => (j === i ? e.target.value : x)))} />
              <Button variant="ghost" size="sm" iconOnly aria-label={`Remove line ${i + 1}`} onClick={() => set(list.filter((_, j) => j !== i))}><FaMinus size={11} /></Button>
            </div>
          ))}
          {list.length < 4 && <div><Button variant="secondary" size="sm" leftIcon={<FaPlus size={10} />} onClick={() => set([...list, ""])}>Add a line</Button></div>}
        </div>
      </div>
    );
  };
  return (
    <section id="bill-content" className="pos-surface df-card" aria-labelledby="content-h">
      <h3 id="content-h" className="df-card-h">Lines and details on the bill</h3>
      <div className="row g-4">
        <div className="col-12 col-lg-6">{lines("header_lines", "Under the shop name", "For example your tagline or an address line.", "e.g. Pure veg since 1998")}</div>
        <div className="col-12 col-lg-6">{lines("footer_lines", "At the bottom", "A thank-you, terms, or when to visit again.", "e.g. Thank you, visit again")}</div>
      </div>
      <div className="small fw-semibold mt-4 mb-2">Show on the bill</div>
      <div className="df-show-grid">
        {SHOW_OPTIONS.filter((o) => o.key !== "gstin" && o.key !== "fssai").map((o) => (
          <label key={o.key} className="form-check d-flex align-items-start gap-2 mb-0" title={o.hint}>
            <input type="checkbox" className="form-check-input mt-1" checked={Boolean(config.show[o.key])} onChange={(e) => patch({ show: { ...config.show, [o.key]: e.target.checked } })} />
            <span style={{ fontSize: "0.85rem" }}>{o.name}</span>
          </label>
        ))}
      </div>
    </section>
  );
}
