"use client";

import { useCallback, useEffect, useState } from "react";
import { FaLock, FaUserClock } from "react-icons/fa";
import { useAuth } from "../../context/AuthContext";
import { useToast } from "../../context/ToastContext";
import { orgApi } from "../../lib/api/orgApi";
import { SessionPolicyEntry, SessionPolicyFull } from "../../lib/api/types";
import { ApiError } from "../../lib/apiClient";
import Button from "../ui/Button";
import Modal from "../ui/Modal";
import StatusChip from "../ui/StatusChip";
import { ErrorState, LoadingState } from "../ui/StateBoxes";
import { minutesText } from "./ruleText";

const devicesText = (n: number) => (n === 0 ? "No limit" : `${n} at once`);

export default function SessionRules() {
  const { hasPerm } = useAuth();
  const toast = useToast();
  const [view, setView] = useState<SessionPolicyFull | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [editing, setEditing] = useState<SessionPolicyEntry | null>(null);
  const canEdit = hasPerm("session.policy.manage") && view?.owner_can_edit !== false;

  const load = useCallback(async () => {
    try {
      setView(await orgApi.getSessionPolicy());
      setError(null);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Could not load the sign-in rules.");
    }
  }, []);
  useEffect(() => {
    const t = setTimeout(() => void load(), 0);
    return () => clearTimeout(t);
  }, [load]);

  if (error) return <ErrorState message={error} onRetry={() => void load()} />;
  if (!view) return <LoadingState label="Loading sign-in rules..." />;

  const reset = async (e: SessionPolicyEntry) => {
    try {
      setView(await orgApi.clearSessionRule(e.role_id));
      toast.success(`${e.role_name} follows the default again.`, "Rule removed");
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : "Could not remove the rule.", "Failed");
    }
  };

  return (
    <div className="pos-surface p-3 p-md-4 d-flex flex-column gap-3">
      <div className="d-flex flex-wrap justify-content-between align-items-start gap-2">
        <div>
          <h2 className="h6 fw-bold mb-1 d-flex align-items-center gap-2"><FaUserClock size={13} /> Sign-in rules (website and apps)</h2>
          <div className="small text-secondary">How many devices one person may use, and when an unused or old sign-in ends. A person with several roles gets the most generous of their roles.</div>
        </div>
        {!canEdit && <StatusChip tone="neutral" dot={false}><FaLock size={9} className="me-1" /> {view.owner_can_edit === false ? "Set by Funova" : "View only"}</StatusChip>}
      </div>
      <div className="table-responsive">
        <table className="table fv-table align-middle mb-0">
          <thead><tr><th>Who</th><th>Devices</th><th className="d-none d-md-table-cell">Signs out when unused</th><th className="d-none d-lg-table-cell">Longest sign-in</th><th className="text-end">&nbsp;</th></tr></thead>
          <tbody>
            {view.rules.map((r) => (
              <tr key={r.role_id ?? "all"}>
                <td><div className="fw-semibold">{r.role_id ? r.role_name : "Everyone"}</div><div className="small text-secondary">{r.chosen ? "Own rule" : r.role_id ? "Follows the default" : "Default for all roles"}</div></td>
                <td>{devicesText(r.effective.max_devices)}<div className="small text-secondary">{r.effective.max_devices > 0 ? (r.effective.on_limit === "block" ? "Extra device is refused" : "Oldest is signed out") : ""}</div></td>
                <td className="d-none d-md-table-cell">{minutesText(r.effective.idle_timeout_minutes)}</td>
                <td className="d-none d-lg-table-cell">{minutesText(r.effective.absolute_timeout_days * 1440)}</td>
                <td className="text-end" style={{ whiteSpace: "nowrap" }}>
                  {canEdit && <Button size="sm" variant="ghost" onClick={() => setEditing(r)}>Change</Button>}
                  {canEdit && r.chosen && <Button size="sm" variant="ghost" onClick={() => void reset(r)}>Reset</Button>}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {editing && <EditRule entry={editing} onClose={() => setEditing(null)} onSaved={(v) => { setView(v); setEditing(null); toast.success("The new rule applies from the next sign-in.", "Rule saved"); }} />}
    </div>
  );
}

function EditRule({ entry, onClose, onSaved }: { entry: SessionPolicyEntry; onClose: () => void; onSaved: (v: SessionPolicyFull) => void }) {
  const e = entry.effective;
  const [maxDevices, setMaxDevices] = useState(String(e.max_devices));
  const [onLimit, setOnLimit] = useState(e.on_limit);
  const [idle, setIdle] = useState(String(e.idle_timeout_minutes));
  const [days, setDays] = useState(String(e.absolute_timeout_days));
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  const md = Number(maxDevices), id = Number(idle), ad = Number(days);
  const bad = !Number.isInteger(md) || md < 0 || md > 1000 || !Number.isInteger(id) || (id !== 0 && (id < 5 || id > 525600)) || !Number.isInteger(ad) || ad < 1 || ad > 365;

  const submit = async () => {
    setBusy(true);
    setErr(null);
    try {
      onSaved(await orgApi.saveSessionRule(entry.role_id, { max_devices: md, on_limit: onLimit, idle_timeout_minutes: id, absolute_timeout_days: ad }));
    } catch (x) {
      setErr(x instanceof ApiError ? x.message : "Could not save.");
      setBusy(false);
    }
  };

  return (
    <Modal open onClose={onClose} title={`Sign-in rule: ${entry.role_id ? entry.role_name : "everyone"}`} description="Platform limits are kept: if a number goes beyond what Funova allows it is trimmed." size="md" dirty
      footer={<><Button variant="ghost" onClick={onClose}>Cancel</Button><Button onClick={() => void submit()} loading={busy} disabled={bad}>Save rule</Button></>}>
      <div className="d-flex flex-column gap-3">
        <div>
          <label className="fv-label" htmlFor="sr-max">Devices one person may be signed in on</label>
          <input id="sr-max" className="fv-input" inputMode="numeric" value={maxDevices} onChange={(x) => setMaxDevices(x.target.value.replace(/\D/g, ""))} />
          <div className="fv-hint">0 = no limit. Most platform allows: {devicesText(entry.ceiling.max_devices)}.</div>
        </div>
        <div>
          <div className="fv-label mb-1">When one more device signs in</div>
          <div className="row g-2" role="radiogroup">
            {([["block", "Refuse it", "The person must sign out another device first."], ["kick_oldest", "Sign out the oldest", "The device used least recently is signed out."]] as const).map(([v, t, d]) => (
              <div className="col-12 col-sm-6" key={v}>
                <button type="button" role="radio" aria-checked={onLimit === v} className="fv-choice h-100" onClick={() => setOnLimit(v)}>
                  <span className="fv-choice-text"><span className="fv-choice-title">{t}</span><span className="small text-secondary">{d}</span></span>
                </button>
              </div>
            ))}
          </div>
        </div>
        <div>
          <label className="fv-label" htmlFor="sr-idle">Sign out a device that is not used for (minutes)</label>
          <input id="sr-idle" className="fv-input" inputMode="numeric" value={idle} onChange={(x) => setIdle(x.target.value.replace(/\D/g, ""))} />
          <div className="fv-hint">0 = never, otherwise 5 or more. Now: {minutesText(id || 0)}.</div>
        </div>
        <div>
          <label className="fv-label" htmlFor="sr-days">Longest a sign-in may last (days)</label>
          <input id="sr-days" className="fv-input" inputMode="numeric" value={days} onChange={(x) => setDays(x.target.value.replace(/\D/g, ""))} />
          <div className="fv-hint">1 to 365. After this the person signs in again, however active the device is.</div>
        </div>
        {err && <div className="fv-error" role="alert">{err}</div>}
      </div>
    </Modal>
  );
}
