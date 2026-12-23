"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { FaKey } from "react-icons/fa";
import { useAuth } from "../../context/AuthContext";
import { usersApi } from "../../lib/api/usersApi";
import { IdentityUser, Outlet } from "../../lib/api/types";
import { ApiError } from "../../lib/apiClient";
import { timeAgo } from "../../lib/format";
import Button from "../ui/Button";
import ConfirmDialog from "../ui/ConfirmDialog";
import SecretDialog from "../ui/SecretDialog";
import Select from "../ui/Select";
import StatusChip from "../ui/StatusChip";
import { EmptyState, ErrorState, LoadingState } from "../ui/StateBoxes";

export default function TillPins({ outlets }: { outlets: Outlet[] }) {
  const { can } = useAuth();
  const usable = useMemo(() => outlets.filter((o) => o.is_active !== false), [outlets]);
  const [picked, setPicked] = useState("");
  const outletId = picked || usable[0]?.id || "";
  const [people, setPeople] = useState<IdentityUser[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [target, setTarget] = useState<IdentityUser | null>(null);
  const [busy, setBusy] = useState(false);
  const [confirmError, setConfirmError] = useState<string | null>(null);
  const [secret, setSecret] = useState<{ name: string; pin: string } | null>(null);
  const canPin = can("user.pin.manage", outletId || undefined);

  const load = useCallback(async () => {
    if (!outletId) { setPeople([]); return; }
    try {
      const res = await usersApi.listUsers({ outlet_id: outletId, limit: 100, status: "active" });
      const rows = Array.isArray(res) ? res : res.data;
      setPeople(rows.filter((u) => u.auth_method === "pin" || u.has_pin !== undefined));
      setError(null);
    } catch (e) {
      setError(e instanceof ApiError ? e.message : "Could not load the people.");
    }
  }, [outletId]);
  useEffect(() => {
    const t = setTimeout(() => { setPeople(null); void load(); }, 0);
    return () => clearTimeout(t);
  }, [load]);

  const issue = async () => {
    if (!target) return;
    setBusy(true);
    setConfirmError(null);
    try {
      const res = await usersApi.resetUserPin(target.id);
      if (!res.pin) throw new ApiError("The server did not return a PIN.", 500);
      setSecret({ name: target.name, pin: res.pin });
      setTarget(null);
      await load();
    } catch (e) {
      setConfirmError(e instanceof ApiError ? e.message : "Could not make a PIN.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="pos-surface p-3 p-md-4 d-flex flex-column gap-3">
      <div>
        <h2 className="h6 fw-bold mb-1 d-flex align-items-center gap-2"><FaKey size={12} /> Counter PINs</h2>
        <div className="small text-secondary">Staff sign in on counters and handhelds with a PIN. Make a one-time PIN for someone; they choose their own at first sign-in. Making a new one also unlocks a locked PIN.</div>
      </div>
      <div style={{ maxWidth: 360 }}>
        <label className="fv-label">Outlet</label>
        <Select value={outletId} onValueChange={setPicked} options={usable.map((o) => ({ value: o.id, label: o.name, description: o.property_name }))} />
      </div>
      {error ? <ErrorState message={error} onRetry={() => void load()} /> : people === null ? <LoadingState label="Loading people..." /> : people.length === 0 ? (
        <EmptyState title="No counter staff here yet" description="Add people with a counter role at this outlet from the Users page. They will show up here." />
      ) : (
        <div className="table-responsive">
          <table className="table fv-table align-middle mb-0">
            <thead><tr><th>Person</th><th>PIN</th><th className="d-none d-md-table-cell">Last sign-in</th><th className="text-end">&nbsp;</th></tr></thead>
            <tbody>
              {people.map((p) => (
                <tr key={p.id}>
                  <td><div className="fw-semibold">{p.name}</div><div className="small text-secondary">{p.role_name ?? p.role}</div></td>
                  <td>{p.locked ? <StatusChip tone="danger">Locked</StatusChip> : p.pin_must_change ? <StatusChip tone="warning">Waiting for them to choose</StatusChip> : p.has_pin ? <StatusChip tone="success">Set</StatusChip> : <StatusChip tone="neutral">No PIN yet</StatusChip>}</td>
                  <td className="d-none d-md-table-cell small text-secondary">{p.last_login_at ? timeAgo(p.last_login_at) : "Never"}</td>
                  <td className="text-end">{canPin && p.can_manage !== false && <Button size="sm" variant="secondary" onClick={() => { setConfirmError(null); setTarget(p); }}>{p.has_pin ? "New PIN" : "Make PIN"}</Button>}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <ConfirmDialog open={Boolean(target)} title={`Make a PIN for ${target?.name ?? ""}?`} description="A one-time PIN is shown once. The person must choose their own PIN the first time they use it. Any old PIN stops working." confirmLabel="Make PIN" submitting={busy} error={confirmError} onCancel={() => setTarget(null)} onConfirm={() => void issue()} />
      <SecretDialog open={Boolean(secret)} title={`PIN for ${secret?.name ?? ""}`} subtitle="Tell it to them in person. Do not write it in a chat." secretLabel="One-time PIN" secretValue={secret?.pin} note="Shown only once. They will choose their own PIN when they sign in." onClose={() => setSecret(null)} />
    </div>
  );
}
