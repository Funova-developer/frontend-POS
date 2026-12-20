"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import React, { Suspense, useEffect, useState } from "react";
import { FaArrowLeft, FaUserPlus } from "react-icons/fa";
import AuthShell from "../components/AuthShell";
import PasswordInput from "../components/PasswordInput";
import { useAuth } from "../context/AuthContext";
import { useToast } from "../context/ToastContext";
import { authApi } from "../lib/api/authApi";
import { ApiError, extractFieldErrors } from "../lib/apiClient";
import { validatePassword } from "../lib/validation";

interface InvitePreview {
  email: string;
  name?: string | null;
  tenant_name?: string;
  role_name?: string;
  scope_type?: string;
  scope_name?: string | null;
  expires_at?: string;
  inviter_name?: string | null;
}

function AcceptInviteContent() {
  const searchParams = useSearchParams();
  const router = useRouter();
  const { refreshUser } = useAuth();
  const toast = useToast();

  const [token, setToken] = useState("");
  const [lookingUp, setLookingUp] = useState(false);
  const [inviteInfo, setInviteInfo] = useState<InvitePreview | null>(null);
  const [lookupError, setLookupError] = useState("");

  const [name, setName] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [submitError, setSubmitError] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const performLookup = async (rawToken: string) => {
    if (!rawToken.trim()) return;
    setLookingUp(true);
    setLookupError("");
    try {
      const info = await authApi.lookupInvite(rawToken.trim());
      setInviteInfo(info);
      if (info.name) setName(info.name);
    } catch (err) {
      setInviteInfo(null);
      setLookupError(
        err instanceof ApiError
          ? err.message
          : "This invitation link is invalid, expired, or already used."
      );
    } finally {
      setLookingUp(false);
    }
  };

  useEffect(() => {
    const t = searchParams.get("token");
    if (!t) return;
    if (typeof window !== "undefined") {
      window.history.replaceState({}, "", "/accept-invite");
    }
    const id = setTimeout(() => {
      setToken(t);
      void performLookup(t);
    }, 0);
    return () => clearTimeout(id);
  }, [searchParams]);

  const handleAccept = async (e: React.FormEvent) => {
    e.preventDefault();
    const errs: Record<string, string> = {};
    if (!token.trim()) errs.token = "Invitation token is required.";
    const pwErr = validatePassword(password);
    if (pwErr) errs.password = pwErr;
    if (password !== confirmPassword) errs.confirm_password = "Passwords do not match.";
    setFieldErrors(errs);
    setSubmitError("");
    if (Object.keys(errs).length > 0) return;

    setSubmitting(true);
    try {
      await authApi.acceptInvite({
        token: token.trim(),
        password,
        name: name.trim() || undefined,
      });
      toast.success("Account activated", "Welcome to Funova!");
      await refreshUser();
      router.push("/");
    } catch (err) {
      if (err instanceof ApiError) {
        const { fieldErrors: mapped } = extractFieldErrors(err.details);
        const clean: Record<string, string> = {};
        for (const [k, v] of Object.entries(mapped)) {
          if (v) clean[k] = v;
        }
        if (Object.keys(clean).length > 0) setFieldErrors(clean);
        setSubmitError(err.message);
      } else {
        setSubmitError("Could not accept invitation. Please try again.");
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <AuthShell width={460}>
        <div className="d-flex align-items-center gap-2 mb-2">
          <FaUserPlus size={14} style={{ color: "var(--accent)" }} />
          <span className="small fw-semibold text-uppercase" style={{ color: "var(--accent)" }}>
            Staff Invitation
          </span>
        </div>

        <h1 className="h4 fw-bold mb-1">Join your team</h1>
        <p className="small mb-4" style={{ color: "var(--text-secondary)" }}>
          Review your role assignment and set a password to activate your account.
        </p>

        {lookingUp && (
          <div className="d-flex align-items-center gap-2 py-3 text-secondary small">
            <div className="spinner-border spinner-border-sm" role="status" />
            Checking invitation details...
          </div>
        )}

        {lookupError && (
          <div className="alert alert-danger py-2 px-3 small mb-3" role="alert">
            {lookupError}
          </div>
        )}

        {inviteInfo && (
          <div className="fv-invite-card mb-4">
            <div className="d-flex align-items-center gap-3 mb-3">
              <div className="fv-invite-logo" aria-hidden>{(inviteInfo.tenant_name || "F").trim().charAt(0).toUpperCase()}</div>
              <div style={{ minWidth: 0 }}>
                <div className="fw-bold text-truncate" style={{ fontSize: "1.05rem" }}>{inviteInfo.tenant_name || "Your workspace"}</div>
                <div className="small text-secondary">
                  {inviteInfo.inviter_name ? `${inviteInfo.inviter_name} invited you` : "You have been invited"}
                </div>
              </div>
            </div>
            <dl className="fv-invite-facts mb-0">
              <div><dt>Your email</dt><dd>{inviteInfo.email}</dd></div>
              {inviteInfo.role_name && (
                <div><dt>Your role</dt><dd>{inviteInfo.role_name}{inviteInfo.scope_name ? ` · ${inviteInfo.scope_name}` : ""}</dd></div>
              )}
              {inviteInfo.expires_at && (
                <div><dt>Valid until</dt><dd>{new Date(inviteInfo.expires_at).toLocaleDateString(undefined, { day: "numeric", month: "short", year: "numeric" })}</dd></div>
              )}
            </dl>
          </div>
        )}

        {submitError && (
          <div className="alert alert-danger py-2 px-3 small mb-3" role="alert">
            {submitError}
          </div>
        )}

        <form onSubmit={handleAccept} className="d-flex flex-column gap-3" noValidate>
          {!inviteInfo && (
            <div>
              <label className="form-label small fw-semibold">
                Invitation Token <span className="text-danger">*</span>
              </label>
              <div className="input-group">
                <input
                  type="text"
                  className={`form-control ${fieldErrors.token ? "is-invalid" : ""}`}
                  placeholder="Paste invite token"
                  value={token}
                  onChange={(e) => {
                    setToken(e.target.value);
                    setFieldErrors((p) => ({ ...p, token: "" }));
                  }}
                />
                <button
                  type="button"
                  onClick={() => void performLookup(token)}
                  disabled={!token.trim() || lookingUp}
                  className="btn btn-outline-secondary btn-sm"
                >
                  Verify
                </button>
              </div>
              {fieldErrors.token && (
                <div className="invalid-feedback d-block small">{fieldErrors.token}</div>
              )}
            </div>
          )}

          <div>
            <label className="form-label small fw-semibold">Your Name</label>
            <input
              type="text"
              className="form-control"
              placeholder="Full name"
              value={name}
              onChange={(e) => setName(e.target.value)}
            />
          </div>

          <div>
            <label className="form-label small fw-semibold">
              Create Password <span className="text-danger">*</span>
            </label>
            <PasswordInput
              value={password}
              onChange={(e) => {
                setPassword(e.target.value);
                setFieldErrors((p) => ({ ...p, password: "" }));
              }}
              placeholder="8–64 characters"
              isInvalid={Boolean(fieldErrors.password)}
            />
            {fieldErrors.password && (
              <div className="invalid-feedback d-block small mt-1">{fieldErrors.password}</div>
            )}
          </div>

          <div>
            <label className="form-label small fw-semibold">
              Confirm Password <span className="text-danger">*</span>
            </label>
            <PasswordInput
              value={confirmPassword}
              onChange={(e) => {
                setConfirmPassword(e.target.value);
                setFieldErrors((p) => ({ ...p, confirm_password: "" }));
              }}
              placeholder="Re-enter password"
              isInvalid={Boolean(fieldErrors.confirm_password)}
            />
            {fieldErrors.confirm_password && (
              <div className="invalid-feedback d-block small mt-1">
                {fieldErrors.confirm_password}
              </div>
            )}
          </div>

          <button
            type="submit"
            disabled={submitting || !token.trim()}
            className="pos-btn-primary w-100 py-2 mt-1 fw-semibold"
          >
            {submitting ? "Activating account..." : "Accept Invite & Sign In"}
          </button>
        </form>

        <div className="mt-4 text-center">
          <Link
            href="/login"
            className="text-decoration-none small d-inline-flex align-items-center gap-1"
            style={{ color: "var(--accent)" }}
          >
            <FaArrowLeft size={11} />
            Back to Sign In
          </Link>
        </div>
    </AuthShell>
  );
}

export default function AcceptInvitePage() {
  return (
    <Suspense
      fallback={
        <div className="min-vh-100 d-flex align-items-center justify-content-center">
          <div className="spinner-border text-primary" role="status" />
        </div>
      }
    >
      <AcceptInviteContent />
    </Suspense>
  );
}
