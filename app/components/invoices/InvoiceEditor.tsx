"use client";

import { useEffect, useMemo, useState } from "react";
import { FaBuilding, FaCalendarAlt, FaListUl, FaPlus, FaRegStickyNote, FaStamp, FaUserTie, FaRupeeSign } from "react-icons/fa";
import { listOf, type Client, type DraftBody, type PreviewBody, type Invoice, type InvoicingApi, type Registration, type Rounding } from "../../lib/api/invoicingApi";
import { blankLine, estimate, isIntra, lineFromServer, lineProblems, lineToBody, ROUNDING_LABEL, todayIso, type LineDraft } from "../../lib/invoiceText";
import { formatRupees, rupeesToPaise } from "../../lib/money";
import { useToast } from "../../context/ToastContext";
import { cardStyle, COLOR, errorStyle, Tile } from "../cash/ui";
import { UnderTabs } from "../expenses/shared";
import Button from "../ui/Button";
import DatePicker from "../ui/DatePicker";
import FormField from "../ui/FormField";
import Modal from "../ui/Modal";
import Select from "../ui/Select";
import { ErrorState, LoadingState } from "../ui/StateBoxes";
import { ClientForm } from "./ClientsTab";
import PaperFrame from "./PaperFrame";
import LinesEditor, { nextLineKey } from "./LinesEditor";
import { errText, loadWatermark, Panel, saveWatermark, StatePick, useHsn } from "./shared";

type EditTab = "edit" | "preview";
const MARKS = ["ORIGINAL", "DUPLICATE", "COPY", "PAID"];

