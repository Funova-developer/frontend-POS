"use client";

import Select from "./ui/Select";
import Modal from "./ui/Modal";
import { useCallback, useEffect, useState } from "react";
import { FaPaperPlane, FaRedo, FaTimes, FaUserPlus } from "react-icons/fa";
import { useAuth } from "../context/AuthContext";
import "../staff.css";
import { useToast } from "../context/ToastContext";
import { orgApi } from "../lib/api/orgApi";
import Button from "./ui/Button";
import FormField from "./ui/FormField";
import StatusChip from "./ui/StatusChip";
import Avatar from "./ui/Avatar";
import ScopePicker from "./ScopePicker";
import { roleDescription } from "../lib/roleText";
import { rolesForSignIn, rolesYouCanGive, scopeChoices } from "../lib/assignable";
import { timeAgo } from "../lib/format";
import { useAction } from "../lib/useAction";
import { Outlet, Property, Role, ScopeType, StaffInvite } from "../lib/api/types";
import { usersApi } from "../lib/api/usersApi";
import { ApiError } from "../lib/apiClient";
import { hasErrors, validateEmail, validateRequired, ValidationErrors } from "../lib/validation";

export default function InvitesView({ inviteSignal = 0 }: { inviteSignal?: number }) {
  const { isAuthenticated } = useAuth();
  const toast = useToast();
  const [invites, setInvites] = useState<StaffInvite[]>([]);
  const [roles, setRoles] = useState<Role[]>([]);
  const [outlets, setOutlets] = useState<Outlet[]>([]);
  const [properties, setProperties] = useState<Property[]>([]);
  const { run } = useAction();
  const [statusFilter, setStatusFilter] = useState<
    "all" | "pending" | "accepted" | "cancelled" | "expired"
  >("all");
  const [loading, setLoading] = useState(false);

  const [showModal, setShowModal] = useState(false);
  // The page header's "Invite by email" button counts up; each new number opens the form once.
  const [seenInvite, setSeenInvite] = useState(inviteSignal);
  if (inviteSignal !== seenInvite) { setSeenInvite(inviteSignal); setShowModal(true); }
  const [email, setEmail] = useState("");
  const [name, setName] = useState("");
  const [roleId, setRoleId] = useState("");
  const [scopeType, setScopeType] = useState<ScopeType>("tenant");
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
      const [res, rolesRes, outletsRes, propsRes] = await Promise.allSettled([
        usersApi.listInvites({
          limit: 25,
          status: statusFilter === "all" ? undefined : statusFilter,
        }),
        orgApi.listRoles(),
        orgApi.listOutlets(),
        orgApi.listProperties(),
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
      if (propsRes.status === "fulfilled") setProperties(propsRes.value);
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
      scopeId: scopeType !== "tenant" && !scopeId ? `Choose a ${scopeType}.` : undefined,
    };
    setFormErrors(errs);
    if (hasErrors(errs)) return;
    await run(
      async () => {
        await usersApi.sendInvite({
          email: email.trim(),
          name: name.trim() || undefined,
          assignment: {
            role_id: roleId.trim(),
            scope_type: scopeType,
            scope_id: scopeType === "tenant" ? null : scopeId,
          },
        });
        setShowModal(false);
        setEmail("");
        setName("");
        setRoleId("");
        setScopeType("tenant");
        setScopeId("");
        setFormErrors({});
        await loadInvites();
      },
      { success: "Invitation sent. The link works for 7 days." }
    );
  };

  // Only what you may give: back-office roles (an invitation is by email), and only the places the server allows for the chosen role.
  const inviteRoles = rolesForSignIn(rolesYouCanGive(roles), "email");
  const choices = scopeChoices(roles.find((r) => r.id === roleId), properties, outlets);

  const INVITE_TONE = { pending: "warning", accepted: "success", cancelled: "neutral", expired: "danger" } as const;
  const INVITE_LABEL = { pending: "Waiting", accepted: "Accepted", cancelled: "Cancelled", expired: "Expired" } as const;

  if (!isAuthenticated) {
    return (
      <div className="pos-surface p-5 text-center">
        <FaUserPlus size={32} style={{ color: "var(--accent)" }} className="mb-3" />
        <h2 className="h5 fw-bold mb-2">Staff Invitations</h2>
        <p className="mb-0" style={{ fontSize: "0.86rem", color: "var(--text-secondary)" }}>
          Sign in to send, resend and manage staff invitations.
        </p>
      </div>
    );
  }

  return (
    <div className="d-flex flex-column gap-3">
      <div className="pos-surface p-3 d-flex flex-wrap align-items-center justify-content-between gap-3">
        <div className="df-seg-group overflow-auto">
          {(["all", "pending", "accepted", "cancelled", "expired"] as const).map((st) => (
            <button
              key={st}
              type="button"
              onClick={() => setStatusFilter(st)}
              className={`df-seg-btn ${statusFilter === st ? "active" : ""}`}
            >
              {st === "all" ? "All" : st === "pending" ? "Waiting" : st.charAt(0).toUpperCase() + st.slice(1)}
            </button>
          ))}
        </div>
      </div>

      <div className="pos-surface p-3 p-md-4">
        <div className="table-responsive">
          <table className="table pos-table sf-table align-middle mb-0" style={{ color: "var(--text-primary)" }}>
            <thead>
              <tr style={{ fontSize: "0.75rem", color: "var(--text-secondary)" }}>
                <th>Person</th>
                <th>Role</th>
                <th>Status</th>
                <th>Sent</th>
                <th className="d-none d-md-table-cell">Link valid until</th>
                <th className="text-end"></th>
              </tr>
            </thead>
            <tbody style={{ fontSize: "0.86rem" }}>
              {loading ? (
                <tr>
                  <td colSpan={6} className="text-center py-5" style={{ color: "var(--text-secondary)" }}>
                    Loading invitations...
                  </td>
                </tr>
              ) : invites.length === 0 ? (
                <tr>
                  <td colSpan={6} className="text-center py-5" style={{ color: "var(--text-secondary)" }}>
                    <div className="fw-semibold mb-1" style={{ color: "var(--text-primary)" }}>No invitations here</div>
                    Use &ldquo;Invite by email&rdquo; to bring a manager or accountant on board.
                  </td>
                </tr>
              ) : (
                invites.map((inv) => (
                  <tr key={inv.id}>
                    <td>
                      <div className="d-flex align-items-center gap-3">
                        <Avatar name={inv.name || inv.email} />
                        <div>
                          <div className="fw-semibold">{inv.name || inv.email}</div>
                          {inv.name && <div style={{ fontSize: "0.76rem", color: "var(--text-secondary)" }}>{inv.email}</div>}
                        </div>
                      </div>
                    </td>
                    <td>{inv.role_name || "-"}</td>
                    <td>
                      <StatusChip tone={INVITE_TONE[inv.status]}>{INVITE_LABEL[inv.status]}</StatusChip>
                    </td>
                    <td style={{ fontSize: "0.8rem", color: "var(--text-secondary)" }}>{inv.created_at ? timeAgo(inv.created_at) : "-"}</td>
                    <td className="d-none d-md-table-cell" style={{ fontSize: "0.8rem", color: "var(--text-secondary)" }}>
                      {inv.status === "pending" && inv.expires_at ? new Date(inv.expires_at).toLocaleDateString("en-IN", { day: "numeric", month: "short" }) : "–"}
                    </td>
                    <td className="text-end">
                      {inv.status === "pending" && (
                        <div className="d-inline-flex gap-2">
                          <Button
                            variant="secondary"
                            size="sm"
                            leftIcon={<FaRedo size={10} />}
                            onClick={() => run(() => usersApi.resendInvite(inv.id), { success: "Invitation sent again." })}
                          >
                            Resend
                          </Button>
                          <Button
                            variant="danger-soft"
                            size="sm"
                            leftIcon={<FaTimes size={10} />}
                            onClick={() => run(() => usersApi.cancelInvite(inv.id), { success: "Invitation cancelled.", onSuccess: loadInvites })}
                          >
                            Cancel
                          </Button>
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

      <Modal
        open={showModal}
        onClose={() => setShowModal(false)}
        title="Invite by email"
        description="They get a secure link and choose their own password."
        icon={<FaPaperPlane size={14} />}
        size="md"
        dirty={Boolean(email || name || roleId)}
        footer={
          <>
            <Button variant="secondary" onClick={() => setShowModal(false)}>
              Cancel
            </Button>
            <Button type="submit" form="invite-form" leftIcon={<FaPaperPlane size={12} />}>
              Send invitation
            </Button>
          </>
        }
      >
        <form id="invite-form" onSubmit={handleSendInvite} noValidate className="d-flex flex-column gap-4">
          <section className="d-flex flex-column gap-3">
            <div className="fv-section-title">Who are you inviting?</div>
            <FormField label="Email" required error={formErrors.email} hint="Use the email they will sign in with.">
              {(p) => <input {...p} type="email" className="fv-input" autoComplete="off" value={email} onChange={(e) => setEmail(e.target.value)} />}
            </FormField>
            <FormField label="Full name" optional error={formErrors.name}>
              {(p) => <input {...p} className="fv-input" autoComplete="off" value={name} onChange={(e) => setName(e.target.value)} />}
            </FormField>
          </section>
          <section className="d-flex flex-column gap-3">
            <div className="fv-section-title">Role and place of work</div>
            <FormField label="Role" required error={formErrors.roleId}>
              {(p) => (
                <Select
                  {...p}
                  value={roleId}
                  onValueChange={(v) => { setRoleId(v); setScopeType("tenant"); setScopeId(""); }}
                  placeholder="Choose a role"
                  options={inviteRoles.map((r) => ({ value: r.id, label: r.name, description: roleDescription(r) }))}
                />
              )}
            </FormField>
            {roleId && <ScopePicker
              label="Where will they work?"
              scopeType={scopeType}
              scopeId={scopeId}
              onChange={(t, id) => {
                setScopeType(t);
                setScopeId(id);
              }}
              properties={choices.properties}
              outlets={choices.outlets}
              allowedTypes={choices.types}
              error={formErrors.scopeId}
            />}
            {!roleId && inviteRoles.length === 0 && (
              <div className="fv-notice">You cannot invite anybody with a role of your own level. Ask an owner.</div>
            )}
          </section>
          <div className="fv-hint">
            The link expires in 7 days. You can resend or cancel it any time from the Invitations tab.
          </div>
        </form>
      </Modal>
    </div>
  );
}
