"use client";

import React from "react";

interface PageHeaderProps {
  badge: string;
  title: string;
  subtitle: string;
  icon?: React.ReactNode;
  actions?: React.ReactNode;
  variant?: "default" | "hero";
  illustration?: React.ReactNode;
}

export default function PageHeader({
  badge,
  title,
  subtitle,
  icon,
  actions,
  variant = "default",
  illustration,
}: PageHeaderProps) {
  if (variant === "hero") {
    return (
      <div className="fv-hero-banner position-relative overflow-hidden p-3 p-md-4 mb-2">
        <svg
          aria-hidden="true"
          viewBox="0 0 600 180"
          preserveAspectRatio="none"
          className="position-absolute top-0 end-0 h-100"
          style={{ width: "65%", pointerEvents: "none", opacity: 0.45, color: "var(--accent)" }}
        >
          <path
            d="M120,0 C210,75 290,25 420,95 C500,138 550,120 600,150 L600,0 Z"
            fill="currentColor"
            fillOpacity="0.12"
          />
          <path
            d="M240,180 C340,95 430,145 600,55 L600,180 Z"
            fill="currentColor"
            fillOpacity="0.08"
          />
        </svg>

        <div className="position-relative d-flex flex-wrap align-items-center justify-content-between gap-3">
          <div className="d-flex align-items-center gap-3 gap-md-4">
            {illustration && (
              <div className="d-none d-sm-flex flex-shrink-0">
                {illustration}
              </div>
            )}
            <div>
              <div className="d-flex align-items-center gap-2 mb-2">
                <span
                  className="d-inline-flex align-items-center gap-2 px-2 py-1 rounded-pill fw-semibold"
                  style={{
                    backgroundColor: "var(--accent-soft)",
                    color: "var(--accent)",
                    fontSize: "0.72rem",
                  }}
                >
                  {icon}
                  <span>{badge}</span>
                </span>
              </div>
              <h3 className="fw-bold mb-1" style={{ letterSpacing: "-0.02em", fontSize: "1.45rem" }}>
                {title}
              </h3>
              <p className="mb-0" style={{ fontSize: "0.86rem", color: "var(--text-secondary)" }}>
                {subtitle}
              </p>
            </div>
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