/** Make a new invoice, or change a draft, in one window with an "Edit details" and a "Preview" tab. Nothing gets a number until it is issued. */
export default function InvoiceEditor({ api, invoice, canCreateClient, onClose, onSaved }: { api: InvoicingApi; outletId?: string; invoice: Invoice | null; canCreateClient: boolean; onClose: () => void; onSaved: (inv: Invoice) => void }) {
  const [regs, setRegs] = useState<Registration[] | null>(null);
  const [clients, setClients] = useState<Client[] | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [tries, setTries] = useState(0);
  const hsn = useHsn(api);
  const toast = useToast();
  const [tab, setTab] = useState<EditTab>("edit");

  const [registrationId, setRegistrationId] = useState(invoice?.registration_id ?? "");
  const [clientId, setClientId] = useState(invoice?.client_id ?? "");
  const [date, setDate] = useState(invoice?.invoice_date ?? todayIso());
  const [due, setDue] = useState(invoice?.due_date ?? "");
  const [supply, setSupply] = useState(invoice?.place_of_supply ?? "");
  const [supplyTouched, setSupplyTouched] = useState(!!invoice?.place_of_supply);
  const [inclusive, setInclusive] = useState(invoice?.rates_include_gst ?? false);
  const [reverse, setReverse] = useState(invoice?.reverse_charge ?? false);
  const [rounding, setRounding] = useState<Rounding>(invoice?.rounding ?? "nearest_rupee");
  const [reference, setReference] = useState(invoice?.reference ?? "");
  const [notes, setNotes] = useState(invoice?.notes ?? "");
  const [terms, setTerms] = useState(invoice?.terms ?? "");
  const [lines, setLines] = useState<LineDraft[]>(() => invoice?.lines.length ? invoice.lines.map((l) => lineFromServer(l, nextLineKey())) : [blankLine(nextLineKey())]);
  const [wm, setWm] = useState(() => (typeof window === "undefined" ? { text: "", logo: false } : loadWatermark()));
  const [touched, setTouched] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [newClient, setNewClient] = useState(false);
  const [paper, setPaper] = useState<string | null>(null);
  const [paperError, setPaperError] = useState<string | null>(null);
  const [paperBusy, setPaperBusy] = useState(false);

  useEffect(() => {
    let live = true;
    Promise.all([api.registrations(), api.clients({ limit: 100 })])
      .then(([r, c]) => {
        if (!live) return;
        const rr = listOf(r).filter((x) => x.is_active || x.id === invoice?.registration_id);
        setRegs(rr); setClients(listOf(c).filter((x) => x.is_active || x.id === invoice?.client_id));
        setRegistrationId((cur) => cur || rr.find((x) => x.is_default)?.id || rr[0]?.id || "");
      })
      .catch((e) => { if (live) setLoadError(errText(e)); });
    return () => { live = false; };
  }, [api, invoice, tries]);

  const reg = regs?.find((r) => r.id === registrationId) ?? null;
  const client = clients?.find((c) => c.id === clientId) ?? null;
  // Until the person picks it, the place of supply follows the client (or the seller's own state).
  const effectiveSupply = supplyTouched ? supply : client?.state_code || supply || reg?.state_code || "";
  const intra = isIntra(reg?.state_code, effectiveSupply);
  const est = useMemo(() => estimate(lines, { inclusive, intra }), [lines, inclusive, intra]);
  // The Preview tab asks the server to draw the draft with the real invoice template (the same one used for PDF and print).
  const previewKey = JSON.stringify({
    registration_id: registrationId || undefined, client_id: clientId || undefined, invoice_date: date || undefined, due_date: due || undefined, place_of_supply: effectiveSupply || undefined,
    reverse_charge: reverse, rates_include_gst: inclusive, rounding, reference: reference.trim() || undefined, notes: notes.trim() || undefined, terms: terms.trim() || undefined,
    lines: lines.map((l) => ({ description: l.description.trim(), hsn_sac: l.hsn_sac.trim(), unit: l.unit.trim() || null, quantity: Number(l.quantity) || 0, rate_paise: rupeesToPaise(l.rate) ?? 0, discount_paise: (l.discount.trim() ? rupeesToPaise(l.discount) : 0) ?? 0, gst_bp: l.gst_bp })),
  } satisfies PreviewBody);
  useEffect(() => {
    if (tab !== "preview" || !regs?.length) return;
    let live = true;
    const t = setTimeout(() => {
      setPaperBusy(true);
      api.preview(JSON.parse(previewKey) as PreviewBody).then(({ blob }) => blob.text())
        .then((h) => { if (live) { setPaper(h); setPaperError(null); } })
        .catch((e) => { if (live) setPaperError(errText(e)); })
        .finally(() => { if (live) setPaperBusy(false); });
    }, 250);
    return () => { live = false; clearTimeout(t); };
  }, [api, tab, previewKey, regs, tries]);
  const lineErrors = lines.some((l) => Object.keys(lineProblems(l)).length);
  const problems: string[] = [];
  if (!registrationId) problems.push("Choose the GST details you are billing from.");
  if (!clientId) problems.push("Choose who the invoice is for.");
  if (!effectiveSupply) problems.push("Choose the state where the service or goods go.");
  if (lineErrors) problems.push("Fix the items marked in red.");
  if (due && date && due < date) problems.push("The due date is before the invoice date. Change one of them.");
  const shown = touched && problems.length ? problems[0] : error;

  const setMark = (next: { text: string; logo: boolean }) => { setWm(next); saveWatermark(next); };

  const save = async () => {
    setTouched(true); setError(null);
    if (problems.length) { setTab("edit"); return; }
    setBusy(true);
    const body: DraftBody = {
      registration_id: registrationId, client_id: clientId, invoice_date: date || null, due_date: due || null, place_of_supply: effectiveSupply, reverse_charge: reverse, rates_include_gst: inclusive, rounding,
      reference: reference.trim() || null, notes: notes.trim() || null, terms: terms.trim() || null, lines: lines.map(lineToBody),
    };
    try {
      const saved = invoice ? await api.save(invoice.id, body, invoice.version) : await api.create({ ...body, client_id: clientId, lines: body.lines! });
      toast.success("The draft is saved. Check it before you issue.", "Saved"); onSaved(saved);
    } catch (e) { setError(errText(e)); } finally { setBusy(false); }
  };

  const title = invoice ? `Change draft${invoice.invoice_no ? ` ${invoice.invoice_no}` : ""}` : "New invoice";
  const footer = <>
    <Button variant="secondary" className="me-auto" onClick={onClose} disabled={busy}>Cancel</Button>
    {tab === "edit" && <Button variant="soft" onClick={() => setTab("preview")} disabled={busy}>Preview</Button>}
    <Button loading={busy} onClick={() => void save()}>Save and review</Button>
  </>;
  const needSetup = !!regs && !regs.length;
  const e = (v: boolean) => (touched && v ? "Required" : null);

  return (
    <Modal open onClose={onClose} title={title} icon={<FaRupeeSign />} size="xl" dirty dismissible={!busy} footer={needSetup ? undefined : footer}
      description={invoice?.corrected_from ? `This corrects ${invoice.corrected_from.invoice_no}. When you issue it, the old one is replaced.` : "A draft has no number yet. The number is given when you issue it."}>
      {loadError && !regs ? <ErrorState message={loadError} onRetry={() => { setLoadError(null); setTries((n) => n + 1); }} /> :
        !regs || !clients ? <LoadingState label="Opening the invoice..." /> :
        needSetup ? <div className="alert alert-warning mb-0" role="status">Add your GST details first (the “My GST details” tab). An invoice must say which GSTIN it is issued under.</div> : (
          <div className="d-flex flex-column gap-3">
            <UnderTabs tabs={[{ id: "edit" as EditTab, label: "Edit details" }, { id: "preview" as EditTab, label: "Preview" }]} value={tab} onChange={setTab} />
            {shown && <div role="alert" style={errorStyle}>{shown}</div>}

            {tab === "edit" ? (
              <div className="row g-3">
                <div className="col-12 col-xl-8 d-flex flex-column gap-3">
                  <Panel icon={<FaBuilding />} title="Billed by" sub="The GST registration this invoice is issued under">
                    <FormField label="GST details" required error={e(!registrationId)} hint={reg ? `${reg.legal_name} · GSTIN ${reg.gstin}` : undefined}>
                      {(x) => <Select id={x.id} value={registrationId} onValueChange={setRegistrationId} options={regs.map((r) => ({ value: r.id, label: r.label, description: `${r.gstin}${r.state ? ` · ${r.state}` : ""}` }))} />}
                    </FormField>
                  </Panel>
                  <Panel icon={<FaUserTie />} title="Client details" sub="Who the invoice is for" right={canCreateClient ? <Button variant="soft" size="sm" leftIcon={<FaPlus />} onClick={() => setNewClient(true)}>New client</Button> : undefined}>
                    <FormField label="Client" required error={e(!clientId)} hint={client ? `${client.gstin ?? "No GSTIN"}${client.state ? ` · ${client.state}` : ""}` : "Type to search by name or GSTIN"}>
                      {(x) => <Select id={x.id} value={clientId} searchable placeholder="Choose a client" onValueChange={setClientId} options={clients.map((c) => ({ value: c.id, label: c.name, description: [c.gstin, c.state].filter(Boolean).join(" · ") || undefined }))} />}
                    </FormField>
                  </Panel>
                  <Panel icon={<FaCalendarAlt />} title="Dates and place of supply" sub="The state decides CGST + SGST or IGST">
                    <div className="row g-3">
                      <div className="col-md-4"><FormField label="Invoice date">{(x) => <DatePicker id={x.id} value={date} onChange={setDate} />}</FormField></div>
                      <div className="col-md-4"><FormField label="Due date" optional>{(x) => <DatePicker id={x.id} value={due} min={date || undefined} clearable onChange={setDue} />}</FormField></div>
                      <div className="col-md-4"><FormField label="Your reference" optional hint="Order or PO number">{(x) => <input className="fv-input" {...x} value={reference} maxLength={100} onChange={(ev) => setReference(ev.target.value)} />}</FormField></div>
                      <div className="col-12"><FormField label="Place of supply" required error={e(!effectiveSupply)} hint={reg && effectiveSupply ? (intra ? "Same state as you: CGST + SGST is charged." : "Another state: IGST is charged.") : "The state where the goods or service go."}>{(x) => <StatePick id={x.id} value={effectiveSupply} invalid={touched && !effectiveSupply} onChange={(v) => { setSupply(v); setSupplyTouched(true); }} />}</FormField></div>
                    </div>
                  </Panel>
                  <Panel icon={<FaListUl />} title="Items" sub="Search the HSN or SAC code by number or name; the usual GST rate comes with it">
                    <LinesEditor lines={lines} onChange={setLines} hsn={hsn} showErrors={touched} inclusive={inclusive} />
                  </Panel>
                  <Panel icon={<FaRegStickyNote />} title="Notes and terms" sub="Printed at the bottom of the invoice">
                    <div className="row g-3">
                      <div className="col-md-6"><FormField label="Note for the client" optional>{(x) => <textarea className="fv-input" {...x} rows={3} maxLength={1000} value={notes} onChange={(ev) => setNotes(ev.target.value)} />}</FormField></div>
                      <div className="col-md-6"><FormField label="Terms" optional hint={reg?.terms && !terms ? "Empty means your usual terms are printed." : undefined}>{(x) => <textarea className="fv-input" {...x} rows={3} maxLength={1000} value={terms} onChange={(ev) => setTerms(ev.target.value)} />}</FormField></div>
                    </div>
                  </Panel>
                </div>
                <div className="col-12 col-xl-4 d-flex flex-column gap-3">
                  <div className="position-sticky d-flex flex-column gap-3" style={{ top: 0 }}>
                    <Tile fill="theme" label="Invoice total" value={formatRupees(est.total)} hint={`${formatRupees(est.taxable)} before GST · ${intra ? "CGST + SGST" : "IGST"} ${formatRupees(est.cgst + est.sgst + est.igst)}`} />
                    <Panel icon={<FaRupeeSign />} title="Amount options">
                      <div className="mb-3">
                        <div style={{ fontSize: 14, fontWeight: 600, marginBottom: 6 }}>The rates I type are</div>
                        <div role="group" aria-label="Do the rates include GST" className="d-flex gap-1 p-1" style={{ background: "var(--bg-surface-muted, rgba(0,0,0,.06))", borderRadius: 12 }}>
                          {([[false, "Without GST"], [true, "With GST included"]] as const).map(([v, label]) => (
                            <button key={label} type="button" aria-pressed={inclusive === v} onClick={() => setInclusive(v)} className="border-0 flex-fill"
                              style={{ padding: "8px 6px", borderRadius: 9, fontSize: 13, fontWeight: 600, cursor: "pointer", background: inclusive === v ? "var(--bg-surface, #fff)" : "transparent", boxShadow: inclusive === v ? "0 1px 4px rgba(0,0,0,.15)" : "none", color: "inherit" }}>{label}</button>
                          ))}
                        </div>
                        <div style={{ fontSize: 12.5, color: COLOR.mute, marginTop: 6 }}>{inclusive ? "GST is taken out of the rate you type: 118 becomes 100 + 18." : "GST is added on top of the rate you type: 100 becomes 118."}</div>
                      </div>
                      <label className="d-flex align-items-start gap-2 mb-3"><input type="checkbox" className="mt-1" checked={reverse} onChange={(ev) => setReverse(ev.target.checked)} /><span style={{ fontSize: 14 }}>Tax is paid by the client (reverse charge)</span></label>
                      <FormField label="Round off">{(x) => <Select id={x.id} value={rounding} onValueChange={(v) => setRounding(v as Rounding)} options={(Object.keys(ROUNDING_LABEL) as Rounding[]).map((r) => ({ value: r, label: ROUNDING_LABEL[r] }))} />}</FormField>
                      <div style={{ fontSize: 12.5, color: COLOR.mute }} data-testid="estimate">An estimate while you type. The exact amount is worked out when you save.</div>
                    </Panel>
                    <WatermarkBox wm={wm} onChange={setMark} hasLogo={!!reg?.has_logo} />
                  </div>
                </div>
              </div>
            ) : (
              <div className="d-flex flex-column gap-3">
                <div style={{ ...cardStyle, padding: "10px 14px" }}><WatermarkBox wm={wm} onChange={setMark} hasLogo={!!reg?.has_logo} compact /></div>
                {paper ? <PaperFrame html={paper} mark={wm} title="Invoice preview" busy={paperBusy} />
                  : paperError ? <ErrorState message={paperError} onRetry={() => { setPaperError(null); setTries((n) => n + 1); }} />
                  : <LoadingState label="Drawing the invoice..." />}
                {paper && paperError && <div role="alert" style={errorStyle}>{paperError}</div>}
              </div>
            )}
          </div>
        )}
      {newClient && <ClientForm api={api} client={null} onClose={() => setNewClient(false)} onSaved={(c) => { setClients((l) => [...(l ?? []), c]); setClientId(c.id); setNewClient(false); }} />}
    </Modal>
  );
}

