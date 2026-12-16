"use client";

import { useCallback, useEffect, useState } from "react";
import { FaBuilding, FaKey, FaPlus, FaStore, FaUserTag } from "react-icons/fa";
import { useToast } from "../context/ToastContext";
import { orgApi } from "../lib/api/orgApi";
import { Outlet, Permission, Property, Role } from "../lib/api/types";
import { ApiError } from "../lib/apiClient";
import { hasErrors, validateRequired, ValidationErrors } from "../lib/validation";

export default function OrganizationView() {
  const toast = useToast();
  const [tab, setTab] = useState<"outlets" | "properties" | "roles" | "permissions">("outlets");
  const [outlets, setOutlets] = useState<Outlet[]>([]);
  const [properties, setProperties] = useState<Property[]>([]);
  const [roles, setRoles] = useState<Role[]>([]);
  const [permissions, setPermissions] = useState<Permission[]>([]);
  const [loading, setLoading] = useState(true);

  // Create forms
  const [outletName, setOutletName] = useState("");
  const [outletCode, setOutletCode] = useState("");
  const [outletPropId, setOutletPropId] = useState("");
  const [propName, setPropName] = useState("");
  const [propCode, setPropCode] = useState("");
  const [roleName, setRoleName] = useState("");
  const [roleDesc, setRoleDesc] = useState("");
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
      });
      setOutletName("");
      setOutletCode("");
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
        code: propCode.trim() || undefined,
      });
      setPropName("");
      setPropCode("");
      setFormErrors({});
      notify("ok", "Property created.");
      await loadAll();
    } catch (err) {
      notify("err", err instanceof ApiError ? err.message : "Failed to create property.");
    }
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
    try {
      await orgApi.createRole({
        name: roleName.trim(),
        description: roleDesc.trim() || undefined,
      });
      setRoleName("");
      setRoleDesc("");
      setFormErrors({});
      notify("ok", "Role created.");
      await loadAll();
    } catch (err) {
      notify("err", err instanceof ApiError ? err.message : "Failed to create role.");
    }
  };

  return (
    <div className="d-flex flex-column gap-3">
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
                <div>
                  <select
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
                  </select>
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
                    <div key={p.id} className="pos-surface-muted p-3 d-flex justify-content-between">
                      <span className="fw-semibold">{p.name}</span>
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
                <input
                  type="text"
                  placeholder="Code (optional)"
                  value={propCode}
                  onChange={(e) => setPropCode(e.target.value)}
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
          <div className="col-12 col-lg-8">
            <div className="pos-surface p-4">
              <h2 className="h6 fw-bold mb-3">Roles</h2>
              <div className="d-flex flex-column gap-2">
                {roles.map((r) => (
                  <div key={r.id} className="pos-surface-muted p-3 d-flex justify-content-between align-items-center">
                    <div>
                      <div className="fw-semibold">{r.name}</div>
                      <div style={{ fontSize: "0.75rem", color: "var(--text-secondary)" }}>
                        {r.description || r.key || r.id}
                      </div>
                    </div>
                    {r.is_system && (
                      <span className="badge rounded-pill" style={{ background: "var(--accent-soft)", color: "var(--accent)" }}>
                        System
                      </span>
                    )}
                  </div>
                ))}
              </div>
            </div>
          </div>

          <div className="col-12 col-lg-4">
            <form onSubmit={handleCreateRole} className="pos-surface p-4">
              <h3 className="h6 fw-bold mb-3">Create Role</h3>
              <div className="d-flex flex-column gap-3">
                <input
                  type="text"
                  required
                  placeholder="Role name *"
                  value={roleName}
                  onChange={(e) => setRoleName(e.target.value)}
                  className="pos-input px-3 py-2"
                />
                <input
                  type="text"
                  placeholder="Description"
                  value={roleDesc}
                  onChange={(e) => setRoleDesc(e.target.value)}
                  className="pos-input px-3 py-2"
                />
                <button type="submit" className="pos-btn-primary py-2">Create Role</button>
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
