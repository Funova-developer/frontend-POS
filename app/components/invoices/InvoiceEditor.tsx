"use client";

import { useEffect, useMemo, useState } from "react";
import { FaArrowLeft, FaPlus } from "react-icons/fa";
import { listOf, type Client, type DraftBody, type Invoice, type InvoicingApi, type Registration, type Rounding } from "../../lib/api/invoicingApi";
import { blankLine, estimate, isIntra, lineFromServer, lineProblems, lineToBody, ROUNDING_LABEL, todayIso, type LineDraft } from "../../lib/invoiceText";
import { formatRupees } from "../../lib/money";
import { useToast } from "../../context/ToastContext";
import Button from "../ui/Button";
import FormField from "../ui/FormField";
import Select from "../ui/Select";
import { ErrorState, LoadingState } from "../ui/StateBoxes";
import { ClientForm } from "./ClientsTab";
import LinesEditor, { nextLineKey } from "./LinesEditor";
import { errText, StatePick, useHsn } from "./shared";

/** Make a new invoice, or change a draft. Nothing gets a number until it is issued, so a draft can be changed freely. */
export default function InvoiceEditor({ api, invoice, canCreateClient, onBack, onSaved }: { api: InvoicingApi; invoice: Invoice | null; canCreateClient: boolean; onBack: () => void; onSaved: (inv: Invoice) => void }) {
  const [regs, setRegs] = useState<Registration[] | null>(null);
  const [clients, setClients] = useState<Client[] | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [tries, setTries] = useState(0);
  const hsn = useHsn(api);
  const toast = useToast();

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
  const [touched, setTouched] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [newClient, setNewClient] = useState(false);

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
  const lineErrors = lines.some((l) => Object.keys(lineProblems(l)).length);
  const problems: string[] = [];
  if (!registrationId) problems.push("Choose the GST details you are billing from.");
  if (!clientId) problems.push("Choose who the invoice is for.");
  if (!effectiveSupply) problems.push("Choose the state where the service or goods go.");
  if (lineErrors) problems.push("Fix the items marked in red.");
  if (due && date && due < date) problems.push("The due date is before the invoice date. Change one of them.");

  const save = async (): Promise<Invoice | null> => {
    setTouched(true); setError(null);
    if (problems.length) return null;
    setBusy(true);
    const body: DraftBody = {
      registration_id: registrationId, client_id: clientId, invoice_date: date || null, due_date: due || null, place_of_supply: effectiveSupply, reverse_charge: reverse, rates_include_gst: inclusive, rounding,
      reference: reference.trim() || null, notes: notes.trim() || null, terms: terms.trim() || null, lines: lines.map(lineToBody),
    };
    try {
      const saved = invoice ? await api.save(invoice.id, body, invoice.version) : await api.create({ ...body, client_id: clientId, lines: body.lines! });
      return saved;
    } catch (e) { setError(errText(e)); return null; } finally { setBusy(false); }
  };

  if (loadError && !regs) return <ErrorState message={loadError} onRetry={() => { setLoadError(null); setTries((n) => n + 1); }} />;
  if (!regs || !clients) return <LoadingState label="Opening the invoice..." />;
  if (!regs.length) return (
    <div><Button variant="ghost" leftIcon={<FaArrowLeft />} onClick={onBack}>Back</Button>
      <div className="alert alert-warning mt-3" role="status">Add your GST details first (the “My GST details” tab). An invoice must say which GSTIN it is issued under.</div></div>
  );
  const e = (v: boolean) => (touched && v ? "Required" : null);
  return (
    <div>
      <div className="d-flex flex-wrap align-items-center justify-content-between gap-2 mb-3">
        <div className="d-flex align-items-center gap-2"><Button variant="ghost" leftIcon={<FaArrowLeft />} onClick={onBack}>Back</Button><h2 className="h5 fw-bold mb-0">{invoice ? `Change draft${invoice.invoice_no ? ` ${invoice.invoice_no}` : ""}` : "New GST invoice"}</h2></div>
        {invoice?.corrected_from && <span className="text-secondary" style={{ fontSize: "0.85rem" }}>This corrects {invoice.corrected_from.invoice_no}. When you issue it, the old one is replaced.</span>}
      </div>
      {(touched && problems.length ? problems[0] : error) && <div className="alert alert-danger py-2" role="alert">{touched && problems.length ? problems[0] : error}</div>}
      <div className="row g-3">
        <div className="col-12 col-xl-8 d-flex flex-column gap-3">
          <section className="pos-surface p-3">
            <h3 className="h6 fw-bold">Who and when</h3>
            <div className="row g-3">
              <div className="col-md-6"><FormField label="Billed by (your GSTIN)" required error={e(!registrationId)} hint={reg ? `${reg.legal_name} · ${reg.state ?? ""}` : undefined}>{(x) => <Select id={x.id} value={registrationId} onValueChange={setRegistrationId} options={regs.map((r) => ({ value: r.id, label: `${r.label} · ${r.gstin}` }))} />}</FormField></div>
              <div className="col-md-6">
                <FormField label="Billed to (client)" required error={e(!clientId)} hint={client ? `${client.gstin ?? "No GSTIN"}${client.state ? ` · ${client.state}` : ""}` : undefined}>
                  {(x) => <Select id={x.id} value={clientId} searchable placeholder="Choose a client" onValueChange={setClientId} options={clients.map((c) => ({ value: c.id, label: c.name, description: c.gstin ?? undefined }))} />}
                </FormField>
                {canCreateClient && <Button variant="ghost" size="sm" leftIcon={<FaPlus />} onClick={() => setNewClient(true)}>Add a new client</Button>}
              </div>
              <div className="col-md-4"><FormField label="Invoice date">{(x) => <input className="fv-input" {...x} type="date" value={date} onChange={(ev) => setDate(ev.target.value)} />}</FormField></div>
              <div className="col-md-4"><FormField label="Due date" optional>{(x) => <input className="fv-input" {...x} type="date" value={due} min={date || undefined} onChange={(ev) => setDue(ev.target.value)} />}</FormField></div>
              <div className="col-md-4"><FormField label="Your reference" optional hint="Order or PO number">{(x) => <input className="fv-input" {...x} value={reference} maxLength={100} onChange={(ev) => setReference(ev.target.value)} />}</FormField></div>
              <div className="col-12"><FormField label="Place of supply" required error={e(!effectiveSupply)} hint={reg && effectiveSupply ? (intra ? "Same state as you: CGST + SGST is charged." : "Another state: IGST is charged.") : "The state where the goods or service go."}>{(x) => <StatePick id={x.id} value={effectiveSupply} onChange={(v) => { setSupply(v); setSupplyTouched(true); }} />}</FormField></div>
            </div>
          </section>
          <section className="pos-surface p-3">
            <h3 className="h6 fw-bold mb-3">Items</h3>
            <LinesEditor lines={lines} onChange={setLines} hsn={hsn} showErrors={touched} />
          </section>
          <section className="pos-surface p-3">
            <h3 className="h6 fw-bold">Notes</h3>
            <div className="row g-3">
              <div className="col-md-6"><FormField label="Note for the client" optional>{(x) => <textarea className="fv-input" {...x} rows={3} maxLength={1000} value={notes} onChange={(ev) => setNotes(ev.target.value)} />}</FormField></div>
              <div className="col-md-6"><FormField label="Terms" optional hint={reg?.terms && !terms ? "Empty means your usual terms are printed." : undefined}>{(x) => <textarea className="fv-input" {...x} rows={3} maxLength={1000} value={terms} onChange={(ev) => setTerms(ev.target.value)} />}</FormField></div>
            </div>
          </section>
        </div>
        <div className="col-12 col-xl-4">
          <div className="pos-surface p-3 position-sticky" style={{ top: 12 }}>
            <h3 className="h6 fw-bold">Amount</h3>
            <div className="d-flex flex-column gap-1 mb-3" style={{ fontSize: "0.9rem" }} data-testid="estimate">
              <Row k="Before GST" v={formatRupees(est.taxable)} />
              {intra ? <><Row k="CGST" v={formatRupees(est.cgst)} /><Row k="SGST" v={formatRupees(est.sgst)} /></> : <Row k="IGST" v={formatRupees(est.igst)} />}
              <hr className="my-1" />
              <Row k="Total" v={formatRupees(est.total)} strong />
              <div className="text-secondary" style={{ fontSize: "0.76rem" }}>An estimate while you type. The exact amount (and round off) is worked out when you save.</div>
            </div>
            <label className="d-flex align-items-start gap-2 mb-2"><input type="checkbox" className="mt-1" checked={inclusive} onChange={(ev) => setInclusive(ev.target.checked)} /><span style={{ fontSize: "0.88rem" }}>The rates I typed already include GST</span></label>
            <label className="d-flex align-items-start gap-2 mb-3"><input type="checkbox" className="mt-1" checked={reverse} onChange={(ev) => setReverse(ev.target.checked)} /><span style={{ fontSize: "0.88rem" }}>Tax is paid by the client (reverse charge)</span></label>
            <FormField label="Round off">{(x) => <select className="fv-input" {...x} value={rounding} onChange={(ev) => setRounding(ev.target.value as Rounding)}>{(Object.keys(ROUNDING_LABEL) as Rounding[]).map((r) => <option key={r} value={r}>{ROUNDING_LABEL[r]}</option>)}</select>}</FormField>
            <div className="d-grid gap-2 mt-3">
              <Button loading={busy} onClick={async () => { const s = await save(); if (s) { toast.success("The draft is saved. Check it before you issue.", "Saved"); onSaved(s); } }}>Save and review</Button>
              <Button variant="secondary" onClick={onBack} disabled={busy}>Cancel</Button>
            </div>
            <p className="text-secondary mt-2 mb-0" style={{ fontSize: "0.76rem" }}>A draft has no invoice number yet. The number is given when you issue it, and after that the invoice cannot be changed.</p>
          </div>
        </div>
      </div>
      {newClient && <ClientForm api={api} client={null} onClose={() => setNewClient(false)} onSaved={(c) => { setClients((l) => [...(l ?? []), c]); setClientId(c.id); setNewClient(false); }} />}
    </div>
  );
}
const Row = ({ k, v, strong }: { k: string; v: string; strong?: boolean }) => <div className="d-flex justify-content-between"><span className={strong ? "fw-bold" : "text-secondary"}>{k}</span><span className={strong ? "fw-bold" : ""} style={{ fontVariantNumeric: "tabular-nums" }}>{v}</span></div>;