/** A faint word or the logo across the invoice, like the old software. It is kept in this browser. */
export function WatermarkBox({ wm, onChange, hasLogo, compact }: { wm: { text: string; logo: boolean }; onChange: (w: { text: string; logo: boolean }) => void; hasLogo: boolean; compact?: boolean }) {
  const none = !wm.text && !wm.logo;
  const pill = (on: boolean, label: string, click: () => void) => (
    <button key={label} type="button" aria-pressed={on} onClick={click} className="border-0" style={{ padding: "6px 14px", borderRadius: 999, fontSize: 13, fontWeight: 600, cursor: "pointer", background: on ? "var(--accent)" : "var(--bg-surface-muted, rgba(0,0,0,.06))", color: on ? "var(--accent-contrast, #fff)" : "inherit" }}>{label}</button>
  );
  if (compact) return <WatermarkSelect wm={wm} onChange={onChange} hasLogo={hasLogo} />;
  return (
    <Panel icon={<FaStamp />} title="Watermark" sub="A faint word across the paper. Shown in the preview and in downloads.">
      <div className="d-flex flex-column gap-2">
        <div className="d-flex flex-wrap gap-2">
          {pill(none, "None", () => onChange({ text: "", logo: false }))}
          {MARKS.map((m) => pill(wm.text === m, m, () => onChange({ text: m, logo: false })))}
          {hasLogo && pill(wm.logo && !wm.text, "My logo", () => onChange({ text: "", logo: true }))}
        </div>
        <input className="fv-input" aria-label="Your own watermark word" placeholder="Or type your own word" maxLength={30} value={MARKS.includes(wm.text) ? "" : wm.text} onChange={(ev) => onChange({ text: ev.target.value, logo: false })} />
      </div>
    </Panel>
  );
}

