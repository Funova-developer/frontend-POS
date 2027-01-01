"use client";

import { useCallback, useEffect, useState } from "react";
import { FaBuilding, FaClock, FaDownload, FaExchangeAlt, FaHotel, FaMapMarkerAlt, FaPlus, FaStore, FaTrash, FaUserShield } from "react-icons/fa";
import { Outlet, RoleAssignment, ScopeType } from "../../lib/api/types";
import { usersApi } from "../../lib/api/usersApi";
import { ApiError } from "../../lib/apiClient";
import { rolesYouCanGive, scopeChoices } from "../../lib/assignable";
import { roleDescription } from "../../lib/roleText";
import { SCOPE_LABEL } from "../../lib/scopeText";
import { useAction } from "../../lib/useAction";
import Button from "../ui/Button";
import ConfirmDialog from "../ui/ConfirmDialog";
import FormField from "../ui/FormField";
import Select from "../ui/Select";
import StatusChip from "../ui/StatusChip";
import ScopePicker from "../ScopePicker";
import { fullDate } from "../profile/shared";
import { SpCard, SpEmpty, SpLoading, SpStat } from "./parts";
import type { StaffCtx } from "./shared";

const where = (a: RoleAssignment) => (a.scope_type === "tenant" ? "Whole business" : `${SCOPE_LABEL[a.scope_type] ?? a.scope_type}${a.scope_name ? `: ${a.scope_name}` : ""}`);

