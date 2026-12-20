"use client";

import { useCallback, useEffect, useState } from "react";
import { FaPaperPlane, FaPlus, FaRedo, FaTimes, FaUserPlus } from "react-icons/fa";
import { useAuth } from "../context/AuthContext";
import { useToast } from "../context/ToastContext";
import { orgApi } from "../lib/api/orgApi";
import PageHeader from "./PageHeader";
import { Outlet, Role, ScopeType, StaffInvite } from "../lib/api/types";
import { usersApi } from "../lib/api/usersApi";
import { ApiError } from "../lib/apiClient";
import { hasErrors, validateEmail, validateRequired, ValidationErrors } from "../lib/validation";

export default function InvitesView() {
  const { isAuthenticated } = useAuth();
  const toast = useToast();
  const [invites, setInvites] = useState<StaffInvite[]>([]);
  const [roles, setRoles] = useState<Role[]>([]);
  const [outlets, setOutlets] = useState<Outlet[]>([]);
  const [statusFilter, setStatusFilter] = useState<
    "all" | "pending" | "accepted" | "cancelled" | "expired"
  >("all");
  const [loading, setLoading] = useState(false);

  const [showModal, setShowModal] = useState(false);
  const [email, setEmail] = useState("");
  const [name, setName] = useState("");
  const [roleId, setRoleId] = useState("");
  const [scopeType, setScopeType] = useState<ScopeType>("outlet");
  const [scopeId, setScopeId] = useState("");
  const [formErrors, setFormErrors] = useState<ValidationErrors>({});

  const notify = useCallback(
    (type: "ok" | "err", text: string) => {
      if (type === "ok") toast.success(text);
      else toast.error(text);
    },
    [toast]
  );

  const loadInvites = useCallback(async () => {
    if (!isAuthenticated) return;
    setLoading(true);
    try {
      const [res, rolesRes, outletsRes] = await Promise.allSettled([
        usersApi.listInvites({
          limit: 25,
          status: statusFilter === "all" ? undefined : statusFilter,
        }),
        orgApi.listRoles(),
        orgApi.listOutlets(),
      ]);
      if (res.status === "fulfilled") {
        setInvites(
          Array.isArray(res.value)
            ? res.value
            : res.value.data || res.value.items || []
        );
      } else {
        throw res.reason;
      }
      if (rolesRes.status === "fulfilled") setRoles(rolesRes.value);
      if (outletsRes.status === "fulfilled") setOutlets(outletsRes.value);
    } catch (err) {
      notify("err", err instanceof ApiError ? err.message : "Failed to load invites.");
    } finally {
      setLoading(false);
    }
  }, [isAuthenticated, statusFilter, notify]);

  useEffect(() => {
    const id = setTimeout(() => {
      void loadInvites();
    }, 0);
    return () => clearTimeout(id);
  }, [loadInvites]);

  const handleSendInvite = async (e: React.FormEvent) => {
    e.preventDefault();
    const errs: ValidationErrors = {
      email: validateEmail(email, true),
      name: name.trim() ? validateRequired(name, "Full name", 2) : undefined,
      roleId: validateRequired(roleId, "Role"),
      scopeId:
        scopeType !== "tenant" ? validateRequired(scopeId, "Outlet / Scope") : undefined,
    };
    setFormErrors(errs);
    if (hasErrors(errs)) {
      notify("err", "Please fix the highlighted invite fields.");
      return;
    }
    try {
      await usersApi.sendInvite({
        email: email.trim(),
        name: name.trim() || undefined,
        assignment: {
          role_id: roleId.trim(),
          scope_type: scopeType,
          scope_id: scopeId.trim() || null,
        },
      });
      setShowModal(false);
      setEmail("");
      setName("");
      setRoleId("");
      setScopeId("");
      setFormErrors({});
      notify("ok", "Staff invite sent.");
      await loadInvites();
    } catch (err) {
      notify("err", err instanceof ApiError ? err.message : "Failed to send invite.");
    }
  };

  if (!isAuthenticated) {
    return (
      <div className="pos-surface p-5 text-center">
        <FaUserPlus size={32} style={{ color: "var(--accent)" }} className="mb-3" />
        <h2 className="h5 fw-bold mb-2">Staff Invitations</h2>
        <p className="mb-0" style={{ fontSize: "0.86rem", color: "var(--text-secondary)" }}>
          Sign in to your FoodPilot backend to send, resend, and manage staff invitations.
        </p>
      </div>
    );
  }

  return (
    <div className="d-flex flex-column gap-3">
      <PageHeader
        badge="Team Onboarding"
        title="Staff Invitations"
        subtitle="Send 7-day email invitations, track acceptance status, and manage pending onboarding."
        icon={<FaUserPlus size={11} />}
        actions={
          <button
            type="button"
            onClick={() => setShowModal(true)}
            className="pos-btn-primary px-3 py-2 d-flex align-items-center gap-2"
            style={{ fontSize: "0.84rem" }}
          >
            <FaPlus size={12} />
            <span>Send Invite</span>
          </button>
        }
      />

      <div className="d-flex flex-wrap align-items-center justify-content-between gap-2">
        <div className="d-flex flex-wrap gap-2">
          {(["all", "pending", "accepted", "cancelled", "expired"] as const).map((s) => (
            <button
              key={s}
              type="button"
              onClick={() => setStatusFilter(s)}
              className={`pos-pill text-capitalize ${statusFilter === s ? "active" : ""}`}
            >
              {s}
            </button>
          ))}
        </div>
        <span className="small fw-medium" style={{ color: "var(--text-secondary)" }}>
          Showing {invites.length} invitation{invites.length === 1 ? "" : "s"}
        </span>
      </div>

      <div className="pos-surface p-3 p-md-4">
        <div className="table-responsive">
          <table className="table pos-table align-middle mb-0" style={{ color: "var(--text-primary)" }}>
            <thead>
              <tr style={{ fontSize: "0.75rem", color: "var(--text-secondary)" }}>
                <th>Invitee</th>
                <th>Role</th>
                <th>Status</th>
                <th className="text-end">Actions</th>
              </tr>
            </thead>
            <tbody style={{ fontSize: "0.86rem" }}>
              {loading ? (
                <tr>
                  <td colSpan={4} className="text-center py-4" style={{ color: "var(--text-secondary)" }}>
                    Loading invites...
                  </td>
                </tr>
              ) : invites.length === 0 ? (
                <tr>
                  <td colSpan={4} className="text-center py-4" style={{ color: "var(--text-secondary)" }}>
                    No invitations found.
                  </td>
                </tr>
              ) : (
                invites.map((inv) => (
                  <tr key={inv.id}>
                    <td>
                      <div className="fw-semibold">{inv.name || inv.email}</div>
                      <div style={{ fontSize: "0.74rem", color: "var(--text-secondary)" }}>
                        {inv.email}
                      </div>
                    </td>
                    <td>{inv.role_name || inv.assignment?.role_id || "—"}</td>
                    <td>
                      <span
                        className="badge rounded-pill text-capitalize"
                        style={{ background: "var(--accent-soft)", color: "var(--accent)" }}
                      >
                        {inv.status}
                      </span>
                    </td>
                    <td className="text-end">
                      {inv.status === "pending" && (
                        <div className="d-inline-flex gap-2">
                          <button
                            type="button"
                            onClick={async () => {
                              await usersApi.resendInvite(inv.id);
                              notify("ok", "Invite resent.");
                            }}
                            className="pos-btn-icon px-2 py-1 d-inline-flex align-items-center gap-1"
                            style={{ fontSize: "0.76rem" }}
                          >
                            <FaRedo size={10} /> Resend
                          </button>
                          <button
                            type="button"
                            onClick={async () => {
                              await usersApi.cancelInvite(inv.id);
                              notify("ok", "Invite cancelled.");
                              await loadInvites();
                            }}
                            className="pos-btn-icon px-2 py-1 text-danger d-inline-flex align-items-center gap-1"
                            style={{ fontSize: "0.76rem" }}
                          >
                            <FaTimes size={11} /> Cancel
                          </button>
                        </div>
                      )}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {showModal && (
        <div
          className="position-fixed top-0 start-0 w-100 h-100 d-flex align-items-center justify-content-center p-3"
          style={{ background: "rgba(0,0,0,0.55)", zIndex: 1070 }}
        >
          <form onSubmit={handleSendInvite} noValidate className="pos-surface p-4 w-100" style={{ maxWidth: 440 }}>
            <h3 className="h5 fw-bold mb-3 d-flex align-items-center gap-2">
              <FaPaperPlane size={14} style={{ color: "var(--accent)" }} />
              <span>Send Staff Invite</span>
            </h3>
            <div className="d-flex flex-column gap-3">
              <div>
                <input
                  type="email"
                  placeholder="Work email *"
                  value={email}
                  onChange={(e) => {
                    setEmail(e.target.value);
                    if (formErrors.email) setFormErrors((p) => ({ ...p, email: undefined }));
                  }}
                  className={`pos-input w-100 px-3 py-2 ${formErrors.email ? "is-invalid" : ""}`}
                />
                {formErrors.email && <div className="pos-field-error">{formErrors.email}</div>}
              </div>
              <div>
                <input
                  type="text"
                  placeholder="Full name (optional)"
                  value={name}
                  onChange={(e) => {
                    setName(e.target.value);
                    if (formErrors.name) setFormErrors((p) => ({ ...p, name: undefined }));
                  }}
                  className={`pos-input w-100 px-3 py-2 ${formErrors.name ? "is-invalid" : ""}`}
                />
                {formErrors.name && <div className="pos-field-error">{formErrors.name}</div>}
              </div>
              <div>
                <select
                  value={roleId}
                  onChange={(e) => {
                    setRoleId(e.target.value);
                    if (formErrors.roleId) setFormErrors((p) => ({ ...p, roleId: undefined }));
                  }}
                  className={`pos-input w-100 px-3 py-2 ${formErrors.roleId ? "is-invalid" : ""}`}
                >
                  <option value="">Select Role *</option>
                  {roles.map((r) => (
                    <option key={r.id} value={r.id}>
                      {r.name}
                    </option>
                  ))}
                </select>
                {formErrors.roleId && <div className="pos-field-error">{formErrors.roleId}</div>}
              </div>
              <div className="row g-2">
                <div className="col-6">
                  <select
                    value={scopeType}
                    onChange={(e) => setScopeType(e.target.value as ScopeType)}
                    className="pos-input w-100 px-3 py-2"
                  >
                    <option value="tenant">Tenant</option>
                    <option value="property">Property</option>
                    <option value="outlet">Outlet</option>
                  </select>
                </div>
                <div className="col-6">
                  <select
                    value={scopeId}
                    onChange={(e) => {
                      setScopeId(e.target.value);
                      if (formErrors.scopeId) setFormErrors((p) => ({ ...p, scopeId: undefined }));
                    }}
                    disabled={scopeType === "tenant"}
                    className={`pos-input w-100 px-3 py-2 ${formErrors.scopeId ? "is-invalid" : ""}`}
                  >
                    <option value="">All / Tenant-wide</option>
                    {outlets.map((o) => (
                      <option key={o.id} value={o.id}>
                        {o.name}
                      </option>
                    ))}
                  </select>
                  {formErrors.scopeId && <div className="pos-field-error">{formErrors.scopeId}</div>}
                </div>
              </div>
            </div>
            <div className="d-flex gap-2 mt-4">
              <button type="button" onClick={() => setShowModal(false)} className="pos-btn-icon flex-grow-1 py-2">
                Cancel
              </button>
              <button type="submit" className="pos-btn-primary flex-grow-1 py-2">
                Send Invite
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
