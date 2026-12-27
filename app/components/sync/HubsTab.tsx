"use client";

import { useCallback, useState } from "react";
import { FaBan, FaCheckCircle, FaKey, FaPen, FaPlus, FaTrash } from "react-icons/fa";
import { type Hub, type HubWithCode, type SyncApi } from "../../lib/api/syncApi";
import { ApiError } from "../../lib/apiClient";
import { useToast } from "../../context/ToastContext";
import { formatDateTime, timeAgo } from "../../lib/format";
import { durationText, hubAddress, hubState } from "../../lib/syncText";
import Button from "../ui/Button";
import FormField from "../ui/FormField";
import Modal from "../ui/Modal";
import SecretDialog from "../ui/SecretDialog";
import StatusChip from "../ui/StatusChip";
import { EmptyState, ErrorState, LoadingState } from "../ui/StateBoxes";
import { AskModal, usePolling } from "../qr/shared";
import { useNow } from "../kitchen/shared";

const errText = (e: unknown) => {
  if (!(e instanceof ApiError)) return "Could not do that. Check the internet and try again.";
  if (e.code === "HUB_NAME_TAKEN") return "Another hub here already has this name.";
  if (e.code === "HUB_VERSION_CONFLICT") return "Someone else changed this hub a moment ago. The latest is loaded, please try again.";
  if (e.code === "HUB_RETIRED") return "A retired hub cannot be changed.";
  if (e.code === "HUB_WRONG_STATE") return "A hub that is not set up yet cannot be stopped. Retire it instead.";
  return e.message;
};

