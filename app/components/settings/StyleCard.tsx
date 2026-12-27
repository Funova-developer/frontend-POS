"use client";

import type { BillConfig, BillStyle } from "../../lib/api/billApi";
import { ALIGN_OPTIONS, DETAILS_SIZE_OPTIONS, IDS_LAYOUT_OPTIONS, NAME_SIZE_OPTIONS, TOTAL_SIZE_OPTIONS } from "../../lib/billText";
import Seg from "./Seg";

type Patch = (p: Partial<BillConfig>) => void;

function Switch({ checked, onChange, label, hint }: { checked: boolean; onChange: (v: boolean) => void; label: string; hint?: string }) {
  return (
    <label className="df-switchrow">
      <span>
        <span className="df-switchrow-t">{label}</span>
        {hint && <span className="df-switchrow-h">{hint}</span>}
      </span>
      <span className="form-check form-switch mb-0"><input type="checkbox" role="switch" className="form-check-input" checked={checked} onChange={(e) => onChange(e.target.checked)} /></span>
    </label>
  );
}

function Field({ title, hint, children }: { title: string; hint?: string; children: React.ReactNode }) {
  return (
    <div className="df-field">
      <div className="df-field-t">{title}</div>
      {hint && <div className="df-field-h">{hint}</div>}
      {children}
    </div>
  );
}

/** How the top of the bill and the total are lettered. A thermal printer prints black only, so emphasis is size, bold and a black bar. */
export default function StyleCard({ config, patch }: { config: BillConfig; patch: Patch }) {
  const st = config.style;
  const set = (p: Partial<BillStyle>) => patch({ style: { ...st, ...p } });
  const show = (k: string, v: boolean) => patch({ show: { ...config.show, [k]: v } });
  return (
    <section id="bill-header" className="pos-surface df-card" aria-labelledby="style-h">
      <h3 id="style-h" className="df-card-h">Top of the bill and the total</h3>
      <div className="df-card-sub">Choose how your name, address, GST and FSSAI numbers are written. Your printer prints in black only, so we use size, bold and a black bar instead of colours.</div>

      <div className="df-grid">
        <Field title="Shop name size"><Seg value={st.name_size} onChange={(v) => set({ name_size: v })} label="Shop name size" options={NAME_SIZE_OPTIONS.map((o) => ({ id: o.id, name: o.name }))} /></Field>
        <Field title="Align the top"><Seg value={st.header_align} onChange={(v) => set({ header_align: v })} label="Alignment of the top" options={ALIGN_OPTIONS.map((o) => ({ id: o.id, name: o.name }))} /></Field>
        <Field title="Address and phone size"><Seg value={st.details_size} onChange={(v) => set({ details_size: v })} label="Address size" options={DETAILS_SIZE_OPTIONS.map((o) => ({ id: o.id, name: o.name }))} /></Field>
        <Field title="Size of the TOTAL"><Seg value={st.total_size} onChange={(v) => set({ total_size: v })} label="Total size" options={TOTAL_SIZE_OPTIONS.map((o) => ({ id: o.id, name: o.name }))} /></Field>
      </div>

      <div className="df-sep" />
      <div className="df-field-t mb-2">GST and FSSAI numbers</div>
      <div className="df-grid">
        <Switch checked={config.show.gstin} onChange={(v) => show("gstin", v)} label="Print the GST number" />
        <Switch checked={config.show.fssai} onChange={(v) => show("fssai", v)} label="Print the FSSAI number" />
        <Field title="Where they go"><Seg value={st.ids_layout} onChange={(v) => set({ ids_layout: v })} label="GST and FSSAI lines" options={IDS_LAYOUT_OPTIONS.map((o) => ({ id: o.id, name: o.name, hint: o.hint }))} /></Field>
        <Switch checked={st.ids_bold} onChange={(v) => set({ ids_bold: v })} label="Make them bold" />
      </div>

      <div className="df-sep" />
      <Switch checked={st.name_banner} onChange={(v) => set({ name_banner: v })} label="Shop name on a black bar" hint="White letters on black, the way a printer can show a colour." />
    </section>
  );
}
