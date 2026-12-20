"use client";

import React from "react";

interface PageHeaderProps {
  badge: string;
  title: string;
  subtitle: string;
  icon?: React.ReactNode;
  actions?: React.ReactNode;
}

export default function PageHeader({
  badge,
  title,
  subtitle,
  icon,
  actions,
}: PageHeaderProps) {
  return (
    <div className="pos-surface p-3 p-md-4 mb-3">
      <div className="d-flex flex-wrap align-items-center justify-content-between gap-3">
        <div>
          <div className="d-flex align-items-center gap-2 mb-2">
            <span
              className="d-inline-flex align-items-center gap-2 px-2 py-1 rounded-pill fw-semibold text-uppercase"
              style={{
                backgroundColor: "var(--accent-soft)",
                color: "var(--accent)",
                fontSize: "0.7rem",
                letterSpacing: "0.05em",
              }}
            >
              {icon}
              <span>{badge}</span>
            </span>
          </div>
          <h3 className="fw-bold mb-1" style={{ letterSpacing: "-0.02em", fontSize: "1.35rem" }}>
            {title}
          </h3>
          <p className="mb-0" style={{ fontSize: "0.85rem", color: "var(--text-secondary)" }}>
            {subtitle}
          </p>
        </div>

        {actions && (
          <div className="d-flex flex-wrap align-items-center gap-2">
            {actions}
          </div>
        )}
      </div>
    </div>
  );
}
