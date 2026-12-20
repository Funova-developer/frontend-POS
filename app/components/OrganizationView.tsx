"use client";

import { useTabParam } from "../lib/useTabParam";

import Select from "./ui/Select";
import { useCallback, useEffect, useState } from "react";
import { FaBuilding, FaKey, FaPlus, FaStore, FaUserTag } from "react-icons/fa";
import { useToast } from "../context/ToastContext";
import { orgApi } from "../lib/api/orgApi";
import PageHeader from "./PageHeader";
import { Outlet, Permission, Property, Role } from "../lib/api/types";
import { ApiError } from "../lib/apiClient";
import { hasErrors, validateRequired, ValidationErrors } from "../lib/validation";

const ORG_TABS = ["outlets", "properties", "roles", "permissions"] as const;

export default function OrganizationView() {
  const toast = useToast();
  const [tab, setTab] = useTabParam(ORG_TABS);
  const [outlets, setOutlets] = useState<Outlet[]>([]);
  const [properties, setProperties] = useState<Property[]>([]);
  const [roles, setRoles] = useState<Role[]>([]);
  const [permissions, setPermissions] = useState<Permission[]>([]);
  const [loading, setLoading] = useState(true);

  // Create forms
  const [outletName, setOutletName] = useState("");
  const [outletCode, setOutletCode] = useState("");
  const [outletCurrency, setOutletCurrency] = useState("INR");
  const [outletPropId, setOutletPropId] = useState("");
  const [propName, setPropName] = useState("");
  const [propType, setPropType] = useState<"restaurant" | "hotel" | "camp" | "other">("restaurant");
  const [propAddress, setPropAddress] = useState("");
  const [propGstin, setPropGstin] = useState("");
  const [roleName, setRoleName] = useState("");
  const [roleKey, setRoleKey] = useState("");
  const [roleDesc, setRoleDesc] = useState("");
  const [selectedRolePerms, setSelectedRolePerms] = useState<Record<string, { checked: boolean; limit: string }>>({});
  const [editingRoleId, setEditingRoleId] = useState<string | null>(null);
  const [formErrors, setFormErrors] = useState<ValidationErrors>({});

  const notify = (type: "ok" | "err", text: string) => {
    if (type === "ok") toast.success(text);
    else toast.error(text);
  };

  const loadAll = useCallback(async () => {
    setLoading(true);
    try {
      const [oRes, pRes, rRes, permRes] = await Promise.allSettled([
        orgApi.listOutlets(),
        orgApi.listProperties(),
        orgApi.listRoles(),
        orgApi.listPermissions(),
      ]);
      if (oRes.status === "fulfilled") setOutlets(oRes.value);
      if (pRes.status === "fulfilled") {
        setProperties(pRes.value);
        if (pRes.value.length > 0) {
          setOutletPropId((prev) => prev || pRes.value[0].id);
        }
      }
      if (rRes.status === "fulfilled") setRoles(rRes.value);
      if (permRes.status === "fulfilled") setPermissions(permRes.value);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    const id = setTimeout(() => {
      void loadAll();
    }, 0);
    return () => clearTimeout(id);
  }, [loadAll]);

  const handleCreateOutlet = async (e: React.FormEvent) => {
    e.preventDefault();
    const errs: ValidationErrors = {
      outletName: validateRequired(outletName, "Outlet name", 2),
      outletPropId: validateRequired(outletPropId, "Property"),
    };
    setFormErrors(errs);
    if (hasErrors(errs)) {
      notify("err", "Please fix the highlighted outlet fields.");
      return;
    }
    try {
      await orgApi.createOutlet({
        name: outletName.trim(),
        property_id: outletPropId,
        code: outletCode.trim() || undefined,
        currency: outletCurrency.trim() || "INR",
      });
      setOutletName("");
      setOutletCode("");
      setOutletCurrency("INR");
      setFormErrors({});
      notify("ok", "Outlet created.");
      await loadAll();
    } catch (err) {
      notify("err", err instanceof ApiError ? err.message : "Failed to create outlet.");
    }
  };

  const handleCreateProperty = async (e: React.FormEvent) => {
    e.preventDefault();
    const errs: ValidationErrors = {
      propName: validateRequired(propName, "Property name", 2),
    };
    setFormErrors(errs);
    if (hasErrors(errs)) {
      notify("err", "Property name is required.");
      return;
    }
    try {
      await orgApi.createProperty({
        name: propName.trim(),
        type: propType,
        address: propAddress.trim() || undefined,
        gstin: propGstin.trim() || undefined,
      });
      setPropName("");
      setPropAddress("");
      setPropGstin("");
      setFormErrors({});
      notify("ok", "Property created.");
      await loadAll();
    } catch (err) {
      notify("err", err instanceof ApiError ? err.message : "Failed to create property.");
    }
  };

  const buildRolePermissionsPayload = () =>
    Object.entries(selectedRolePerms)
      .filter(([, v]) => v.checked)
      .map(([key, v]) => {
        const num = v.limit.trim() !== "" ? Number(v.limit) : undefined;
        return num !== undefined && !Number.isNaN(num) ? { key, limit: num } : { key };
      });

  const handleCopyRole = (r: Role) => {
    setEditingRoleId(null);
    setRoleName(`${r.name} Copy`);
    const baseKey = (r.key || r.name).toLowerCase().replace(/[^a-z0-9]+/g, "_");
    setRoleKey(`${baseKey}_copy`);
    setRoleDesc(r.description || "");
    const next: Record<string, { checked: boolean; limit: string }> = {};
    for (const p of r.permissions || []) {
      if (typeof p === "string") next[p] = { checked: true, limit: "" };
      else next[p.key] = { checked: true, limit: p.limit != null ? String(p.limit) : "" };
    }
    setSelectedRolePerms(next);
    notify("ok", `Copied permissions from "${r.name}". Edit name/key and save.`);
  };

  const handleEditRole = (r: Role) => {
    setEditingRoleId(r.id);
    setRoleName(r.name);
    setRoleKey(r.key || "");
    setRoleDesc(r.description || "");
    const next: Record<string, { checked: boolean; limit: string }> = {};
    for (const p of r.permissions || []) {
      if (typeof p === "string") next[p] = { checked: true, limit: "" };
      else next[p.key] = { checked: true, limit: p.limit != null ? String(p.limit) : "" };
    }
    setSelectedRolePerms(next);
  };

  const handleCreateRole = async (e: React.FormEvent) => {
    e.preventDefault();
    const errs: ValidationErrors = {
      roleName: validateRequired(roleName, "Role name", 2),
    };
    setFormErrors(errs);
    if (hasErrors(errs)) {
      notify("err", "Role name is required.");
      return;
    }
    const slugKey =
      roleKey.trim() ||
      roleName
        .trim()
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, "_")
        .replace(/^_|_$/g, "");
    const permsPayload = buildRolePermissionsPayload();
    try {
      if (editingRoleId) {
        await orgApi.updateRole(editingRoleId, {
          name: roleName.trim(),
          description: roleDesc.trim() || undefined,
          permissions: permsPayload,
        });
        notify("ok", "Role updated.");
      } else {
        await orgApi.createRole({
          name: roleName.trim(),
          key: slugKey,
          description: roleDesc.trim() || undefined,
          permissions: permsPayload,
        });
        notify("ok", "Role created.");
      }
      setEditingRoleId(null);
      setRoleName("");
      setRoleKey("");
      setRoleDesc("");
      setSelectedRolePerms({});
      setFormErrors({});
      await loadAll();
    } catch (err) {
      notify("err", err instanceof ApiError ? err.message : "Failed to save role.");
    }
  };

  return (
    <div className="d-flex flex-column gap-3">
      <PageHeader
        badge="Workspace Structure"
        title="Organization & Roles"
        subtitle="Configure outlets, properties, custom staff roles, and granular permission keys."
        icon={<FaBuilding size={11} />}
      />

      <div className="d-flex flex-wrap gap-2">
        {(
          [
            { id: "outlets", label: `Outlets (${outlets.length})`, icon: <FaStore size={12} /> },
            { id: "properties", label: `Properties (${properties.length})`, icon: <FaBuilding size={12} /> },
            { id: "roles", label: `Roles (${roles.length})`, icon: <FaUserTag size={12} /> },
            { id: "permissions", label: `Permissions (${permissions.length})`, icon: <FaKey size={12} /> },
          ] as const
        ).map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setTab(t.id)}
            className={`pos-pill d-inline-flex align-items-center gap-2 ${tab === t.id ? "active" : ""}`}
          >
            {t.icon}
            <span>{t.label}</span>
          </button>
        ))}
      </div>

      {tab === "outlets" && (
        <div className="row g-4">
          <div className="col-12 col-lg-8">
            <div className="pos-surface p-4">
              <h2 className="h6 fw-bold mb-3">Outlets</h2>
              <div className="table-responsive">
                <table className="table pos-table align-middle mb-0" style={{ color: "var(--text-primary)" }}>
                  <thead>
                    <tr style={{ fontSize: "0.75rem", color: "var(--text-secondary)" }}>
                      <th>Name</th>
                      <th>Code</th>
                      <th>Status</th>
                    </tr>
                  </thead>
                  <tbody style={{ fontSize: "0.85rem" }}>
                    {loading ? (
                      <tr><td colSpan={3} className="text-center py-4">Loading...</td></tr>
                    ) : outlets.length === 0 ? (
                      <tr><td colSpan={3} className="text-center py-4">No outlets found.</td></tr>
                    ) : (
                      outlets.map((o) => (
                        <tr key={o.id}>
                          <td className="fw-semibold">{o.name}</td>
                          <td><code>{o.code || o.id.slice(0, 8)}</code></td>
                          <td>
                            <span className="badge rounded-pill" style={{ background: "var(--accent-soft)", color: "var(--accent)" }}>
                              {o.is_active === false ? "inactive" : o.status || "active"}
                            </span>
                            {o.currency && (
                              <span className="ms-2" style={{ fontSize: "0.74rem", color: "var(--text-secondary)" }}>
                                {o.currency}
                              </span>
                            )}
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          </div>

          <div className="col-12 col-lg-4">
            <form onSubmit={handleCreateOutlet} noValidate className="pos-surface p-4">
              <h3 className="h6 fw-bold mb-3 d-flex align-items-center gap-2">
                <FaPlus size={12} style={{ color: "var(--accent)" }} /> Create Outlet
              </h3>
              <div className="d-flex flex-column gap-3">
                <div>
                  <input
                    type="text"
                    placeholder="Outlet name *"
                    value={outletName}
                    onChange={(e) => {
                      setOutletName(e.target.value);
                      if (formErrors.outletName) setFormErrors((p) => ({ ...p, outletName: undefined }));
                    }}
                    className={`pos-input w-100 px-3 py-2 ${formErrors.outletName ? "is-invalid" : ""}`}
                  />
                  {formErrors.outletName && <div className="pos-field-error">{formErrors.outletName}</div>}
                </div>
                <input
                  type="text"
                  placeholder="Code (optional)"
                  value={outletCode}
                  onChange={(e) => setOutletCode(e.target.value)}
                  className="pos-input px-3 py-2"
                />
                <input
                  type="text"
                  placeholder="Currency (e.g. INR)"
                  value={outletCurrency}
                  onChange={(e) => setOutletCurrency(e.target.value.toUpperCase())}
                  className="pos-input px-3 py-2"
                />
                <div>
                  <Select
                    value={outletPropId}
                    onChange={(e) => {
                      setOutletPropId(e.target.value);
                      if (formErrors.outletPropId) setFormErrors((p) => ({ ...p, outletPropId: undefined }));
                    }}
                    className={`pos-input w-100 px-3 py-2 ${formErrors.outletPropId ? "is-invalid" : ""}`}
                  >
                    <option value="">
                      {properties.length === 0 ? "Create a property first *" : "Select Property *"}
                    </option>
                    {properties.map((p) => (
                      <option key={p.id} value={p.id}>{p.name}</option>
                    ))}
                  </Select>
                  {formErrors.outletPropId && <div className="pos-field-error">{formErrors.outletPropId}</div>}
                </div>
                <button type="submit" className="pos-btn-primary py-2">Create Outlet</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {tab === "properties" && (
        <div className="row g-4">
          <div className="col-12 col-lg-8">
            <div className="pos-surface p-4">
              <h2 className="h6 fw-bold mb-3">Properties</h2>
              <div className="d-flex flex-column gap-2">
                {properties.length === 0 ? (
                  <div style={{ fontSize: "0.84rem", color: "var(--text-secondary)" }}>No properties found.</div>
                ) : (
                  properties.map((p) => (
                    <div key={p.id} className="pos-surface-muted p-3 d-flex justify-content-between align-items-start gap-2">
                      <div>
                        <div className="fw-semibold">{p.name}</div>
                        <div className="small text-secondary">
                          {p.type || "restaurant"}
                          {p.address ? ` · ${p.address}` : ""}
                          {p.gstin ? ` · GSTIN: ${p.gstin}` : ""}
                        </div>
                      </div>
                      <code>{p.code || p.id.slice(0, 8)}</code>
                    </div>
                  ))
                )}
              </div>
            </div>
          </div>

          <div className="col-12 col-lg-4">
            <form onSubmit={handleCreateProperty} className="pos-surface p-4">
              <h3 className="h6 fw-bold mb-3">Create Property</h3>
              <div className="d-flex flex-column gap-3">
                <input
                  type="text"
                  required
                  placeholder="Property name *"
                  value={propName}
                  onChange={(e) => setPropName(e.target.value)}
                  className="pos-input px-3 py-2"
                />
                <Select
                  value={propType}
                  onChange={(e) => setPropType(e.target.value as typeof propType)}
                  
                >
                  <option value="restaurant">Restaurant</option>
                  <option value="hotel">Hotel</option>
                  <option value="camp">Camp</option>
                  <option value="other">Other</option>
                </Select>
                <input
                  type="text"
                  placeholder="Address (optional)"
                  value={propAddress}
                  onChange={(e) => setPropAddress(e.target.value)}
                  className="pos-input px-3 py-2"
                />
                <input
                  type="text"
                  placeholder="GSTIN (optional)"
                  value={propGstin}
                  onChange={(e) => setPropGstin(e.target.value.toUpperCase())}
                  className="pos-input px-3 py-2"
                />
                <button type="submit" className="pos-btn-primary py-2">Create Property</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {tab === "roles" && (
        <div className="row g-4">
          <div className="col-12 col-lg-7">
            <div className="pos-surface p-4">
              <h2 className="h6 fw-bold mb-3">Roles</h2>
              <div className="d-flex flex-column gap-2">
                {roles.map((r) => (
                  <div key={r.id} className="pos-surface-muted p-3 d-flex flex-wrap justify-content-between align-items-center gap-2">
                    <div>
                      <div className="fw-semibold">{r.name}</div>
                      <div style={{ fontSize: "0.75rem", color: "var(--text-secondary)" }}>
                        {r.description || r.key || r.id}
                        {Array.isArray(r.permissions) ? ` · ${r.permissions.length} permissions` : ""}
                      </div>
                    </div>
                    <div className="d-flex align-items-center gap-2">
                      {r.is_system ? (
                        <span className="badge rounded-pill" style={{ background: "var(--accent-soft)", color: "var(--accent)" }}>
                          System
                        </span>
                      ) : (
                        <button
                          type="button"
                          onClick={() => handleEditRole(r)}
                          className="pos-btn-icon px-2 py-1"
                          style={{ fontSize: "0.74rem" }}
                        >
                          Edit
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => handleCopyRole(r)}
                        className="pos-btn-icon px-2 py-1"
                        style={{ fontSize: "0.74rem" }}
                      >
                        Copy
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>

          <div className="col-12 col-lg-5">
            <form onSubmit={handleCreateRole} className="pos-surface p-4">
              <div className="d-flex justify-content-between align-items-center mb-3">
                <h3 className="h6 fw-bold mb-0">{editingRoleId ? "Edit Role" : "Create Role"}</h3>
                {editingRoleId && (
                  <button
                    type="button"
                    onClick={() => {
                      setEditingRoleId(null);
                      setRoleName("");
                      setRoleKey("");
                      setRoleDesc("");
                      setSelectedRolePerms({});
                    }}
                    className="btn btn-sm btn-link p-0 text-decoration-none"
                  >
                    Cancel Edit
                  </button>
                )}
              </div>
              <div className="d-flex flex-column gap-3">
                <input
                  type="text"
                  required
                  placeholder="Role name *"
                  value={roleName}
                  onChange={(e) => {
                    const v = e.target.value;
                    setRoleName(v);
                    if (!editingRoleId && !roleKey) {
                      setRoleKey(
                        v
                          .toLowerCase()
                          .replace(/[^a-z0-9]+/g, "_")
                          .replace(/^_|_$/g, "")
                      );
                    }
                  }}
                  className="pos-input px-3 py-2"
                />
                {!editingRoleId && (
                  <input
                    type="text"
                    placeholder="Role key (e.g. floor_supervisor)"
                    value={roleKey}
                    onChange={(e) => setRoleKey(e.target.value)}
                    className="pos-input px-3 py-2"
                  />
                )}
                <input
                  type="text"
                  placeholder="Description"
                  value={roleDesc}
                  onChange={(e) => setRoleDesc(e.target.value)}
                  className="pos-input px-3 py-2"
                />
                <div>
                  <div className="small fw-semibold mb-2">Permissions &amp; Limits</div>
                  <div
                    className="d-flex flex-column gap-2 p-2 rounded-3 border overflow-auto"
                    style={{ maxHeight: 260, backgroundColor: "var(--bg-body)" }}
                  >
                    {permissions.map((perm) => {
                      const st = selectedRolePerms[perm.key] || { checked: false, limit: "" };
                      return (
                        <div key={perm.key} className="d-flex align-items-center justify-content-between gap-2 px-1">
                          <label className="d-flex align-items-center gap-2 small mb-0" style={{ cursor: "pointer" }}>
                            <input
                              type="checkbox"
                              checked={st.checked}
                              onChange={(e) =>
                                setSelectedRolePerms((prev) => ({
                                  ...prev,
                                  [perm.key]: { checked: e.target.checked, limit: prev[perm.key]?.limit || "" },
                                }))
                              }
                            />
                            <span>
                              <code>{perm.key}</code>
                              {perm.name ? ` — ${perm.name}` : ""}
                            </span>
                          </label>
                          {st.checked && (perm.supports_limit || perm.key.includes("discount")) && (
                            <input
                              type="number"
                              placeholder={perm.limit_label || "Limit"}
                              value={st.limit}
                              onChange={(e) =>
                                setSelectedRolePerms((prev) => ({
                                  ...prev,
                                  [perm.key]: { checked: true, limit: e.target.value },
                                }))
                              }
                              className="pos-input px-2 py-1"
                              style={{ width: 84, fontSize: "0.75rem" }}
                            />
                          )}
                        </div>
                      );
                    })}
                  </div>
                </div>
                <button type="submit" className="pos-btn-primary py-2">
                  {editingRoleId ? "Save Role Changes" : "Create Role"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {tab === "permissions" && (
        <div className="pos-surface p-4">
          <h2 className="h6 fw-bold mb-3">System Permissions</h2>
          <div className="row row-cols-1 row-cols-md-2 row-cols-xl-3 g-2">
            {permissions.map((perm) => (
              <div key={perm.key} className="col">
                <div className="pos-surface-muted p-3 h-100">
                  <code style={{ fontSize: "0.8rem" }}>{perm.key}</code>
                  {perm.description && (
                    <div className="mt-1" style={{ fontSize: "0.75rem", color: "var(--text-secondary)" }}>
                      {perm.description}
                    </div>
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
