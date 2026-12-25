"use client";

import { useCallback, useEffect, useState } from "react";
import { FaCopy, FaPlus, FaPrint, FaSyncAlt } from "react-icons/fa";
import { useToast } from "../../context/ToastContext";
import type { AttendanceApi, Device, DeviceCreated, Qr, Settings } from "../../lib/api/attendanceApi";
import { CORE_API_BASE_URL } from "../../lib/coreApiClient";
import { dateTimeText, qrLink } from "../../lib/attendanceText";
import { printSheet } from "../../lib/qrPrint";
import { useAction } from "../../lib/useAction";
import Button from "../ui/Button";
import ConfirmDialog from "../ui/ConfirmDialog";
import FormField from "../ui/FormField";
import Modal from "../ui/Modal";
import QrCodeSvg from "../ui/QrCodeSvg";
import SecretDialog from "../ui/SecretDialog";
import { EmptyState, ErrorState, LoadingState } from "../ui/StateBoxes";
import StatusChip from "../ui/StatusChip";
import { errText, Note } from "./shared";

/** The QR code staff scan on the wall. A printed one stays the same; one on a screen changes, so a photo of it is useless later. */
export function QrPanel({ api, settings, outletName }: { api: AttendanceApi; settings: Settings; outletName: string }) {
  const { busy, run } = useAction();
  const toast = useToast();
  const [qr, setQr] = useState<Qr | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [rotate, setRotate] = useState(false);
  const load = useCallback(async () => { try { setQr(await api.qr()); setError(null); } catch (e) { setError(errText(e)); } }, [api]);
  useEffect(() => { const t = setTimeout(() => void load(), 0); return () => clearTimeout(t); }, [load, settings.revision]);
  // A code on a screen changes by itself: fetch the new one before the old one stops working.
  useEffect(() => {
    if (!qr?.rotates_every_seconds) return;
    const t = setInterval(() => void load(), Math.max(15, Math.floor(qr.rotates_every_seconds / 2)) * 1000);
    return () => clearInterval(t);
  }, [qr?.rotates_every_seconds, load]);

  const on = settings.allow_qr || settings.self_needs_qr;
  const link = qr ? qrLink(qr.token, qr.url ? qr.url.slice(0, qr.url.length - qr.token.length - 1) : null, typeof window === "undefined" ? "" : window.location.origin) : "";
  const copy = async () => { try { await navigator.clipboard.writeText(link); toast.success("Link copied"); } catch { toast.error("Could not copy. Select the link and copy it."); } };
  const doRotate = async () => { const r = await run(() => api.rotateQr(), { success: "A new QR code is made. Print it again.", silent: true, onError: setError }); if (r) { setQr(r); setRotate(false); } };

  if (error && !qr) return <ErrorState message={error} onRetry={() => void load()} />;
  if (!qr) return <LoadingState label="Making the QR code..." />;
  return (
    <div className="row g-4 align-items-start">
      <div className="col-md-5 col-lg-4 text-center">
        <div className="pos-surface-muted rounded-4 p-3 d-inline-block" style={{ opacity: on ? 1 : 0.45 }}><QrCodeSvg value={link} size={220} label={`Attendance QR code of ${outletName}`} /></div>
        {!on && <div className="mt-2"><StatusChip tone="warning">Not in use: switch on the QR code or the app punch first</StatusChip></div>}
        {qr.rotates_every_seconds && <div className="text-secondary mt-2" style={{ fontSize: "0.8rem" }}>This code changes every {qr.rotates_every_seconds} seconds. Keep this screen open at the counter.</div>}
      </div>
      <div className="col-md-7 col-lg-8 d-flex flex-column gap-3">
        <div>
          <div className="fw-bold">{qr.rotates_every_seconds ? "Show this on a screen at the entrance" : "Print this and stick it near the entrance"}</div>
          <div className="text-secondary" style={{ fontSize: "0.88rem" }}>Staff scan it with their phone camera. A page opens where they type their code and PIN{settings.selfie_mode !== "off" ? ", and take a photo" : ""}{settings.geo_required ? ". Their location is checked" : ""}.</div>
        </div>
        <div className="d-flex flex-wrap gap-2">
          {!qr.rotates_every_seconds && <Button leftIcon={<FaPrint />} onClick={() => { if (!printSheet([{ title: "Scan to punch in or out", subtitle: outletName, url: link }], outletName)) toast.error("The print window was blocked. Allow pop-ups and try again."); }}>Print the poster</Button>}
          <Button variant="secondary" leftIcon={<FaCopy />} onClick={() => void copy()}>Copy the link</Button>
          <Button variant="danger-soft" leftIcon={<FaSyncAlt />} onClick={() => setRotate(true)}>Make a new code</Button>
        </div>
        <div className="text-secondary text-break" style={{ fontSize: "0.76rem" }}>{link}</div>
        {!qr.url && <Note tone="warning">This link uses the address you opened the console from. If staff cannot open it from their phones, ask the person who looks after the server to set the attendance site address.</Note>}
        <Note>If the printed code is photographed and shared with people who are not at the outlet, make a new code. The old one stops working at once.</Note>
      </div>
      <ConfirmDialog open={rotate} title="Make a new QR code?" description="The old code stops working at once. You will have to print the new one and replace it on the wall." confirmLabel="Make a new code" danger submitting={busy} error={error} onCancel={() => setRotate(false)} onConfirm={() => void doRotate()} />
    </div>
  );
}

