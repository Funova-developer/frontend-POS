"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { FaPlus, FaSearch, FaUserFriends } from "react-icons/fa";
import { useAuth } from "../context/AuthContext";
import { CustomerFull, customersApi } from "../lib/api/orderToolsApi";
import { ApiError } from "../lib/apiClient";
import { useAction } from "../lib/useAction";
import { useFeatures } from "../lib/useFeatures";
import PageHeader from "./PageHeader";
import ReadOnlyNote from "./setup/ReadOnlyNote";
import Button from "./ui/Button";
import FormField from "./ui/FormField";
import Modal from "./ui/Modal";
import { EmptyState, ErrorState, LoadingState, PagedControls } from "./ui/StateBoxes";

const LIMIT = 20;

export default function CustomersView() {
  const { canAnywhere } = useAuth();
  const canManage = canAnywhere("customer.manage");
  const features = useFeatures();
  const showPoints = features.on("loyalty");
  const [search, setSearch] = useState("");
  const [term, setTerm] = useState("");
  const [page, setPage] = useState(1);
  const [rows, setRows] = useState<CustomerFull[] | null>(null);
  const [meta, setMeta] = useState({ total: 0, pages: 1 });
  const [error, setError] = useState<string | null>(null);
  const [editing, setEditing] = useState<CustomerFull | "new" | null>(null);

  // Typing in the box searches after a short pause, not on every key.
  useEffect(() => {
    const t = setTimeout(() => { setTerm(search.trim()); setPage(1); }, 350);
    return () => clearTimeout(t);
  }, [search]);

  const load = useCallback(async () => {
    try {
      const res = await customersApi.list({ search: term || undefined, page, limit: LIMIT });
      setRows(res.data); setMeta({ total: res.meta.total, pages: res.meta.pages }); setError(null);
    } catch (e) { setError(e instanceof ApiError ? e.message : "Could not load the customers."); }
  }, [term, page]);
  useEffect(() => { const t = setTimeout(() => void load(), 0); return () => clearTimeout(t); }, [load]);

  return (
    <div className="d-flex flex-column gap-3">
      <PageHeader badge="Customers" title="Customers" icon={<FaUserFriends />}
        subtitle="Guests you have saved. Pick them on a bill to keep their name and phone on the invoice."
        actions={canManage ? <Button leftIcon={<FaPlus size={11} />} onClick={() => setEditing("new")}>Add a customer</Button> : undefined} />
      {!canManage && <ReadOnlyNote what="the customers" />}

      <div className="pos-surface p-3 p-md-4">
        <div className="position-relative mb-3" style={{ maxWidth: 360 }}>
          <FaSearch size={12} className="position-absolute text-secondary" style={{ left: 12, top: 13 }} />
          <input className="fv-input" style={{ paddingLeft: 32 }} placeholder="Search by name or phone" value={search} onChange={(e) => setSearch(e.target.value)} aria-label="Search customers" />
        </div>

        {error ? <ErrorState message={error} onRetry={() => void load()} /> : rows === null ? <LoadingState label="Loading customers..." /> : rows.length === 0 ? (
          <EmptyState title={term ? "Nobody matches that" : "No customers yet"} description={term ? "Try a shorter name or part of the phone number." : canManage ? "Add a guest here, or from the bill while billing." : undefined}
            action={canManage && !term ? <Button onClick={() => setEditing("new")}>Add a customer</Button> : undefined} />
        ) : (
          <>
            <div className="table-responsive">
              <table className="table pos-table align-middle mb-0">
                <thead><tr><th>Name</th><th>Phone</th><th>Email</th><th>GST number</th>{showPoints && <th className="text-end">Points</th>}{canManage && <th />}</tr></thead>
                <tbody>
                  {rows.map((c) => (
                    <tr key={c.id}>
                      <td className="fw-semibold"><Link href={`/customers/profile?id=${c.id}`} className="text-decoration-none">{c.name}</Link>{c.notes ? <div className="small text-secondary fw-normal">{c.notes}</div> : null}</td>
                      <td>{c.phone || <span className="text-secondary">-</span>}</td>
                      <td>{c.email || <span className="text-secondary">-</span>}</td>
                      <td>{c.tax_number || <span className="text-secondary">-</span>}</td>
                      {showPoints && <td className="text-end tabular-nums">{c.loyalty_points ?? 0}</td>}
                      {canManage && <td className="text-end"><Button size="sm" variant="secondary" onClick={() => setEditing(c)}>Edit</Button></td>}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <PagedControls page={page} pages={meta.pages} total={meta.total} limit={LIMIT} onPageChange={setPage} />
          </>
        )}
      </div>

      {editing && <CustomerModal customer={editing === "new" ? null : editing} onClose={() => setEditing(null)} onSaved={load} />}
    </div>
  );
}

function CustomerModal({ customer, onClose, onSaved }: { customer: CustomerFull | null; onClose: () => void; onSaved: () => void | Promise<void> }) {
  const { run, busy } = useAction();
  const [name, setName] = useState(customer?.name ?? "");
  const [phone, setPhone] = useState(customer?.phone ?? "");
  const [email, setEmail] = useState(customer?.email ?? "");
  const [taxNumber, setTaxNumber] = useState(customer?.tax_number ?? "");
  const [address, setAddress] = useState(customer?.address ?? "");
  const [notes, setNotes] = useState(customer?.notes ?? "");
  const [touched, setTouched] = useState(false);

  const nameErr = name.trim() ? null : "Write the guest's name.";
  const emailErr = !email.trim() || /^\S+@\S+\.\S+$/.test(email.trim()) ? null : "This email does not look right.";
  const dirty = name !== (customer?.name ?? "") || phone !== (customer?.phone ?? "") || email !== (customer?.email ?? "")
    || taxNumber !== (customer?.tax_number ?? "") || address !== (customer?.address ?? "") || notes !== (customer?.notes ?? "");

  const save = async () => {
    setTouched(true);
    if (nameErr || emailErr) return;
    const body = {
      name: name.trim(),
      phone: phone.trim() || null,
      email: email.trim() || null,
      address: address.trim(),
      tax_number: taxNumber.trim(),
      notes: notes.trim(),
    };
    const ok = await run(() => (customer ? customersApi.update(customer.id, body) : customersApi.create(body)), { success: customer ? "The customer was saved." : `${body.name} was added.`, successTitle: "Saved" });
    if (ok) { await onSaved(); onClose(); }
  };

  return (
    <Modal open onClose={onClose} title={customer ? `Edit ${customer.name}` : "Add a customer"} size="md" dismissible={!busy} dirty={dirty}
      footer={<><Button variant="secondary" onClick={onClose} disabled={busy}>Cancel</Button><Button onClick={() => void save()} loading={busy}>{customer ? "Save" : "Add customer"}</Button></>}>
      <div className="d-flex flex-column gap-3">
        <FormField label="Name" required error={touched ? nameErr : null}>{(p) => <input className="fv-input" {...p} value={name} maxLength={150} onChange={(e) => setName(e.target.value)} placeholder="Guest name" />}</FormField>
        <div className="row g-3">
          <div className="col-12 col-md-6"><FormField label="Phone" optional>{(p) => <input className="fv-input" {...p} inputMode="tel" value={phone} maxLength={30} onChange={(e) => setPhone(e.target.value)} placeholder="98xxxxxx10" />}</FormField></div>
          <div className="col-12 col-md-6"><FormField label="Email" optional error={touched ? emailErr : null}>{(p) => <input className="fv-input" {...p} type="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="name@example.com" />}</FormField></div>
        </div>
        <FormField label="GST number" optional hint="Only for a business guest who wants a GST invoice.">{(p) => <input className="fv-input" {...p} value={taxNumber} maxLength={50} onChange={(e) => setTaxNumber(e.target.value.toUpperCase())} placeholder="29ABCDE1234F1Z5" />}</FormField>
        <FormField label="Address" optional>{(p) => <textarea className="fv-input" {...p} rows={2} value={address} onChange={(e) => setAddress(e.target.value)} />}</FormField>
        <FormField label="Note" optional hint="For your staff only, for example: likes the corner table.">{(p) => <textarea className="fv-input" {...p} rows={2} value={notes} onChange={(e) => setNotes(e.target.value)} />}</FormField>
      </div>
    </Modal>
  );
}
