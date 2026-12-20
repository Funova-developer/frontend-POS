"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import React, { Suspense, useEffect, useState } from "react";
import {
  FaArrowLeft,
  FaCheckCircle,
  FaEnvelope,
  FaExclamationTriangle,
  FaUtensils,
} from "react-icons/fa";
import { useAuth } from "../context/AuthContext";
import { authApi } from "../lib/api/authApi";
import { ApiError } from "../lib/apiClient";

function ConfirmEmailContent() {
  const searchParams = useSearchParams();
  const { refreshUser } = useAuth();

  const [status, setStatus] = useState<"loading" | "success" | "error" | "manual">("loading");
  const [message, setMessage] = useState("");
  const [confirmedEmail, setConfirmedEmail] = useState("");
  const [manualToken, setManualToken] = useState("");

  const confirmToken = async (tok: string) => {
    setStatus("loading");
    setMessage("");
    try {
      const res = await authApi.confirmEmailChange(tok.trim());
      setConfirmedEmail(res.email || "");
      setStatus("success");
      await refreshUser();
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
    <div
      className="min-vh-100 d-flex align-items-center justify-content-center p-3 p-md-4"
      style={{ backgroundColor: "var(--bg-body)" }}
    >
      <div className="pos-card p-4 p-md-5 w-100" style={{ maxWidth: 460, borderRadius: 20 }}>
        <div className="d-flex align-items-center gap-2 mb-4">
          <div
            className="rounded-3 d-flex align-items-center justify-content-center text-white"
            style={{ width: 40, height: 40, background: "var(--brand-gradient)" }}
          >
            <FaUtensils size={16} />
          </div>
          <div className="fw-bold" style={{ fontSize: "1.05rem", color: "var(--text-primary)" }}>
            DineFlow
          </div>
        </div>

        {status === "loading" && (
          <div className="text-center py-4">
            <div className="spinner-border text-primary mb-3" role="status" />
            <div className="fw-semibold">Confirming your new email address...</div>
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
              Continue to DineFlow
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
          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (manualToken.trim()) void confirmToken(manualToken);
            }}
            className="d-flex flex-column gap-3"
          >
            <div className="d-flex align-items-center gap-2">
              <FaEnvelope size={14} style={{ color: "var(--accent)" }} />
              <span className="small fw-semibold text-uppercase" style={{ color: "var(--accent)" }}>
                Confirm Email Change
              </span>
            </div>
            <h1 className="h4 fw-bold mb-0">Enter Confirmation Token</h1>
            <p className="small text-secondary mb-0">
              Paste the verification token from your email link below.
            </p>
            <input
              type="text"
              className="form-control"
              placeholder="Confirmation token"
              value={manualToken}
              onChange={(e) => setManualToken(e.target.value)}
            />
            <button
              type="submit"
              disabled={!manualToken.trim()}
              className="pos-btn-primary w-100 py-2 fw-semibold"
            >
              Confirm Email
            </button>
            <div className="text-center mt-2">
              <Link
                href="/login"
                className="text-decoration-none small"
                style={{ color: "var(--accent)" }}
              >
                Back to Sign In
              </Link>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}

export default function ConfirmEmailPage() {
  return (
    <Suspense
      fallback={
        <div className="min-vh-100 d-flex align-items-center justify-content-center">
          <div className="spinner-border text-primary" role="status" />
        </div>
      }
    >
      <ConfirmEmailContent />
    </Suspense>
  );
}