/** The LAN hubs of this outlet: small programs on a shop PC that keep the terminals working together when the internet is down. */
export default function HubsTab({ api, canManage, planOn }: { api: SyncApi; canManage: boolean; planOn: boolean }) {
  const [hubs, setHubs] = useState<Hub[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [adding, setAdding] = useState(false);
  const [edit, setEdit] = useState<Hub | null>(null);
  const [block, setBlock] = useState<Hub | null>(null);
  const [retire, setRetire] = useState<Hub | null>(null);
  const [code, setCode] = useState<{ hub: Hub; code: string; expires: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const [askError, setAskError] = useState<string | null>(null);
  const toast = useToast();
  const now = useNow();
  const load = useCallback(async () => {
    try { setHubs((await api.hubs()).data); setError(null); } catch (e) { setError(errText(e)); }
  }, [api]);
  usePolling(load, 15000);

  const doIt = async (fn: () => Promise<unknown>, done: string, close: () => void) => {
    setBusy(true); setAskError(null);
    try { await fn(); toast.success(done, "Done"); close(); await load(); }
    catch (e) { const m = errText(e); setAskError(m); toast.error(m, "Not done"); if (e instanceof ApiError && e.status === 409) void load(); }
    finally { setBusy(false); }
  };
  const showCode = (r: HubWithCode) => setCode({ hub: r.hub, code: r.enrollment_code, expires: r.enrollment_expires_at });

  if (error && !hubs) return <ErrorState message={error} onRetry={() => void load()} />;
  if (!hubs) return <LoadingState label="Loading the hubs..." />;
  const live = hubs.filter((h) => h.status !== "retired");
  const retired = hubs.filter((h) => h.status === "retired");
  return (
    <div>
      {!planOn && <div className="alert alert-warning py-2" role="status" style={{ fontSize: "0.88rem" }}>The LAN hub is not part of the plan for this outlet, so new hubs cannot be added. Ask Funova to switch it on.</div>}
      <div className="d-flex flex-wrap justify-content-between align-items-start gap-2 mb-3">
        <p className="text-secondary mb-0" style={{ maxWidth: 640, fontSize: "0.86rem" }}>A hub is a small program on one PC in the shop. When the internet goes down, all terminals send their work to the hub over the shop Wi-Fi and keep seeing each other. When the internet is back, the hub sends everything to the cloud.</p>
        {canManage && planOn && <Button leftIcon={<FaPlus />} onClick={() => { setAskError(null); setAdding(true); }}>Add a hub</Button>}
      </div>
      {live.length === 0 ? <EmptyState title="No hub yet" description={planOn ? "Without a hub, terminals work alone when the internet is down. Add a hub to let them work together." : "Terminals work alone when the internet is down."} /> : (
        <div className="row g-3">
          {live.map((h) => {
            const st = hubState(h);
            return (
              <div className="col-12 col-xl-6" key={h.id}>
                <article className="pos-surface p-3 h-100">
                  <div className="d-flex justify-content-between align-items-start gap-2">
                    <div><div className="fw-bold">{h.name}</div><div className="text-secondary" style={{ fontSize: "0.78rem" }}>Priority {h.priority}{h.platform ? ` · ${h.platform}` : ""}{h.app_version ? ` · v${h.app_version}` : ""}</div></div>
                    <StatusChip tone={st.tone}>{st.label}</StatusChip>
                  </div>
                  <dl className="row mt-3 mb-2" style={{ fontSize: "0.85rem" }}>
                    <dt className="col-5 text-secondary fw-normal">Address on the shop network</dt><dd className="col-7">{hubAddress(h)}</dd>
                    <dt className="col-5 text-secondary fw-normal">Last seen</dt><dd className="col-7" title={formatDateTime(h.last_seen_at)}>{h.last_seen_at ? timeAgo(h.last_seen_at) : "Never"}</dd>
                    <dt className="col-5 text-secondary fw-normal">Terminals using it</dt><dd className="col-7">{h.devices_seen.length}</dd>
                    <dt className="col-5 text-secondary fw-normal">Work not yet in the cloud</dt><dd className="col-7">{h.pending_count > 0 ? <b>{h.pending_count}{h.oldest_pending_at ? `, oldest ${timeAgo(h.oldest_pending_at)}` : ""}</b> : "None"}</dd>
                    {h.cloud_offline_since && <><dt className="col-5 text-secondary fw-normal">Cut off from the cloud for</dt><dd className="col-7">{durationText((now - new Date(h.cloud_offline_since).getTime()) / 1000)}</dd></>}
                    {h.storage_free_mb !== null && <><dt className="col-5 text-secondary fw-normal">Free space on its PC</dt><dd className="col-7" style={{ color: h.storage_free_mb < 500 ? "var(--bs-danger, #b42318)" : undefined }}>{h.storage_free_mb >= 1024 ? `${(h.storage_free_mb / 1024).toFixed(1)} GB` : `${h.storage_free_mb} MB`}</dd></>}
                    {h.status === "pending" && h.enrollment_expires_at && <><dt className="col-5 text-secondary fw-normal">Setup code</dt><dd className="col-7">{h.enrollment_pending ? `valid until ${formatDateTime(h.enrollment_expires_at)}` : "expired"}</dd></>}
                    {h.status === "blocked" && <><dt className="col-5 text-secondary fw-normal">Stopped because</dt><dd className="col-7">{h.block_reason ?? "-"}</dd></>}
                  </dl>
                  {canManage && (
                    <div className="d-flex flex-wrap gap-2">
                      <Button size="sm" variant="secondary" leftIcon={<FaPen />} onClick={() => { setAskError(null); setEdit(h); }}>Rename</Button>
                      {h.status === "pending" && <Button size="sm" variant="soft" leftIcon={<FaKey />} loading={busy} onClick={() => void doIt(async () => showCode(await api.newCode(h.id)), "A new setup code is ready.", () => undefined)}>New setup code</Button>}
                      {h.status === "active" && <Button size="sm" variant="danger-soft" leftIcon={<FaBan />} onClick={() => { setAskError(null); setBlock(h); }}>Stop</Button>}
                      {h.status === "blocked" && <Button size="sm" variant="success-soft" leftIcon={<FaCheckCircle />} loading={busy} onClick={() => void doIt(() => api.unblockHub(h.id), `${h.name} works again.`, () => undefined)}>Allow again</Button>}
                      <Button size="sm" variant="ghost" leftIcon={<FaTrash />} onClick={() => { setAskError(null); setRetire(h); }}>Retire</Button>
                    </div>
                  )}
                </article>
              </div>
            );
          })}
        </div>
      )}
      {retired.length > 0 && <p className="text-secondary mt-3 mb-0" style={{ fontSize: "0.8rem" }}>{retired.length} retired hub{retired.length === 1 ? "" : "s"} not shown.</p>}

      {adding && <HubForm title="Add a hub" confirm="Add and get the code" busy={busy} error={askError} onCancel={() => setAdding(false)}
        onSubmit={(name, priority) => void doIt(async () => { const r = await api.addHub(name, priority); showCode(r); }, "The hub is added.", () => setAdding(false))} />}
      {edit && <HubForm title="Rename the hub" confirm="Save" initial={edit} busy={busy} error={askError} onCancel={() => setEdit(null)}
        onSubmit={(name, priority) => void doIt(() => api.editHub(edit.id, { name, priority }, edit.version), "Saved.", () => setEdit(null))} />}
      <AskModal open={!!block} title={`Stop ${block?.name ?? "this hub"}?`} description="Terminals stop using it and go back to working alone when the internet is down. Work it already holds stays safe on its PC." label="Why?" required suggestions={["PC is being repaired", "Moved to another PC"]} confirmLabel="Stop the hub" danger busy={busy} error={askError}
        onCancel={() => { setBlock(null); setAskError(null); }} onConfirm={(t) => block && void doIt(() => api.blockHub(block.id, t.trim()), `${block.name} is stopped.`, () => setBlock(null))} />
      <AskModal open={!!retire} title={`Retire ${retire?.name ?? "this hub"} for good?`} description="This cannot be undone. A retired hub can never work again. To use a new PC, add a new hub. Make sure its work has reached the cloud first." label="Why?" required suggestions={["PC was replaced", "Not needed any more"]} confirmLabel="Retire for good" danger busy={busy} error={askError}
        onCancel={() => { setRetire(null); setAskError(null); }} onConfirm={(t) => retire && void doIt(() => api.retireHub(retire.id, t.trim()), `${retire.name} is retired.`, () => setRetire(null))} />
      <SecretDialog open={!!code} title="Setup code for the hub" subtitle={code ? `Type this code into the hub program on the shop PC for ${code.hub.name}.` : undefined} secretLabel="One-time setup code" secretValue={code?.code} expiresAt={code?.expires}
        note="It works once and only for a short time. If it expires, ask for a new setup code." onClose={() => { setCode(null); void load(); }} />
    </div>
  );
}

function HubForm({ title, confirm, initial, busy, error, onCancel, onSubmit }: { title: string; confirm: string; initial?: Hub; busy: boolean; error: string | null; onCancel: () => void; onSubmit: (name: string, priority: number) => void }) {
  const [name, setName] = useState(initial?.name ?? "");
  const [priority, setPriority] = useState(String(initial?.priority ?? 100));
  const [touched, setTouched] = useState(false);
  const n = name.trim(); const p = Number(priority);
  const nameBad = n.length < 2 || n.length > 80;
  const priBad = !Number.isInteger(p) || p < 1 || p > 1000;
  return (
    <Modal open onClose={onCancel} title={title} size="sm" dismissible={!busy} dirty={n !== (initial?.name ?? "")}
      footer={<><Button variant="secondary" onClick={onCancel} disabled={busy}>Cancel</Button><Button loading={busy} onClick={() => { setTouched(true); if (!nameBad && !priBad) onSubmit(n, p); }}>{confirm}</Button></>}>
      <FormField label="Name" required hint="For example: Counter PC" error={touched && nameBad ? "Use 2 to 80 letters." : error}>
        {(f) => <input className="fv-input" {...f} value={name} maxLength={80} onChange={(e) => setName(e.target.value)} autoFocus />}
      </FormField>
      <FormField label="Priority" hint="If two hubs are on, terminals use the one with the lowest number." error={touched && priBad ? "Use a whole number from 1 to 1000." : null}>
        {(f) => <input className="fv-input" {...f} type="number" min={1} max={1000} value={priority} onChange={(e) => setPriority(e.target.value)} />}
      </FormField>
    </Modal>
  );
}