/** Fingerprint and face machines. Each machine gets its own key, shown once. A lost or stolen machine is switched off by itself, without touching the others. */
export function DevicesPanel({ api, settings }: { api: AttendanceApi; settings: Settings }) {
  const { busy, run } = useAction();
  const [rows, setRows] = useState<Device[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [adding, setAdding] = useState(false);
  const [created, setCreated] = useState<DeviceCreated | null>(null);
  const [revoke, setRevoke] = useState<Device | null>(null);
  const [rename, setRename] = useState<Device | null>(null);
  const load = useCallback(async () => { try { setRows(await api.devices()); setError(null); } catch (e) { setError(errText(e)); } }, [api]);
  useEffect(() => { const t = setTimeout(() => void load(), 0); return () => clearTimeout(t); }, [load]);
  const doRevoke = async () => { if (!revoke) return; const r = await run(() => api.revokeDevice(revoke.id), { success: "Machine switched off" }); if (r) { setRevoke(null); void load(); } };

  return (
    <div className="d-flex flex-column gap-3">
      <div className="d-flex flex-wrap align-items-center justify-content-between gap-2">
        <p className="text-secondary mb-0" style={{ fontSize: "0.88rem", maxWidth: 600 }}>For a fingerprint or face machine that can send its punches to a web address. Add the machine here, then give the address and key below to the person who installs it.</p>
        <Button leftIcon={<FaPlus />} onClick={() => setAdding(true)}>Add a machine</Button>
      </div>
      {!settings.allow_device && <Note tone="warning">Machines are switched off in the settings above, so punches sent by a machine are refused. Switch on &quot;Fingerprint or face machine&quot;.</Note>}
      {error && !rows ? <ErrorState message={error} onRetry={() => void load()} /> : !rows ? <LoadingState /> : rows.length === 0 ? (
        <EmptyState title="No machine added" description="Add a machine to get its key. You can also bring punches in from a file (Punches tab) if the machine cannot send them." />
      ) : (
        <div className="table-responsive">
          <table className="pos-table w-100">
            <thead><tr><th>Machine</th><th>Key</th><th>Last heard from</th><th>Clock</th><th /></tr></thead>
            <tbody>
              {rows.map((d) => (
                <tr key={d.id} style={{ opacity: d.is_active ? 1 : 0.6 }}>
                  <td><div className="fw-semibold">{d.name}</div><div className="text-secondary" style={{ fontSize: "0.76rem" }}>Added {dateTimeText(d.created_at)}{d.created_by_name ? ` by ${d.created_by_name}` : ""}</div></td>
                  <td><code>…{d.key_prefix}</code></td>
                  <td>{d.is_active ? (d.last_seen_at ? dateTimeText(d.last_seen_at) : <span className="text-secondary">Not yet</span>) : <StatusChip tone="neutral" dot={false}>Switched off</StatusChip>}</td>
                  <td className="text-nowrap">{d.clock_skew_seconds === null ? "-" : Math.abs(d.clock_skew_seconds) < 120 ? <StatusChip tone="success" dot={false}>Right</StatusChip> : <StatusChip tone="warning" dot={false}>{Math.round(Math.abs(d.clock_skew_seconds) / 60)} min {d.clock_skew_seconds < 0 ? "behind" : "ahead"}</StatusChip>}</td>
                  <td className="text-end text-nowrap">{d.is_active && <><Button size="sm" variant="ghost" onClick={() => setRename(d)}>Rename</Button><Button size="sm" variant="danger-soft" onClick={() => setRevoke(d)}>Switch off</Button></>}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <details className="pos-surface-muted rounded-3 p-3">
        <summary className="fw-semibold" style={{ cursor: "pointer" }}>What the person who installs the machine needs</summary>
        <div className="mt-2" style={{ fontSize: "0.88rem" }}>
          <p className="mb-2">The machine (or its software) sends its punches here, with the key of that machine in the header <code>x-device-key</code>:</p>
          <pre className="mb-2 p-2 rounded-2" style={{ background: "var(--bg-app)", overflowX: "auto", fontSize: "0.8rem" }}>POST {CORE_API_BASE_URL}/attendance-device/punches</pre>
          <p className="mb-0 text-secondary">The machine&apos;s user number must match the &quot;machine number&quot; written on each staff member. A clock that is wrong is shown above. The full description is in the API documentation (Swagger) under attendance.</p>
        </div>
      </details>

      {adding && <AddDevice api={api} onClose={() => setAdding(false)} onCreated={(d) => { setAdding(false); setCreated(d); void load(); }} />}
      <SecretDialog open={!!created} title="Key of the machine" subtitle={created?.name} secretLabel="Machine key" secretValue={created?.key} note={created?.note ?? "Copy it now. It is shown only once."} requireAcknowledge onClose={() => setCreated(null)} />
      <ConfirmDialog open={!!revoke} title={`Switch off ${revoke?.name ?? "this machine"}?`} description="Its key stops working at once and punches it sends are refused. Other machines are not affected. This cannot be undone: add the machine again to get a new key." confirmLabel="Switch off" danger submitting={busy} onCancel={() => setRevoke(null)} onConfirm={() => void doRevoke()} />
      {rename && <RenameDevice api={api} device={rename} onClose={() => setRename(null)} onSaved={() => { setRename(null); void load(); }} />}
    </div>
  );
}

function AddDevice({ api, onClose, onCreated }: { api: AttendanceApi; onClose: () => void; onCreated: (d: DeviceCreated) => void }) {
  const { busy, run } = useAction();
  const [name, setName] = useState(""); const [error, setError] = useState<string | null>(null);
  const save = async () => { if (name.trim().length < 2) return setError("Give the machine a name, like Main gate."); const r = await run(() => api.addDevice(name.trim()), { silent: true, onError: setError }); if (r) onCreated(r); };
  return (
    <Modal open onClose={onClose} size="sm" title="Add a machine" dismissible={!busy} dirty={!!name} footer={<><Button variant="secondary" onClick={onClose} disabled={busy}>Cancel</Button><Button onClick={() => void save()} loading={busy}>Add and get the key</Button></>}>
      <FormField label="Name" required error={error} hint="Where it is or what it is: Main gate, Kitchen door.">{(p) => <input className="fv-input w-100" maxLength={60} autoFocus value={name} onChange={(e) => { setName(e.target.value); setError(null); }} {...p} />}</FormField>
    </Modal>
  );
}
function RenameDevice({ api, device, onClose, onSaved }: { api: AttendanceApi; device: Device; onClose: () => void; onSaved: () => void }) {
  const { busy, run } = useAction();
  const [name, setName] = useState(device.name); const [error, setError] = useState<string | null>(null);
  const save = async () => { if (name.trim().length < 2) return setError("Write a name."); const r = await run(() => api.renameDevice(device.id, name.trim()), { success: "Renamed", silent: true, onError: setError }); if (r) onSaved(); };
  return (
    <Modal open onClose={onClose} size="sm" title="Rename the machine" dismissible={!busy} footer={<><Button variant="secondary" onClick={onClose} disabled={busy}>Cancel</Button><Button onClick={() => void save()} loading={busy}>Save</Button></>}>
      <FormField label="Name" required error={error}>{(p) => <input className="fv-input w-100" maxLength={60} autoFocus value={name} onChange={(e) => { setName(e.target.value); setError(null); }} {...p} />}</FormField>
    </Modal>
  );
}
