"use client";

import { useCallback, useEffect, useState } from "react";
import type { AttendanceApi } from "../../lib/api/attendanceApi";
import { getUserRoleLabel, type IdentityUser } from "../../lib/api/types";
import { loginReport, type LoginUser } from "../../lib/attendanceText";
import { listAllUsers } from "../../lib/attendanceUsers";
import { useToast } from "../../context/ToastContext";
import { useAction } from "../../lib/useAction";
import Button from "../ui/Button";
import Modal from "../ui/Modal";
import { LoadingState } from "../ui/StateBoxes";
import { errText, Note, PersonCell } from "./shared";

const asLogin = (u: IdentityUser): LoginUser => ({ id: u.id, name: u.name, phone: u.phone, status: u.status, realm: u.realm, is_platform_admin: u.is_platform_admin, can_manage: u.can_manage, role: u.role, role_name: u.role_name, assignments: u.assignments, roles: u.roles as LoginUser["roles"] });

/** Add a person with a login who is not added by itself: the owner, a general manager, or someone at your own level. Only when you choose. */
export default function LoginPicker({ api, outletId, onClose, onChanged }: { api: AttendanceApi; outletId: string; onClose: () => void; onChanged: () => void }) {
  const toast = useToast();
  const { busy, run } = useAction();
  const [list, setList] = useState<LoginUser[] | null>(null);
  const [picked, setPicked] = useState<Set<string>>(new Set());
  const [error, setError] = useState<string | null>(null);
  const load = useCallback(async () => {
    try {
      const [users, linked] = await Promise.all([listAllUsers({ status: "active", outlet_id: outletId }), api.loginsLinked()]);
      setList(loginReport(users.map(asLogin), linked.linked.map((l) => l.user_id), linked.left_logins).filter((r) => r.why === "wide" || r.why === "peer").map((r) => r.user));
    } catch (e) { setError(errText(e)); setList([]); }
  }, [api, outletId]);
  useEffect(() => { const t = setTimeout(() => void load(), 0); return () => clearTimeout(t); }, [load]);
  const toggle = (id: string) => setPicked((s) => { const n = new Set(s); if (n.has(id)) n.delete(id); else n.add(id); return n; });
  const add = async () => {
    setError(null);
    const people = (list ?? []).filter((u) => picked.has(u.id));
    const r = await run(() => api.fromLogins(people.map((u) => ({ user_id: u.id, name: u.name, phone: u.phone ?? null, designation: u.assignments?.[0]?.role_name ?? u.role_name ?? null }))), { silent: true, onError: setError });
    if (r) { toast.success(`${r.created} added.`); onChanged(); onClose(); }
  };
  return (
    <Modal open onClose={onClose} size="md" title="Add from people with a login" description="The owner and managers are not added by themselves. Tick the ones who punch in." dismissible={!busy}
      footer={<><Button variant="secondary" onClick={onClose} disabled={busy}>Close</Button><Button onClick={() => void add()} loading={busy} disabled={picked.size === 0}>Add {picked.size || ""}</Button></>}>
      {!list ? <LoadingState label="Looking..." /> : (
        <div className="d-flex flex-column gap-2">
          {list.length === 0 && <div className="text-secondary">Everyone who punches in is already added.</div>}
          {list.map((u) => (
            <label key={u.id} className="d-flex align-items-center gap-3 pos-surface-muted rounded-3 px-3 py-2">
              <input type="checkbox" className="form-check-input mt-0" checked={picked.has(u.id)} onChange={() => toggle(u.id)} />
              <PersonCell name={u.name} line={getUserRoleLabel(u as unknown as IdentityUser) || u.role_name} />
            </label>
          ))}
          <Note>To keep a person out of attendance, switch their staff record off in the Staff tab. Do not delete it.</Note>
          {error && <div className="alert alert-danger py-2 px-3 mb-0" role="alert" style={{ fontSize: "0.88rem" }}>{error}</div>}
        </div>
      )}
    </Modal>
  );
}
