"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { FaUserPlus } from "react-icons/fa";
import type { AttendanceApi } from "../../lib/api/attendanceApi";
import { usersApi } from "../../lib/api/usersApi";
import { getUserRoleLabel, type IdentityUser } from "../../lib/api/types";
import { loginsToAdd, type LoginUser } from "../../lib/attendanceText";
import { useToast } from "../../context/ToastContext";
import { useAction } from "../../lib/useAction";
import Button from "../ui/Button";
import Modal from "../ui/Modal";
import { errText, Note, PersonCell } from "./shared";

const asLogin = (u: IdentityUser): LoginUser => ({ id: u.id, name: u.name, phone: u.phone, status: u.status, realm: u.realm, is_platform_admin: u.is_platform_admin, can_manage: u.can_manage, role: u.role, role_name: u.role_name, assignments: u.assignments, roles: u.roles as LoginUser["roles"] });

/**
 * People who already have a login at this outlet should be in attendance without being typed in twice.
 * A manager who opens this page adds them quietly, each time he opens the page (it is safe to repeat, nobody is added twice): the people below him are added;
 * the owner and general managers are listed to choose from, because they usually do not punch.
 */
export default function LoginSync({ api, outletId, onChanged }: { api: AttendanceApi; outletId: string; onChanged: () => void }) {
  const toast = useToast();
  const { busy, run } = useAction();
  const [manual, setManual] = useState<LoginUser[]>([]);
  const [open, setOpen] = useState(false);
  const [picked, setPicked] = useState<Set<string>>(new Set());
  const [error, setError] = useState<string | null>(null);
  const [syncError, setSyncError] = useState<string | null>(null);
  const ran = useRef<string | null>(null);

  const send = useCallback(async (people: LoginUser[]) => {
    return api.fromLogins(people.map((u) => ({ user_id: u.id, name: u.name, phone: u.phone ?? null, designation: u.assignments?.[0]?.role_name ?? u.role_name ?? null })));
  }, [api]);

  const check = useCallback(async () => {
    const [users, linked] = await Promise.all([usersApi.listUsers({ status: "active", outlet_id: outletId, limit: 200 }), api.loginsLinked()]);
    const list = (Array.isArray(users) ? users : users.data ?? users.items ?? []).map(asLogin);
    const { auto, manual: rest } = loginsToAdd(list, linked.linked.map((l) => l.user_id), linked.left_logins);
    if (auto.length) {
      const r = await send(auto);
      if (r.created > 0) { toast.success(`${r.created} ${r.created === 1 ? "person" : "people"} with a login ${r.created === 1 ? "was" : "were"} added to attendance.`); onChanged(); }
    }
    setManual(rest);
  }, [api, outletId, onChanged, send, toast]);

  useEffect(() => {
    if (ran.current === outletId) return;
    ran.current = outletId;
    const t = setTimeout(() => { void check().then(() => setSyncError(null)).catch((e) => setSyncError(`People with a login could not be added: ${errText(e)}`)); }, 0);
    return () => clearTimeout(t);
  }, [outletId, check]);

  if (syncError) return <div className="alert alert-warning py-2 px-3" role="alert" style={{ fontSize: "0.85rem" }}>{syncError}</div>;
  if (manual.length === 0) return null;
  const toggle = (id: string) => setPicked((s) => { const n = new Set(s); if (n.has(id)) n.delete(id); else n.add(id); return n; });
  const add = async () => {
    setError(null);
    const r = await run(() => send(manual.filter((u) => picked.has(u.id))), { silent: true, onError: setError });
    if (r) { toast.success(`${r.created} added.`); setOpen(false); setPicked(new Set()); onChanged(); void check().catch(() => undefined); }
  };

  return (
    <>
      <div className="alert alert-info py-2 px-3 d-flex flex-wrap align-items-center justify-content-between gap-2" role="status" style={{ fontSize: "0.85rem" }}>
        <span>{manual.length} {manual.length === 1 ? "person" : "people"} with a login {manual.length === 1 ? "is" : "are"} not in attendance: {manual.slice(0, 3).map((u) => u.name).join(", ")}{manual.length > 3 ? " and more" : ""}.</span>
        <Button size="sm" variant="secondary" leftIcon={<FaUserPlus />} onClick={() => { setError(null); setOpen(true); }}>Choose who to add</Button>
      </div>
      {open && (
        <Modal open onClose={() => setOpen(false)} size="md" title="People with a login" description="They are not in attendance yet. Tick the ones who punch in." dismissible={!busy}
          footer={<><Button variant="secondary" onClick={() => setOpen(false)} disabled={busy}>Close</Button><Button onClick={() => void add()} loading={busy} disabled={picked.size === 0}>Add {picked.size || ""}</Button></>}>
          <div className="d-flex flex-column gap-2">
            {manual.map((u) => (
              <label key={u.id} className="d-flex align-items-center gap-3 pos-surface-muted rounded-3 px-3 py-2">
                <input type="checkbox" className="form-check-input mt-0" checked={picked.has(u.id)} onChange={() => toggle(u.id)} />
                <PersonCell name={u.name} line={getUserRoleLabel(u as unknown as IdentityUser) || u.role_name} />
              </label>
            ))}
            <Note>To keep a person out of attendance, switch their staff record off in the Staff tab. Do not delete it, or they will be offered again.</Note>
            {error && <div className="alert alert-danger py-2 px-3 mb-0" role="alert" style={{ fontSize: "0.88rem" }}>{error}</div>}
          </div>
        </Modal>
      )}
    </>
  );
}
