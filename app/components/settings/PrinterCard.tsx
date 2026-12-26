"use client";

import Link from "next/link";
import { useState } from "react";
import { FaPrint } from "react-icons/fa";
import { useAuth } from "../../context/AuthContext";
import type { BillConfig, PrinterCatalog } from "../../lib/api/billApi";
import { PAPER_OPTIONS, standardWidth, widthProblem } from "../../lib/billText";
import Select from "../ui/Select";
import Seg from "./Seg";

type Patch = (p: Partial<BillConfig>) => void;

/** Paper, printer model and how wide it really prints. The printer itself is joined and tested on the counter computer. */
export default function PrinterCard({ config, patch, catalog, editable }: { config: BillConfig; patch: Patch; catalog: PrinterCatalog | null; editable: boolean }) {
  const { canAnywhere } = useAuth();
  const standard = catalog ? standardWidth(catalog.papers, config.paper) : null;
  // While typing we show what was typed; otherwise the value of the design (it changes on discard or when a printer is picked).
  const [typed, setTyped] = useState<string | null>(null);
  const text = typed ?? (config.printable_width_mm == null ? "" : String(config.printable_width_mm));
  const problem = widthProblem(text);

  const printers = catalog?.printers ?? [];
  const model = printers.find((p) => p.id === config.printer_model);

  return (
    <section id="bill-printer" className="pos-surface df-card" aria-labelledby="printer-h">
      <h3 id="printer-h" className="df-card-h">Paper and printer</h3>
      <div className="df-card-sub">Tell us which printer prints your bills. We use it to draw the bill at the right width.</div>

      <div className="df-grid">
        <div className="df-field">
          <label className="df-field-t" htmlFor="printer-model">Printer model</label>
          <Select
            id="printer-model" disabled={!editable} searchable
            value={config.printer_model ?? ""}
            onValueChange={(v) => {
              const m = printers.find((p) => p.id === v);
              patch({ printer_model: v || null, ...(m ? { paper: m.paper, printable_width_mm: null } : {}) });
            }}
            options={[{ value: "", label: "Not sure / other" }, ...printers.map((p) => ({ value: p.id, label: `${p.make} ${p.model}`, description: `${p.paper} paper, ${p.interface.join(" / ").toUpperCase()}` }))]}
          />
          {model?.note && <div className="df-field-h mt-1">{model.note}</div>}
        </div>
        <div className="df-field">
          <label className="df-field-t" htmlFor="paper-size">Paper size</label>
          <Select id="paper-size" disabled={!editable} value={config.paper} onValueChange={(v) => patch({ paper: v, printable_width_mm: null })} options={PAPER_OPTIONS.map((p) => ({ value: p.id, label: p.name }))} />
        </div>
        <div className="df-field">
          <label className="df-field-t" htmlFor="print-width">Width it really prints (mm)</label>
          <input
            id="print-width" className="fv-input" inputMode="decimal" disabled={!editable}
            value={text} placeholder={standard ? `Standard: ${standard}` : "Standard"}
            aria-invalid={Boolean(problem.error)}
            onBlur={() => setTyped(null)}
            onChange={(e) => { setTyped(e.target.value); const r = widthProblem(e.target.value); if (!r.error) patch({ printable_width_mm: r.value }); }}
          />
          <div className={`df-field-h mt-1 ${problem.error ? "text-danger" : ""}`}>{problem.error ?? "Leave empty to use the standard width. If your printed bill is cut at the edge or has a wide empty margin, change this a little and print a test."}</div>
        </div>
        <div className="df-field">
          <div className="df-field-t">Copies for each bill</div>
          <Seg value={String(config.copies)} onChange={(v) => patch({ copies: Number(v) })} disabled={!editable} label="Copies" options={[{ id: "1", name: "1" }, { id: "2", name: "2" }, { id: "3", name: "3" }]} />
        </div>
      </div>

      <div className="df-note">
        <FaPrint size={14} aria-hidden="true" className="flex-shrink-0 mt-1" />
        <div>
          <strong>Joining the printer and the test print happen on the counter computer.</strong> A website cannot see a USB printer, so open the counter app, choose
          Settings → Printer on this computer, pick the printer and press Test print. Whatever you set here (paper, width, look) is used by it.
          {canAnywhere("printer.view") && <> To see the printers of this branch and their jobs, open <Link href="/printing">Printing</Link>.</>}
        </div>
      </div>
    </section>
  );
}
