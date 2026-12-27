"use client";

import type { ReactNode } from "react";
import { FaCheckCircle } from "react-icons/fa";
import { BRAND_NAME, BRAND_TAGLINE } from "../lib/brand";
import { PosTerminalIllustration } from "./PosIllustrations";
import BrandMark from "./ui/BrandMark";

const POINTS = [
  "Staff, roles and outlets with proper limits",
  "Two-step verification you can require for anyone",
  "Counter billing that keeps working when the internet drops",
];

/**
 * The frame of every page you see before signing in (sign in, forgot password, invitation, e-mail confirmation).
 * It uses the WHOLE window: a brand panel on the left that is as tall as the screen, the form on the right, centred in
 * the rest of the width. On a phone only the form remains, with the logo on top.
 */
export default function AuthShell({ children, width = 420 }: { children: ReactNode; width?: number }) {
  return (
    <div
      className="d-flex min-vh-100 w-100"
      style={
        {
          background: "var(--bg-body)",
          "--accent": "#104e3b",
          "--accent-hover": "#0b3a2c",
          "--accent-soft": "rgba(16, 78, 59, 0.1)",
          "--btn-primary-bg": "#104e3b",
          "--btn-primary-hover": "#0b3a2c",
          "--btn-primary-text": "#ffffff",
          "--hero-gradient": "linear-gradient(150deg, #06241b 0%, #0b3a2c 48%, #16795a 100%)",
        } as React.CSSProperties
      }
    >
      <aside
        className="d-none d-lg-flex flex-column justify-content-between position-relative overflow-hidden text-white"
        style={{
          flex: "0 0 44%",
          maxWidth: '100%',
          padding: "48px 56px",
          background: "var(--hero-gradient)",
        }}
      >
        <div
          aria-hidden
          className="position-absolute"
          style={{ right: -140, top: -140, width: 420, height: 420, borderRadius: "50%", background: "rgba(255,255,255,0.05)" }}
        />
        <div
          aria-hidden
          className="position-absolute"
          style={{ left: -120, bottom: -160, width: 380, height: 380, borderRadius: "50%", background: "rgba(52,211,153,0.08)" }}
        />
        <div className="position-relative d-flex align-items-center gap-3">
          <BrandMark size={40} rounded={12} />
          <div>
            <div className="fw-bold" style={{ fontSize: "1.2rem", lineHeight: 1.1 }}>{BRAND_NAME}</div>
            <div style={{ fontSize: "0.76rem", color: "rgba(255,255,255,0.7)" }}>{BRAND_TAGLINE}</div>
          </div>
        </div>

        <div className="position-relative">
          <h2 className="fw-bold mb-3" style={{ fontSize: "2rem", lineHeight: 1.2, letterSpacing: "-0.01em" }}>
            Run every counter,<br />outlet and team from one place.
          </h2>
          <p className="mb-4" style={{ maxWidth: 440, color: "rgba(255,255,255,0.78)", lineHeight: 1.65 }}>
            The back office for restaurants, hotels and camps: who can do what, where, and what happened.
          </p>
          <ul className="list-unstyled d-flex flex-column gap-2 mb-0">
            {POINTS.map((p) => (
              <li key={p} className="d-flex align-items-start gap-2" style={{ fontSize: "0.92rem", color: "rgba(255,255,255,0.9)" }}>
                <FaCheckCircle size={14} className="mt-1 flex-shrink-0" style={{ color: "#34d399" }} />
                <span>{p}</span>
              </li>
            ))}
          </ul>
        </div>

        <div className="position-relative d-flex align-items-end justify-content-between">
          <span style={{ fontSize: "0.76rem", color: "rgba(255,255,255,0.6)" }}>© {BRAND_NAME}</span>
          <div style={{ opacity: 0.95 }}><PosTerminalIllustration size={120} /></div>
        </div>
      </aside>

      <main className="flex-grow-1 d-flex flex-column align-items-center justify-content-center px-3 px-sm-4 py-3 py-lg-4" style={{ minWidth: 0 }}>
        <div className="w-100" style={{ maxWidth: width }}>
          <div className="d-flex d-lg-none align-items-center gap-2 mb-4">
            <BrandMark size={34} rounded={10} />
            <span className="fw-bold fs-5">{BRAND_NAME}</span>
          </div>
          {children}
        </div>
      </main>
    </div>
  );
}
