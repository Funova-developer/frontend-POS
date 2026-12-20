"use client";

import React from "react";
import { FaLock } from "react-icons/fa";
import { useAuth } from "../../context/AuthContext";

interface PermissionGuardProps {
  anyOf?: string[];
  platformOnly?: boolean;
  children: React.ReactNode;
  onFallback?: () => void;
}

export default function PermissionGuard({
  anyOf,
  platformOnly = false,
  children,
  onFallback,
}: PermissionGuardProps) {
  const { user, canAnywhere } = useAuth();

  const isPlatform = user?.realm === "platform" || Boolean(user?.is_platform_admin);
  const allowed = platformOnly
    ? isPlatform
    : !anyOf || anyOf.length === 0 || anyOf.some((p) => canAnywhere(p));

  if (!allowed) {
    return (
      <div className="pos-surface p-5 text-center my-3">
        <div
          className="rounded-circle d-inline-flex align-items-center justify-content-center mb-3"
          style={{
            width: 52,
            height: 52,
            backgroundColor: "rgba(239, 68, 68, 0.12)",
            color: "#dc2626",
          }}
        >
          <FaLock size={20} />
        </div>
        <h2 className="h5 fw-bold mb-1">Access Restricted</h2>
        <p className="text-secondary small mb-3">
          Your account does not have permission to open this section.
        </p>
        {onFallback && (
          <button
            type="button"
            onClick={onFallback}
            className="pos-btn-primary px-4 py-2 small"
          >
            Go Back
          </button>
        )}
      </div>
    );
  }

  return <>{children}</>;
}
