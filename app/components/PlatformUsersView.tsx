"use client";

import { useCallback, useEffect, useState } from "react";
import { FaDownload, FaPlus, FaUserShield } from "react-icons/fa";
import { useAuth } from "../context/AuthContext";
import { useToast } from "../context/ToastContext";
import { platformUsersApi } from "../lib/api/platformUsersApi";
import { ExportFormat, IdentityUser, UserStatus } from "../lib/api/types";
import { ApiError } from "../lib/apiClient";
import PageHeader from "./PageHeader";
import { hasErrors, validateEmail, validatePhone, validateRequired, ValidationErrors } from "../lib/validation";

export default function PlatformUsersView({ searchQuery }: { searchQuery: string }) {
  const { isAuthenticated } = useAuth();
  const toast = useToast();
  const [users, setUsers] = useState<IdentityUser[]>([]);
  const [statusFilter, setStatusFilter] = useState<UserStatus | "all">("all");
  const [loading, setLoading] = useState(false);

  const [showCreate, setShowCreate] = useState(false);
  const [newName, setNewName] = useState("");
  const [newEmail, setNewEmail] = useState("");
  const [newPhone, setNewPhone] = useState("");
  const [formErrors, setFormErrors] = useState<ValidationErrors>({});

  const notify = useCallback(
    (type: "ok" | "err", text: string) => {
      if (type === "ok") toast.success(text);
      else toast.error(text);
    },
    [toast]
  );

  const loadPlatformUsers = useCallback(async () => {
    if (!isAuthenticated) return;
    setLoading(true);
    try {
      const res = await platformUsersApi.listUsers({
        limit: 20,
        search: searchQuery.trim() || undefined,
        status: statusFilter,
      });
      setUsers(Array.isArray(res) ? res : res.data || res.items || []);
    } catch (err) {
      notify(
        "err",
        err instanceof ApiError
          ? err.message
          : "Platform admin access required or backend unreachable."
      );
    } finally {
      setLoading(false);
    }
  }, [isAuthenticated, searchQuery, statusFilter, notify]);

  useEffect(() => {
    const id = setTimeout(() => {
      void loadPlatformUsers();
    }, 0);
    return () => clearTimeout(id);
  }, [loadPlatformUsers]);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    const errs: ValidationErrors = {
      newName: validateRequired(newName, "Full name", 2),
      newEmail: validateEmail(newEmail, true),
      newPhone: validatePhone(newPhone, false),
    };
    setFormErrors(errs);
    if (hasErrors(errs)) {
      notify("err", "Please fix the highlighted fields.");
      return;
    }
    try {
      await platformUsersApi.createUser({
        name: newName.trim(),
        email: newEmail.trim(),
        phone: newPhone.trim() || undefined,
      });
      setShowCreate(false);
      setNewName("");
      setNewEmail("");
      setNewPhone("");
      setFormErrors({});
      notify("ok", "Platform user created.");
      await loadPlatformUsers();
    } catch (err) {
      notify("err", err instanceof ApiError ? err.message : "Create failed.");
    }
  };

  if (!isAuthenticated) {
    return (
      <div className="pos-surface p-5 text-center">
        <FaUserShield size={32} style={{ color: "var(--accent)" }} className="mb-3" />
        <h2 className="h5 fw-bold mb-2">Platform Admin Users</h2>
        <p className="mb-0" style={{ fontSize: "0.86rem", color: "var(--text-secondary)" }}>
          Sign in with a Platform Admin account to manage <code>/api/identity/platform/users</code>.
        </p>
      </div>
    );
  }

  return (
    <div className="d-flex flex-column gap-3">
      <PageHeader
        badge="Platform Console"
        title="Platform Admin Users"
        subtitle="Manage Funova platform team accounts, status, and administrative access."
        icon={<FaUserShield size={11} />}
      />

      <div className="d-flex flex-wrap align-items-center justify-content-between gap-2">
        <div className="d-flex flex-wrap gap-2">
          {(["all", "active", "disabled", "archived"] as const).map((s) => (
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

        <div className="d-flex gap-2">
          <div className="dropdown">
            <button
              type="button"
              className="pos-btn-icon px-3 py-2 dropdown-toggle d-flex align-items-center gap-2"
              data-bs-toggle="dropdown"
              style={{ fontSize: "0.82rem" }}
            >
              <FaDownload size={12} /> Export
            </button>
            <ul className="dropdown-menu dropdown-menu-end">
              {(["csv", "json", "ndjson", "xlsx", "pdf"] as ExportFormat[]).map((fmt) => (
                <li key={fmt}>
                  <button
                    type="button"
                    className="dropdown-item text-uppercase"
                    style={{ fontSize: "0.8rem" }}
                    onClick={() => platformUsersApi.exportUsers({ format: fmt })}
                  >
                    {fmt}
                  </button>
                </li>
              ))}
            </ul>
          </div>

          <button
            type="button"
            onClick={() => setShowCreate(true)}
            className="pos-btn-primary px-3 py-2 d-flex align-items-center gap-2"
            style={{ fontSize: "0.82rem" }}
          >
            <FaPlus size={12} /> New Platform User
          </button>
        </div>
      </div>

      <div className="pos-surface p-3 p-md-4">
        <div className="table-responsive">
          <table className="table pos-table align-middle mb-0" style={{ color: "var(--text-primary)" }}>
            <thead>
              <tr style={{ fontSize: "0.75rem", color: "var(--text-secondary)" }}>
                <th>Name</th>
                <th>Email / Phone</th>
                <th>Status</th>
                <th className="text-end">Actions</th>
              </tr>
            </thead>
            <tbody style={{ fontSize: "0.86rem" }}>
              {loading ? (
                <tr>
                  <td colSpan={4} className="text-center py-4" style={{ color: "var(--text-secondary)" }}>
                    Loading platform users...
                  </td>
                </tr>
              ) : users.length === 0 ? (
                <tr>
                  <td colSpan={4} className="text-center py-4" style={{ color: "var(--text-secondary)" }}>
                    No platform users found.
                  </td>
                </tr>
              ) : (
                users.map((u) => (
                  <tr key={u.id}>
                    <td className="fw-semibold">{u.name}</td>
                    <td>
                      <div>{u.email}</div>
                      <div style={{ fontSize: "0.74rem", color: "var(--text-secondary)" }}>
                        {u.phone || "—"}
                      </div>
                    </td>
                    <td>
                      <span
                        className="badge rounded-pill text-capitalize"
                        style={{ background: "var(--accent-soft)", color: "var(--accent)" }}
                      >
                        {u.status}
                      </span>
                    </td>
                    <td className="text-end">
                      <div className="d-inline-flex gap-2">
                        <button
                          type="button"
                          onClick={async () => {
                            await platformUsersApi.enableUser(u.id);
                            notify("ok", "Enabled.");
                            await loadPlatformUsers();
                          }}
                          className="pos-btn-icon px-2 py-1"
                          style={{ fontSize: "0.76rem" }}
                        >
                          Enable
                        </button>
                        <button
                          type="button"
                          onClick={async () => {
                            await platformUsersApi.disableUser(u.id);
                            notify("ok", "Disabled.");
                            await loadPlatformUsers();
                          }}
                          className="pos-btn-icon px-2 py-1 text-danger"
                          style={{ fontSize: "0.76rem" }}
                        >
                          Disable
                        </button>
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {showCreate && (
        <div
          className="position-fixed top-0 start-0 w-100 h-100 d-flex align-items-center justify-content-center p-3"
          style={{ background: "rgba(0,0,0,0.55)", zIndex: 1070 }}
        >
          <form onSubmit={handleCreate} noValidate className="pos-surface p-4 w-100" style={{ maxWidth: 420 }}>
            <h3 className="h5 fw-bold mb-3">Create Platform User</h3>
            <div className="d-flex flex-column gap-3">
              <div>
                <input
                  type="text"
                  placeholder="Full name *"
                  value={newName}
                  onChange={(e) => {
                    setNewName(e.target.value);
                    if (formErrors.newName) setFormErrors((p) => ({ ...p, newName: undefined }));
                  }}
                  className={`pos-input w-100 px-3 py-2 ${formErrors.newName ? "is-invalid" : ""}`}
                />
                {formErrors.newName && <div className="pos-field-error">{formErrors.newName}</div>}
              </div>
              <div>
                <input
                  type="email"
                  placeholder="Email *"
                  value={newEmail}
                  onChange={(e) => {
                    setNewEmail(e.target.value);
                    if (formErrors.newEmail) setFormErrors((p) => ({ ...p, newEmail: undefined }));
                  }}
                  className={`pos-input w-100 px-3 py-2 ${formErrors.newEmail ? "is-invalid" : ""}`}
                />
                {formErrors.newEmail && <div className="pos-field-error">{formErrors.newEmail}</div>}
              </div>
              <div>
                <input
                  type="tel"
                  placeholder="Phone (optional)"
                  value={newPhone}
                  onChange={(e) => {
                    setNewPhone(e.target.value);
                    if (formErrors.newPhone) setFormErrors((p) => ({ ...p, newPhone: undefined }));
                  }}
                  className={`pos-input w-100 px-3 py-2 ${formErrors.newPhone ? "is-invalid" : ""}`}
                />
                {formErrors.newPhone && <div className="pos-field-error">{formErrors.newPhone}</div>}
              </div>
            </div>
            <div className="d-flex gap-2 mt-4">
              <button type="button" onClick={() => setShowCreate(false)} className="pos-btn-icon flex-grow-1 py-2">
                Cancel
              </button>
              <button type="submit" className="pos-btn-primary flex-grow-1 py-2">
                Create
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
