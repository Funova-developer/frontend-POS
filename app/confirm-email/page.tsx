"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import React, { Suspense, useEffect, useState } from "react";
import {
  FaArrowLeft,
  FaCheckCircle,
  FaEnvelope,
  FaExclamationTriangle,
} from "react-icons/fa";
import AuthShell from "../components/AuthShell";
import { useAuth } from "../context/AuthContext";
import { authApi } from "../lib/api/authApi";
import { ApiError } from "../lib/apiClient";

function ConfirmEmailContent() {
  const searchParams = useSearchParams();
  const { refreshUser } = useAuth();

  const [status, setStatus] = useState<"loading" | "success" | "error" | "manual">("loading");
  const [message, setMessage] = useState("");
  const [confirmedEmail, setConfirmedEmail] = useState("");

  const confirmToken = async (tok: string) => {
    setStatus("loading");
    setMessage("");
    try {
      const res = await authApi.confirmEmailChange(tok.trim());
      setConfirmedEmail(res.email || "");
      setStatus("success");
      try { await refreshUser(); } catch { /* not signed in on this device: nothing to refresh */ }
    } catch (err) {
      setStatus("error");
      setMessage(
        err instanceof ApiError
          ? err.message
          : "This confirmation link is invalid or has expired."
      );
    }
  };

  useEffect(() => {
    const t = searchParams.get("token");
    if (t) {
      if (typeof window !== "undefined") {
        window.history.replaceState({}, "", "/confirm-email");
      }
      const id = setTimeout(() => {
        void confirmToken(t);
      }, 0);
      return () => clearTimeout(id);
    } else {
      const id = setTimeout(() => setStatus("manual"), 0);
      return () => clearTimeout(id);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [searchParams]);

  return (
    <AuthShell width={420}>
        {status === "loading" && (
          <div className="text-center py-4">
            <div className="fv-spinner mx-auto mb-3" role="status" aria-label="Working" />
            <div className="fw-semibold">Confirming your new email address…</div>
            <div className="small mt-1" style={{ color: "var(--text-secondary)" }}>This takes a moment.</div>
          </div>
        )}

        {status === "success" && (
          <div className="text-center py-3">
            <div
              className="rounded-circle d-inline-flex align-items-center justify-content-center mb-3"
              style={{
                width: 56,
                height: 56,
                backgroundColor: "rgba(16, 185, 129, 0.14)",
                color: "#059669",
              }}
            >
              <FaCheckCircle size={26} />
            </div>
            <h1 className="h4 fw-bold mb-2">Email Address Updated</h1>
            <p className="text-secondary small mb-4">
              {confirmedEmail
                ? `Your sign-in email is now ${confirmedEmail}.`
                : "Your email change has been confirmed."}
            </p>
            <Link href="/" className="pos-btn-primary d-inline-block px-4 py-2 text-decoration-none">
              Continue to Funova
            </Link>
          </div>
        )}

        {status === "error" && (
          <div className="text-center py-3">
            <div
              className="rounded-circle d-inline-flex align-items-center justify-content-center mb-3"
              style={{
                width: 56,
                height: 56,
                backgroundColor: "rgba(239, 68, 68, 0.14)",
                color: "#dc2626",
              }}
            >
              <FaExclamationTriangle size={24} />
            </div>
            <h1 className="h4 fw-bold mb-2">Confirmation Failed</h1>
            <p className="text-secondary small mb-4">{message}</p>
            <Link
              href="/login"
              className="pos-btn-icon d-inline-flex align-items-center gap-2 px-4 py-2 text-decoration-none"
            >
              <FaArrowLeft size={12} />
              Return to Sign In
            </Link>
          </div>
        )}

        {status === "manual" && (
          <div className="text-center py-3">
            <div className="rounded-circle d-inline-flex align-items-center justify-content-center mb-3" style={{ width: 56, height: 56, backgroundColor: "rgba(245, 158, 11, 0.16)", color: "#b45309" }}>
              <FaEnvelope size={22} />
            </div>
            <h1 className="h4 fw-bold mb-2">Open the link from your email</h1>
            <p className="text-secondary small mb-4">
              This page opens from the button in the email we sent to confirm your new address. Open that email and tap the button again.
            </p>
            <Link href="/login" className="pos-btn-icon d-inline-flex align-items-center gap-2 px-4 py-2 text-decoration-none">
              <FaArrowLeft size={12} />
              Back to Sign In
            </Link>
          </div>
        )}
    </AuthShell>
  );
}

export default function ConfirmEmailPage() {
  return (
    <Suspense
      fallback={
        <div className="min-vh-100 d-flex align-items-center justify-content-center">
          <div className="fv-spinner" role="status" aria-label="Loading" />
        </div>
      }
    >
      <ConfirmEmailContent />
    </Suspense>
  );
}
