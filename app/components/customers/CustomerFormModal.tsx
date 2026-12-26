"use client";

import { useState } from "react";
import { FaUserEdit, FaUserPlus } from "react-icons/fa";
import type { CustomerFull } from "../../lib/api/orderToolsApi";
import { customersApi } from "../../lib/api/orderToolsApi";
import { ApiError } from "../../lib/apiClient";
import { addTag } from "../../lib/customerText";
import { useAction } from "../../lib/useAction";
import Button from "../ui/Button";
import FormField from "../ui/FormField";
import Modal from "../ui/Modal";
import { CuAvatar, TagPill } from "./Bits";

const IDEAS = ["vip", "regular", "family", "corporate"];

/** Add or change a guest. Nothing is compulsory, except that there must be a name or a phone number to find them by. */
export default function CustomerFormModal({ customer, onClose, onSaved }: { customer: CustomerFull | null; onClose: () => void; onSaved: (c: CustomerFull) => void | Promise<void> }) {
  const { run, busy } = useAction();
  const [name, setName] = useState(customer?.name && customer.name !== customer.phone ? customer.name : "");
  const [phone, setPhone] = useState(customer?.phone ?? "");
  const [email, setEmail] = useState(customer?.email ?? "");
  const [dob, setDob] = useState(customer?.date_of_birth?.slice(0, 10) ?? "");
  const [tags, setTags] = useState<string[]>(customer?.tags ?? []);
  const [tagText, setTagText] = useState("");
  const [taxNumber, setTaxNumber] = useState(customer?.tax_number ?? "");
  const [address, setAddress] = useState(customer?.address ?? "");
  const [notes, setNotes] = useState(customer?.notes ?? "");
  const [more, setMore] = useState(!!(customer?.tax_number || customer?.address));
  const [touched, setTouched] = useState(false);
  const [serverErr, setServerErr] = useState<string | null>(null);

  const phoneDigits = phone.replace(/\D/g, "");
  const needOne = !name.trim() && !phone.trim() ? "Write a name or a phone number, so you can find this guest later." : null;
  const phoneErr = phone.trim() && (phoneDigits.length < 7 || phoneDigits.length > 15) ? "This phone number does not look right." : null;
  const emailErr = !email.trim() || /^\S+@\S+\.\S+$/.test(email.trim()) ? null : "This email does not look right.";
  const dirty = !customer ? !!(name || phone || email || dob || tags.length || taxNumber || address || notes) : (
    name !== (customer.name !== customer.phone ? customer.name : "") || phone !== (customer.phone ?? "") || email !== (customer.email ?? "") || dob !== (customer.date_of_birth?.slice(0, 10) ?? "")
    || tags.join() !== (customer.tags ?? []).join() || taxNumber !== (customer.tax_number ?? "") || address !== (customer.address ?? "") || notes !== (customer.notes ?? ""));

  const pushTag = (raw: string) => { setTags((t) => addTag(t, raw)); setTagText(""); };

  const save = async () => {
    setTouched(true); setServerErr(null);
    if (needOne || phoneErr || emailErr) return;
    const body = { name: name.trim() || undefined, phone: phone.trim() || null, email: email.trim() || null, date_of_birth: dob || null, tags, address: address.trim(), tax_number: taxNumber.trim(), notes: notes.trim() };
    const saved = await run(() => (customer ? customersApi.update(customer.id, body) : customersApi.create(body)), {
      success: customer ? "Saved." : "Customer added.", successTitle: customer ? "Customer" : "Customer",
      silent: true, onError: (m, e) => setServerErr(e instanceof ApiError && e.code === "PHONE_TAKEN" ? "Another customer already has this phone number. Search for them instead of adding again." : e instanceof ApiError && e.code === "CUSTOMER_DELETED" ? "A deleted customer has this phone number. Open Deleted customers and restore them." : m),
    });
    if (saved) { await onSaved(saved); onClose(); }
  };
  const shown = name.trim() || phone.trim() || "New customer";

  return (
    <Modal open onClose={onClose} title={customer ? "Edit customer" : "Add a customer"} icon={customer ? <FaUserEdit /> : <FaUserPlus />} size="md" dismissible={!busy} dirty={dirty}
      description={customer ? undefined : "Everything is optional. Only a name or a phone number is needed."}
      footer={<><Button variant="secondary" onClick={onClose} disabled={busy}>Cancel</Button><Button onClick={() => void save()} loading={busy}>{customer ? "Save changes" : "Add customer"}</Button></>}>
      <div className="d-flex flex-column gap-3">
        <div className="cu-form-hero"><CuAvatar name={shown} seed={customer?.id ?? shown} size={52} /><div><div className="cu-name">{shown}</div><div className="cu-sub">{[phone.trim(), email.trim()].filter(Boolean).join(" · ") || "Details show here as you type"}</div></div></div>
        {(touched && needOne) && <div className="text-danger small fw-semibold" role="alert">{needOne}</div>}
        {serverErr && <div className="text-danger small fw-semibold" role="alert">{serverErr}</div>}
        <div className="row g-3">
          <div className="col-12 col-md-6"><FormField label="Name" optional>{(p) => <input className="fv-input" {...p} value={name} maxLength={150} onChange={(e) => setName(e.target.value)} placeholder="For example: Anil Chauhan" autoFocus />}</FormField></div>
          <div className="col-12 col-md-6"><FormField label="Phone" optional error={touched ? phoneErr : null}>{(p) => <input className="fv-input" {...p} inputMode="tel" value={phone} maxLength={30} onChange={(e) => setPhone(e.target.value)} placeholder="98765 43210" />}</FormField></div>
          <div className="col-12 col-md-6"><FormField label="Email" optional error={touched ? emailErr : null}>{(p) => <input className="fv-input" {...p} type="email" value={email} onChange={(e) => setEmail(e.target.value)} />}</FormField></div>
          <div className="col-12 col-md-6"><FormField label="Birthday" optional hint="So you can send a wish or an offer.">{(p) => <input className="fv-input" {...p} type="date" value={dob} max={new Date().toISOString().slice(0, 10)} onChange={(e) => setDob(e.target.value)} />}</FormField></div>
        </div>
        <FormField label="Labels" optional hint="Press Enter to add. Use them to find and message a group, like vip or family.">
          {(p) => (
            <div className="d-flex flex-column gap-2">
              <div className="cu-taginput">
                {tags.map((t) => <TagPill key={t} tag={t} onRemove={() => setTags(tags.filter((x) => x !== t))} />)}
                <input {...p} value={tagText} maxLength={24} placeholder={tags.length ? "" : "vip, family, corporate"} onChange={(e) => setTagText(e.target.value)}
                  onKeyDown={(e) => { if (e.key === "Enter" || e.key === ",") { e.preventDefault(); pushTag(tagText); } else if (e.key === "Backspace" && !tagText && tags.length) setTags(tags.slice(0, -1)); }}
                  onBlur={() => tagText.trim() && pushTag(tagText)} />
              </div>
              <div className="cu-suggest">{IDEAS.filter((i) => !tags.includes(i)).map((i) => <button key={i} type="button" onClick={() => pushTag(i)}>+ {i}</button>)}</div>
            </div>
          )}
        </FormField>
        <FormField label="Note" optional hint="For your staff only, for example: likes the corner table.">{(p) => <textarea className="fv-input" {...p} rows={2} value={notes} maxLength={1000} onChange={(e) => setNotes(e.target.value)} />}</FormField>
        {!more ? <button type="button" className="btn btn-link p-0 text-start fw-semibold text-decoration-none" onClick={() => setMore(true)}>+ GST number and address (for a business guest)</button> : (
          <>
            <FormField label="GST number" optional hint="Only for a business guest who wants a GST invoice.">{(p) => <input className="fv-input" {...p} value={taxNumber} maxLength={50} onChange={(e) => setTaxNumber(e.target.value.toUpperCase())} />}</FormField>
            <FormField label="Address" optional>{(p) => <textarea className="fv-input" {...p} rows={2} value={address} onChange={(e) => setAddress(e.target.value)} />}</FormField>
          </>
        )}
      </div>
    </Modal>
  );
}
