"use client";

import { useCallback, useEffect, useState } from "react";
import { FaBuilding, FaPause, FaPlay, FaPlus } from "react-icons/fa";
import { useToast } from "../context/ToastContext";
import { platformUsersApi } from "../lib/api/platformUsersApi";
import { ApiError } from "../lib/apiClient";
import PageHeader from "./PageHeader";
import PasswordInput from "./PasswordInput";

/** The business's short name in the system: small letters, digits and dashes, made from its name. */
function slugOf(name: string): string {
  const slug = name.toLowerCase().replace(/[^a-z0-9]+/g, "-").slice(0, 60).replace(/^-+|-+$/g, "");
  // A name with no Latin letters (Hindi, for example) still needs one.
  return slug.length >= 2 ? slug : `business-${Date.now().toString(36)}`;
}

export default function PlatformBusinessesView() {
  const toast = useToast();
  const [tenants, setTenants] = useState<Array<Record<string, unknown>>>([]);
  const [loading, setLoading] = useState(true);
  const [name, setName] = useState("");
  const [ownerName, setOwnerName] = useState("");
  const [ownerEmail, setOwnerEmail] = useState("");
  const [ownerPassword, setOwnerPassword] = useState("");

  const loadTenants = useCallback(async () => {
    setLoading(true);
    try {
      const res = await platformUsersApi.listTenants({ limit: 50 });
      const list = Array.isArray(res) ? res : res.data || res.items || [];
      setTenants(list);
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : "Failed to load businesses.");
    } finally {
      setLoading(false);
    }
  }, [toast]);

  useEffect(() => {
    const id = setTimeout(() => {
      void loadTenants();
    }, 0);
    return () => clearTimeout(id);
  }, [loadTenants]);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim() || !ownerName.trim() || !ownerEmail.trim()) {
      toast.error("Business name, owner name, and owner email are required.");
      return;
    }
    try {
      await platformUsersApi.createTenant({
        name: name.trim(),
        slug: slugOf(name),
        owner: { name: ownerName.trim(), email: ownerEmail.trim(), password: ownerPassword.trim() || undefined },
      });
      setName("");
      setOwnerName("");
      setOwnerEmail("");
      setOwnerPassword("");
      toast.success("Business created");
      await loadTenants();
    } catch (err) {
      // Say which field was refused and why, not only "Validation failed".
      const why = err instanceof ApiError && Array.isArray(err.details) ? (err.details as { message?: string }[]).map((d) => d.message).filter(Boolean).join("; ") : "";
      toast.error(why || (err instanceof ApiError ? err.message : "Failed to create business."));
    }
  };

  return (
    <div className="d-flex flex-column gap-3">
      <PageHeader
        badge="Platform Console"
        title="Businesses & Tenants"
        subtitle="Onboard new restaurant/hotel businesses, inspect status, and suspend or resume tenant access."
        icon={<FaBuilding size={11} />}
      />

      <div className="row g-4">
        <div className="col-12 col-lg-8">
          <div className="pos-surface p-4">
            <h2 className="h6 fw-bold mb-3">Registered Businesses ({tenants.length})</h2>
            <div className="table-responsive">
              <table className="table pos-table align-middle mb-0">
                <thead>
                  <tr style={{ fontSize: "0.75rem", color: "var(--text-secondary)" }}>
                    <th>Name</th>
                    <th>Status</th>
                    <th>Created</th>
                    <th className="text-end">Actions</th>
                  </tr>
                </thead>
                <tbody style={{ fontSize: "0.84rem" }}>
                  {loading ? (
                    <tr><td colSpan={4} className="text-center py-4">Loading...</td></tr>
                  ) : tenants.length === 0 ? (
                    <tr><td colSpan={4} className="text-center py-4">No businesses found.</td></tr>
                  ) : (
                    tenants.map((t) => {
                      const id = String(t.id || "");
                      const status = String(t.status || "active");
                      return (
                        <tr key={id}>
                          <td className="fw-semibold">{String(t.name || id)}</td>
                          <td>
                            <span
                              className="badge rounded-pill"
                              style={{
                                background: status === "active" ? "rgba(16,185,129,0.14)" : "rgba(239,68,68,0.14)",
                                color: status === "active" ? "#059669" : "#dc2626",
                              }}
                            >
                              {status}
                            </span>
                          </td>
                          <td className="small text-secondary">
                            {t.created_at ? new Date(String(t.created_at)).toLocaleDateString() : "—"}
                          </td>
                          <td className="text-end">
                            {status === "active" ? (
                              <button
                                type="button"
                                onClick={async () => {
                                  await platformUsersApi.suspendTenant(id, "Suspended by platform admin");
                                  toast.success("Business suspended");
                                  await loadTenants();
                                }}
                                className="pos-btn-icon px-2 py-1 text-danger d-inline-flex align-items-center gap-1"
                                style={{ fontSize: "0.74rem" }}
                              >
                                <FaPause size={10} /> Suspend
                              </button>
                            ) : (
                              <button
                                type="button"
                                onClick={async () => {
                                  await platformUsersApi.resumeTenant(id);
                                  toast.success("Business resumed");
                                  await loadTenants();
                                }}
                                className="pos-btn-icon px-2 py-1 text-success d-inline-flex align-items-center gap-1"
                                style={{ fontSize: "0.74rem" }}
                              >
                                <FaPlay size={10} /> Resume
                              </button>
                            )}
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>

        <div className="col-12 col-lg-4">
          <form onSubmit={handleCreate} className="pos-surface p-4 d-flex flex-column gap-3">
            <h3 className="h6 fw-bold mb-0 d-flex align-items-center gap-2">
              <FaPlus size={12} style={{ color: "var(--accent)" }} />
              Onboard Business
            </h3>
            <input
              type="text"
              placeholder="Business name *"
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="pos-input px-3 py-2"
            />
            <input
              type="text"
              placeholder="Owner full name *"
              value={ownerName}
              onChange={(e) => setOwnerName(e.target.value)}
              className="pos-input px-3 py-2"
            />
            <input
              type="email"
              placeholder="Owner email *"
              value={ownerEmail}
              onChange={(e) => setOwnerEmail(e.target.value)}
              className="pos-input px-3 py-2"
            />
            <PasswordInput
              placeholder="Owner password (optional — sends invite if blank)"
              value={ownerPassword}
              onChange={(e) => setOwnerPassword(e.target.value)}
            />
            <button type="submit" className="pos-btn-primary py-2">
              Create Business
            </button>
          </form>
        </div>
      </div>
    </div>
  );
}
