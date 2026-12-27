"use client";

import Select from "./Select";
import React from "react";
import { FaExclamationTriangle, FaInbox, FaSyncAlt } from "react-icons/fa";

export function LoadingState({ label = "Loading..." }: { label?: string }) {
  return (
    <div
      className="d-flex align-items-center justify-content-center gap-2 py-5"
      style={{ fontSize: "0.88rem", color: "var(--text-secondary)" }}
    >
      <span className="spinner-border spinner-border-sm" role="status" aria-hidden="true" />
      <span>{label}</span>
    </div>
  );
}

export function EmptyState({
  title = "Nothing here yet",
  description,
  action,
}: {
  title?: string;
  description?: string;
  action?: React.ReactNode;
}) {
  return (
    <div className="text-center py-5 px-3">
      <div
        className="rounded-circle d-inline-flex align-items-center justify-content-center mb-3"
        style={{
          width: 48,
          height: 48,
          backgroundColor: "var(--bg-surface-muted)",
          color: "var(--text-secondary)",
        }}
      >
        <FaInbox size={18} />
      </div>
      <h6 className="fw-bold mb-1">{title}</h6>
      {description && (
        <p className="mb-3" style={{ fontSize: "0.84rem", color: "var(--text-secondary)" }}>
          {description}
        </p>
      )}
      {action}
    </div>
  );
}

export function ErrorState({
  message,
  onRetry,
}: {
  message: string;
  onRetry?: () => void;
}) {
  return (
    <div className="pos-surface-muted p-4 text-center my-2">
      <div className="d-inline-flex align-items-center gap-2 text-danger fw-semibold mb-2" style={{ fontSize: "0.88rem" }}>
        <FaExclamationTriangle size={14} />
        <span>{message}</span>
      </div>
      {onRetry && (
        <div>
          <button
            type="button"
            onClick={onRetry}
            className="pos-btn-icon px-3 py-1 d-inline-flex align-items-center gap-2"
            style={{ fontSize: "0.8rem" }}
          >
            <FaSyncAlt size={11} />
            <span>Retry</span>
          </button>
        </div>
      )}
    </div>
  );
}

export function PagedControls({
  page,
  pages,
  total,
  limit,
  onPageChange,
  onLimitChange,
}: {
  page: number;
  pages: number;
  total: number;
  limit: number;
  onPageChange: (nextPage: number) => void;
  onLimitChange?: (nextLimit: number) => void;
}) {
  const safePages = Math.max(1, pages || 1);
  if (total <= 10 && safePages <= 1) return null;
  return (
    <div
      className="d-flex flex-wrap align-items-center justify-content-between gap-2 pt-3 mt-3 border-top"
      style={{ borderColor: "var(--border-color)", fontSize: "0.8rem" }}
    >
      <div style={{ color: "var(--text-secondary)" }}>
        Page <strong>{page}</strong> of <strong>{safePages}</strong> · Total <strong>{total}</strong>
      </div>
      <div className="d-flex align-items-center gap-2">
        {onLimitChange && (
          <Select size="sm"
            value={String(limit)}
            onChange={(e) => onLimitChange(Number(e.target.value))}
            style={{ fontSize: "0.78rem", width: 120 }}
            aria-label="Rows per page"
          >
            {[10, 20, 50, 100].map((n) => (
              <option key={n} value={n}>
                {n} / page
              </option>
            ))}
          </Select>
        )}
        <button
          type="button"
          disabled={page <= 1}
          onClick={() => onPageChange(page - 1)}
          className="pos-btn-icon px-3 py-1"
        >
          Previous
        </button>
        <button
          type="button"
          disabled={page >= safePages}
          onClick={() => onPageChange(page + 1)}
          className="pos-btn-icon px-3 py-1"
        >
          Next
        </button>
      </div>
    </div>
  );
}
