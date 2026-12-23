"use client";

import { useMemo, useState } from "react";
import { useToast } from "../../context/ToastContext";
import { PaperPreset, PrintCatalog, Printer, PrinterInput, printingApi } from "../../lib/api/printingApi";
import { PosDevice } from "../../lib/api/types";
import { ApiError } from "../../lib/apiClient";
import Button from "../ui/Button";
import FormField from "../ui/FormField";
import Modal from "../ui/Modal";
import Select from "../ui/Select";
import { ADDRESS_HELP, ROLE_SHORT } from "./printText";

const ANY = "";
const CODEPAGES = ["default", "cp437", "cp850", "cp858", "cp860", "cp863", "cp865", "cp1252"];

/** Add or change one printer. The model list fills in paper, dots per inch and language, so most people only choose the model and how it is connected. */
export default function PrinterModal({ outletId, catalog, counters, printer, onClose, onSaved }: {
  outletId: string; catalog: PrintCatalog; counters: PosDevice[]; printer: Printer | null; onClose: () => void; onSaved: () => Promise<void>;
}) {
  const toast = useToast();
  const [name, setName] = useState(printer?.name ?? "");
  const [role, setRole] = useState(printer?.role ?? "receipt");
  const [model, setModel] = useState(printer?.model_id ?? "");
  const [commandSet, setCommandSet] = useState(printer?.command_set ?? "escpos");
  const [paper, setPaper] = useState(printer?.paper ?? "80mm");
  const [dpi, setDpi] = useState(String(printer?.dpi ?? 203));
  const [connection, setConnection] = useState(printer?.connection ?? "lan");
  const [address, setAddress] = useState(printer?.address ?? "");
  const [host, setHost] = useState(printer?.host_device_id ?? ANY);
  const [mode, setMode] = useState(printer?.mode ?? "auto");
  const [cut, setCut] = useState(printer?.cut ?? "partial");
  const [codepage, setCodepage] = useState(printer?.codepage ?? "default");
  const [chars, setChars] = useState(printer?.chars_per_line ? String(printer.chars_per_line) : "");
  const [dots, setDots] = useState(printer?.width_dots ? String(printer.width_dots) : "");
  const [labelW, setLabelW] = useState(printer?.label_width_mm ? String(printer.label_width_mm) : "50");
  const [labelH, setLabelH] = useState(printer?.label_height_mm ? String(printer.label_height_mm) : "30");
  const [drawer, setDrawer] = useState(printer?.has_drawer ?? false);
  const [drawerPin, setDrawerPin] = useState(String(printer?.drawer_pin ?? 0));
  const [beep, setBeep] = useState(printer?.beep_on_kot ?? false);
  const [qr, setQr] = useState(printer?.supports_qr ?? false);
  const [invert, setInvert] = useState(printer?.invert_image ?? false);
  const [active, setActive] = useState(printer?.is_active ?? true);
  const [advanced, setAdvanced] = useState(!!(printer && (printer.chars_per_line || printer.width_dots || printer.invert_image)));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const models = useMemo(() => catalog.printers, [catalog]);
  const chosen = models.find((m) => m.id === model);
  const paperInfo: PaperPreset | undefined = catalog.papers.find((p) => p.id === paper);
  const label = role === "label";
  const doc = role === "document";
  const roleSets = label ? ["tspl", "zpl"] : doc ? ["system"] : ["escpos"];
  const papers = catalog.papers.filter((p) => (doc ? p.kind === "sheet" : p.kind === "thermal"));
  const addr = ADDRESS_HELP[connection] ?? ADDRESS_HELP.lan;

  const pickModel = (id: string) => {
    setModel(id);
    const m = models.find((x) => x.id === id);
    if (!m) return;
    setPaper(m.paper); setDpi(String(m.dpi));
    if (!m.interface.includes(connection)) setConnection(m.interface[0]!);
    if (!name.trim()) setName(`${m.make} ${m.model}`.slice(0, 60));
  };
  const pickRole = (r: string) => {
    setRole(r); setModel("");
    if (r === "label") { setCommandSet("tspl"); setPaper("label"); setMode("image"); }
    else if (r === "document") { setCommandSet("system"); setPaper("a4"); setConnection("system"); }
    else { setCommandSet("escpos"); if (paper === "label" || paper === "a4" || paper === "a5") setPaper("80mm"); }
  };

  const num = (v: string) => (v.trim() === "" ? null : Number(v));
  const save = async () => {
    setError(null);
    if (name.trim().length < 2) { setError("Give the printer a name staff will recognise, like \"Counter bill\"."); return; }
    if (connection === "system" && !address.trim()) { setError("Type the printer's name as Windows shows it."); return; }
    if (connection === "lan" && !address.trim()) { setError("Type the printer's IP address."); return; }
    if (["bluetooth", "serial"].includes(connection) && !address.trim()) { setError("Type the address of the printer."); return; }
    const c = num(chars), d = num(dots);
    if ((c !== null && (!Number.isInteger(c) || c < 16 || c > 96)) || (d !== null && (!Number.isInteger(d) || d < 192 || d > 1664 || d % 8))) { setError("Characters per line must be 16 to 96, and picture width 192 to 1664 dots in steps of 8."); return; }
    const body: PrinterInput = {
      name: name.trim(), role, model_id: model || null, command_set: commandSet, paper, dpi: Number(dpi) as never, connection, address: address.trim() || null, host_device_id: host || null,
      mode, cut, codepage, supports_qr: qr, has_drawer: drawer, drawer_pin: Number(drawerPin) as 0 | 1, beep_on_kot: beep, invert_image: invert, is_active: active,
      chars_per_line: c, width_dots: d, ...(label ? { label_width_mm: num(labelW), label_height_mm: num(labelH) } : {}),
    };
    setBusy(true);
    try {
      if (printer) await printingApi.updatePrinter(outletId, printer.id, { ...body, expected_version: printer.version });
      else await printingApi.createPrinter(outletId, body);
      await onSaved();
      toast.success(printer ? "The printer was updated." : "The printer was added. Send a test page to check it.", printer ? "Saved" : "Printer added");
      onClose();
    } catch (e) { setError(e instanceof ApiError ? e.message : "Could not save the printer."); } finally { setBusy(false); }
  };

  return (
    <Modal open onClose={onClose} size="lg" title={printer ? `Edit ${printer.name}` : "Add a printer"} dirty={!busy && name !== (printer?.name ?? "")} dismissible={!busy}
      description="Choose what it prints, then how it is connected. The model list sets the paper and speed for you."
      footer={<><Button variant="secondary" onClick={onClose} disabled={busy}>Cancel</Button><Button loading={busy} onClick={() => void save()}>{printer ? "Save changes" : "Add printer"}</Button></>}>
      <div className="d-flex flex-column gap-3">
        <div className="row g-3">
          <div className="col-12 col-md-6"><FormField label="Name" required hint="For example: Counter bill, Tandoor kitchen, Parcel stickers.">{(p) => <input className="fv-input" {...p} value={name} maxLength={60} onChange={(e) => setName(e.target.value)} />}</FormField></div>
          <div className="col-12 col-md-6"><FormField label="What does it print?">{(p) => <Select {...p} value={role} onValueChange={pickRole} options={catalog.roles.map((r) => ({ value: r.id, label: ROLE_SHORT[r.id] ?? r.label, description: r.typical }))} />}</FormField></div>
        </div>

        {!label && !doc && (
          <FormField label="Printer model" optional hint={chosen?.note ?? "Pick yours to fill in the paper and speed. Not in the list? Leave it empty and choose the paper below."}>
            {(p) => <Select {...p} value={model} onValueChange={pickModel} searchable options={[{ value: "", label: "Other / not in the list" }, ...models.map((m) => ({ value: m.id, label: `${m.make} ${m.model}`, description: `${m.paper} paper` }))]} />}
          </FormField>
        )}

        <div className="row g-3">
          <div className="col-12 col-md-6"><FormField label="How is it connected?">{(p) => <Select {...p} value={connection} onValueChange={setConnection} options={catalog.connections.filter((c) => !doc || c.id === "system").map((c) => ({ value: c.id, label: c.label }))} />}</FormField></div>
          <div className="col-12 col-md-6"><FormField label={addr.label} hint={addr.help}>{(p) => <input className="fv-input" {...p} value={address} placeholder={addr.placeholder} maxLength={200} onChange={(e) => setAddress(e.target.value)} />}</FormField></div>
        </div>

        <FormField label="Which counter prints for it?" hint={connection === "lan" ? "A network printer can be served by any counter of this outlet. Choose one only if you want a fixed counter." : "The printer is plugged into, or paired with, this counter. Its Funova app sends the slips."}>
          {(p) => <Select {...p} value={host} onValueChange={setHost} options={[{ value: ANY, label: connection === "lan" ? "Any counter of this outlet" : "Choose a counter" }, ...counters.map((d) => ({ value: d.id, label: d.name }))]} />}
        </FormField>

        {label ? (
          <div className="row g-3">
            <div className="col-6 col-md-3"><FormField label="Sticker width (mm)">{(p) => <input className="fv-input" {...p} inputMode="numeric" value={labelW} onChange={(e) => setLabelW(e.target.value.replace(/\D/g, ""))} />}</FormField></div>
            <div className="col-6 col-md-3"><FormField label="Sticker height (mm)">{(p) => <input className="fv-input" {...p} inputMode="numeric" value={labelH} onChange={(e) => setLabelH(e.target.value.replace(/\D/g, ""))} />}</FormField></div>
            <div className="col-12 col-md-6"><FormField label="Printer language" hint="TSC and most sticker printers use TSPL. Zebra uses ZPL.">{(p) => <Select {...p} value={commandSet} onValueChange={setCommandSet} options={roleSets.map((id) => ({ value: id, label: catalog.command_sets.find((c) => c.id === id)?.label ?? id }))} />}</FormField></div>
          </div>
        ) : (
          <div className="row g-3">
            <div className="col-12 col-md-6"><FormField label="Paper" hint={paperInfo ? `Prints about ${paperInfo.printable_mm} mm wide.` : undefined}>{(p) => <Select {...p} value={paper} onValueChange={(v) => { setPaper(v); setModel(model && models.find((m) => m.id === model)?.paper === v ? model : ""); }} options={papers.map((x) => ({ value: x.id, label: x.label }))} />}</FormField></div>
            {!doc && <div className="col-12 col-md-6"><FormField label="Cutter">{(p) => <Select {...p} value={cut} onValueChange={setCut} options={[{ value: "partial", label: "Cut, leave a small hinge (most)" }, { value: "full", label: "Cut fully" }, { value: "none", label: "No cutter, feed paper" }]} />}</FormField></div>}
          </div>
        )}

        {!label && !doc && (
          <div className="row g-3">
            <div className="col-12 col-md-6"><FormField label="Slip style" hint="Hindi, logo and QR codes print as a picture. Plain English prints as fast text.">{(p) => <Select {...p} value={mode} onValueChange={setMode} options={[{ value: "auto", label: "Automatic (recommended)" }, { value: "text", label: "Always plain text (fastest)" }, { value: "image", label: "Always as a picture (exact design, Hindi, logo, QR)" }]} />}</FormField></div>
            <div className="col-12 col-md-6 d-flex flex-column justify-content-end gap-2">
              <label className="d-flex align-items-center gap-2"><input type="checkbox" checked={drawer} onChange={(e) => setDrawer(e.target.checked)} /> A cash drawer is connected to this printer</label>
              {role === "kitchen" && <label className="d-flex align-items-center gap-2"><input type="checkbox" checked={beep} onChange={(e) => setBeep(e.target.checked)} /> Beep for every new kitchen slip</label>}
            </div>
          </div>
        )}

        <button type="button" className="btn btn-link p-0 text-start" onClick={() => setAdvanced((v) => !v)} aria-expanded={advanced}>{advanced ? "Hide" : "Show"} fine tuning (only if the test page looks wrong)</button>
        {advanced && (
          <div className="pos-surface p-3 d-flex flex-column gap-3">
            <div className="fv-hint">Print the test page first. The ruler line on it shows how many characters fit on one line. Type that number here if the text is cut off or too narrow.</div>
            <div className="row g-3">
              <div className="col-6 col-md-3"><FormField label="Characters per line" optional>{(p) => <input className="fv-input" {...p} inputMode="numeric" value={chars} placeholder={String(printer?.characters_per_line ?? "")} onChange={(e) => setChars(e.target.value.replace(/\D/g, ""))} />}</FormField></div>
              {!label && <div className="col-6 col-md-3"><FormField label="Picture width (dots)" optional hint="Multiple of 8.">{(p) => <input className="fv-input" {...p} inputMode="numeric" value={dots} placeholder={String(printer?.picture_width_dots ?? "")} onChange={(e) => setDots(e.target.value.replace(/\D/g, ""))} />}</FormField></div>}
              <div className="col-6 col-md-3"><FormField label="Dots per inch">{(p) => <Select {...p} value={dpi} onValueChange={setDpi} options={["150", "180", "203", "300", "600"].map((v) => ({ value: v, label: v }))} />}</FormField></div>
              {!label && !doc && <div className="col-6 col-md-3"><FormField label="Character set" hint="Change only if rupee signs or accents print wrong.">{(p) => <Select {...p} value={codepage} onValueChange={setCodepage} options={CODEPAGES.map((v) => ({ value: v, label: v === "default" ? "Default" : v.toUpperCase() }))} />}</FormField></div>}
            </div>
            <div className="d-flex flex-column gap-2">
              {!label && !doc && <label className="d-flex align-items-center gap-2"><input type="checkbox" checked={qr} onChange={(e) => setQr(e.target.checked)} /> This printer can draw QR codes itself</label>}
              {!label && !doc && <label className="d-flex align-items-center gap-2"><input type="checkbox" checked={invert} onChange={(e) => setInvert(e.target.checked)} /> Pictures come out as a negative (black and white swapped)</label>}
              {drawer && <FormField label="Cash drawer connector">{(p) => <Select {...p} value={drawerPin} onValueChange={setDrawerPin} options={[{ value: "0", label: "Pin 2 (most drawers)" }, { value: "1", label: "Pin 5 (try this if the drawer does not open)" }]} />}</FormField>}
              {printer && <label className="d-flex align-items-center gap-2"><input type="checkbox" checked={active} onChange={(e) => setActive(e.target.checked)} /> This printer is in use</label>}
            </div>
          </div>
        )}
        {error && <div className="alert alert-danger mb-0" role="alert">{error}</div>}
      </div>
    </Modal>
  );
}