export default function AccessTab({ ctx, version }: { ctx: StaffCtx; version: number }) {
  const { user, canEdit, roles, outlets, properties, reload } = ctx;
  const { run } = useAction();
  const [items, setItems] = useState<RoleAssignment[]>([]);
  const [loaded, setLoaded] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [roleId, setRoleId] = useState("");
  const [scopeType, setScopeType] = useState<ScopeType>("tenant");
  const [scopeId, setScopeId] = useState("");
  const [removing, setRemoving] = useState<RoleAssignment | null>(null);
  const [removeError, setRemoveError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [movingAsk, setMovingAsk] = useState(false);

  const load = useCallback(async () => {
    try {
      const res = await usersApi.getUserAssignments(user.id);
      setItems(Array.isArray(res) ? res : res.data || res.items || []);
      setError(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not load the roles.");
    } finally {
      setLoaded(true);
    }
  }, [user.id]);

  useEffect(() => {
    const t = setTimeout(() => void load(), 0);
    return () => clearTimeout(t);
  }, [load, version]);

  const live = items.filter((a) => a.status !== "ended");
  const wholeBusiness = live.some((a) => a.scope_type === "tenant");
  const places = new Set(live.filter((a) => a.scope_type !== "tenant").map((a) => `${a.scope_type}:${a.scope_id}`));
  const ending = live.filter((a) => a.ends_at).length;
  const giveable = rolesYouCanGive(roles);
  const role = roles.find((r) => r.id === roleId);
  const choices = scopeChoices(role, properties, outlets);
  const movable: Outlet[] = Array.from(new Map(live.filter((a) => a.scope_type === "outlet" && a.scope_id).map((a) => [a.scope_id as string, { id: a.scope_id as string, name: a.scope_name || outlets.find((o) => o.id === a.scope_id)?.name || "Outlet" } as Outlet])).values());
  const targets = outlets.filter((o) => o.id !== from && o.is_active !== false);
  const outletName = (id: string) => outlets.find((o) => o.id === id)?.name || movable.find((o) => o.id === id)?.name || "that outlet";

  return (
    <div className="sp-stack">
      {removing && (
        <ConfirmDialog
          open
          title="Remove this role?"
          description={`${user.name} loses everything ${removing.role_name || removing.role_key || "this role"} allows${removing.scope_type === "tenant" ? "" : ` at ${removing.scope_name || "that place"}`}, immediately.`}
          confirmLabel="Remove role"
          danger
          error={removeError}
          submitting={busy}
          onCancel={() => { setRemoving(null); setRemoveError(null); }}
          onConfirm={async () => {
            setBusy(true);
            setRemoveError(null);
            try {
              await usersApi.deleteAssignment(user.id, removing.id);
              setRemoving(null);
              await load();
              await reload();
            } catch (err) {
              setRemoveError(err instanceof ApiError ? err.message : "Could not remove the role.");
            } finally {
              setBusy(false);
            }
          }}
        />
      )}
      {movingAsk && (
        <ConfirmDialog
          open
          title="Move to another outlet?"
          description={`Move ${user.name} from ${outletName(from)} to ${outletName(to)}? Every role they hold at ${outletName(from)} ends and the same roles start at ${outletName(to)}.`}
          confirmLabel="Move"
          hint="You can move them back later."
          error={removeError}
          submitting={busy}
          onCancel={() => { setMovingAsk(false); setRemoveError(null); }}
          onConfirm={async () => {
            setBusy(true);
            setRemoveError(null);
            try {
              await usersApi.transferUser(user.id, { from_outlet_id: from, to_outlet_id: to });
              setMovingAsk(false);
              setFrom("");
              setTo("");
              await load();
              await reload();
            } catch (err) {
              setRemoveError(err instanceof ApiError ? err.message : "Could not move them.");
            } finally {
              setBusy(false);
            }
          }}
        />
      )}

      <div className="sp-stats">
        <SpStat icon={<FaUserShield size={15} />} label="Roles now" value={live.length} sub={live.length === 0 ? "Cannot do anything yet" : undefined} color="#16795A" />
        <SpStat icon={<FaMapMarkerAlt size={15} />} label="Places covered" value={wholeBusiness ? "All" : places.size} sub={wholeBusiness ? "Whole business" : places.size === 1 ? "One place" : undefined} color="#2563eb" />
        <SpStat icon={<FaClock size={15} />} label="Ending soon" value={ending} sub={ending ? "Has an end date" : "No end dates"} color="#d97706" />
      </div>

      <div className="sp-two">
        <SpCard
          icon={<FaUserShield size={15} />}
          title="Roles and where they apply"
          description="What this person can do, and at which outlet, property or the whole business."
          action={<Button variant="secondary" size="sm" leftIcon={<FaDownload size={11} />} onClick={() => void run(() => usersApi.exportUserAssignments(user.id, { format: "csv" }), {})}>Export CSV</Button>}
        >
          {error && <div className="alert alert-danger py-2" role="alert" style={{ fontSize: "0.84rem" }}>{error}</div>}
          {!loaded && <SpLoading />}
          {loaded && !error && items.length === 0 && <SpEmpty icon={<FaUserShield size={18} />} title="No role yet" text="This person cannot do anything until you give one." />}
          <div className="sp-assign-list">
            {items.map((a) => {
              const kind = a.scope_type === "tenant" ? "business" : a.scope_type === "property" ? "property" : "outlet";
              return (
                <div key={a.id} className={`sp-assign is-${kind} ${a.status === "ended" ? "is-ended" : ""}`}>
                  <span className="sp-assign-ico" aria-hidden="true">{kind === "business" ? <FaBuilding size={16} /> : kind === "property" ? <FaHotel size={16} /> : <FaStore size={16} />}</span>
                  <div className="sp-assign-text">
                    <div className="sp-assign-name">
                      {a.role_name || a.role_key}
                      {a.status === "upcoming" && <StatusChip tone="info" dot={false}>Starts later</StatusChip>}
                      {a.status === "ended" && <StatusChip tone="neutral" dot={false}>Ended</StatusChip>}
                    </div>
                    <div className="sp-assign-where">
                      <span className="sp-pill">{where(a)}</span>
                      {a.ends_at && <span className="sp-pill is-warn"><FaClock size={9} aria-hidden="true" /> until {fullDate(a.ends_at)}</span>}
                    </div>
                  </div>
                  {canEdit && a.status !== "ended" && (
                    <Button variant="danger-soft" size="sm" leftIcon={<FaTrash size={11} />} onClick={() => setRemoving(a)} aria-label={`Remove ${a.role_name || a.role_key || "role"}`}>
                      Remove
                    </Button>
                  )}
                </div>
              );
            })}
          </div>
        </SpCard>

        {canEdit && (
          <div className="sp-side">
            <SpCard icon={<FaPlus size={14} />} title="Give another role" description="Only a role you hold yourself, at places where you hold it.">
              {giveable.length === 0 ? (
                <div className="sp-muted">There is no role you are allowed to give.</div>
              ) : (
                <div className="d-flex flex-column gap-3">
                  <FormField label="Role">
                    {(p) => (
                      <Select
                        {...p}
                        value={roleId}
                        onValueChange={(v) => { setRoleId(v); setScopeId(""); }}
                        placeholder="Choose a role"
                        options={giveable.map((r) => ({ value: r.id, label: r.name, description: roleDescription(r) }))}
                      />
                    )}
                  </FormField>
                  {roleId && (
                    <ScopePicker
                      label="Where does it apply?"
                      scopeType={scopeType}
                      scopeId={scopeId}
                      onChange={(t, id) => { setScopeType(t); setScopeId(id); }}
                      properties={choices.properties}
                      outlets={choices.outlets}
                      allowedTypes={choices.types}
                    />
                  )}
                  <Button
                    className="w-100"
                    disabled={!roleId || choices.types.length === 0 || (scopeType !== "tenant" && !scopeId)}
                    onClick={() =>
                      void run(async () => {
                        await usersApi.assignRole(user.id, { role_id: roleId, scope_type: scopeType, scope_id: scopeType === "tenant" ? null : scopeId });
                        setRoleId("");
                        setScopeId("");
                        await load();
                        await reload();
                      }, { success: "Role added." })
                    }
                  >
                    Add role
                  </Button>
                </div>
              )}
            </SpCard>

            <SpCard icon={<FaExchangeAlt size={14} />} title="Move to another outlet" description="Roles at the old outlet move to the new one. Business-wide and property roles stay.">
              {movable.length === 0 ? (
                <div className="sp-muted">
                  {user.status === "archived" ? "Archived people cannot be moved." : "No role is tied to a single outlet, so there is nothing to move."}
                </div>
              ) : (
                <div className="d-flex flex-column gap-3">
                  <FormField label="From outlet">
                    {(p) => <Select {...p} value={from} onValueChange={(v) => { setFrom(v); if (v === to) setTo(""); }} placeholder="Choose outlet" options={movable.map((o) => ({ value: o.id, label: o.name }))} />}
                  </FormField>
                  <FormField label="To outlet">
                    {(p) => <Select {...p} value={to} onValueChange={setTo} placeholder={from ? "Choose a different outlet" : "Choose outlet"} options={targets.map((o) => ({ value: o.id, label: o.name }))} />}
                  </FormField>
                  <Button variant="secondary" className="w-100" disabled={!from || !to || from === to} onClick={() => setMovingAsk(true)}>Review move</Button>
                </div>
              )}
            </SpCard>
          </div>
        )}
      </div>
    </div>
  );
}