/** One small drop-down instead of a row of pills: None, a ready word, the logo, or your own word. */
function WatermarkSelect({ wm, onChange, hasLogo }: { wm: { text: string; logo: boolean }; onChange: (w: { text: string; logo: boolean }) => void; hasLogo: boolean }) {
  const [own, setOwn] = useState(() => !!wm.text && !MARKS.includes(wm.text));
  const value = own ? "own" : wm.logo && !wm.text ? "logo" : MARKS.includes(wm.text) ? wm.text : "none";
  const pick = (v: string) => {
    setOwn(v === "own");
    if (v === "none") onChange({ text: "", logo: false });
    else if (v === "logo") onChange({ text: "", logo: true });
    else if (v === "own") onChange({ text: MARKS.includes(wm.text) ? "" : wm.text, logo: false });
    else onChange({ text: v, logo: false });
  };
  return (
    <div className="d-flex flex-wrap align-items-center gap-2">
      <span className="d-inline-flex align-items-center gap-2" style={{ fontWeight: 600, fontSize: 14 }}><FaStamp aria-hidden="true" /> Watermark</span>
      <div style={{ width: 190 }}>
        <Select value={value} searchable={false} onValueChange={pick} aria-label="Watermark"
          options={[{ value: "none", label: "None" }, ...MARKS.map((m) => ({ value: m, label: m })), ...(hasLogo ? [{ value: "logo", label: "My logo" }] : []), { value: "own", label: "My own word…" }]} />
      </div>
      {own && <input className="fv-input" style={{ width: 170 }} aria-label="Your own watermark word" placeholder="Type a word" maxLength={30} autoFocus value={wm.text} onChange={(ev) => onChange({ text: ev.target.value, logo: false })} />}
    </div>
  );
}
