"use client";

import { FaCheck, FaExternalLinkAlt, FaMoon, FaSun } from "react-icons/fa";
import { useTheme } from "../context/ThemeContext";
import { QUICK_PRESETS, THEME_PALETTES } from "../data/themes";
import { API_BASE_URL } from "../lib/apiClient";

export default function SettingsView() {
  const { mode, palette, setMode, setPalette, applyPreset } = useTheme();

  return (
    <div className="row g-4">
      <div className="col-12 col-xl-8">
        <div className="pos-surface p-4">
          <div className="d-flex flex-wrap align-items-center justify-content-between gap-2 mb-3">
            <div>
              <h2 className="h6 fw-bold mb-1">60-30-10 Theme Experiment Studio</h2>
              <div style={{ fontSize: "0.78rem", color: "var(--text-secondary)" }}>
                Preview all reference themes and light/dark combinations live
              </div>
            </div>
            <div className="d-flex gap-2">
              <button
                type="button"
                onClick={() => setMode("light")}
                className={`pos-pill d-flex align-items-center gap-1 ${
                  mode === "light" ? "active" : ""
                }`}
              >
                <FaSun size={12} />
                <span>Light</span>
              </button>
              <button
                type="button"
                onClick={() => setMode("dark")}
                className={`pos-pill d-flex align-items-center gap-1 ${
                  mode === "dark" ? "active" : ""
                }`}
              >
                <FaMoon size={12} />
                <span>Dark</span>
              </button>
            </div>
          </div>

          <div className="row row-cols-1 row-cols-md-2 g-3 mb-4">
            {THEME_PALETTES.map((option) => {
              const s = mode === "light" ? option.lightSwatches : option.darkSwatches;
              const selected = palette === option.id;
              return (
                <div key={option.id} className="col">
                  <button
                    type="button"
                    onClick={() => setPalette(option.id)}
                    className="w-100 text-start p-3 rounded-3 theme-transition"
                    style={{
                      background: selected ? "var(--accent-soft)" : "var(--bg-surface-muted)",
                      border: selected
                        ? "1px solid var(--accent)"
                        : "1px solid var(--border-color)",
                      color: "var(--text-primary)",
                      cursor: "pointer",
                    }}
                  >
                    <div className="d-flex align-items-center justify-content-between mb-2">
                      <span className="fw-bold" style={{ fontSize: "0.88rem" }}>
                        {option.label} · {mode === "light" ? option.lightName : option.darkName}
                      </span>
                      {selected && <FaCheck size={12} style={{ color: "var(--accent)" }} />}
                    </div>
                    <div
                      className="mb-2"
                      style={{ fontSize: "0.74rem", color: "var(--text-secondary)" }}
                    >
                      {option.description} · Font: {option.fontLabel}
                    </div>
                    <div className="d-flex gap-2">
                      {[s.bg, s.surface, s.accent, s.text].map((hex, i) => (
                        <span
                          key={i}
                          className="rounded-2 border"
                          style={{
                            width: 24,
                            height: 16,
                            background: hex,
                            borderColor: "var(--border-color)",
                          }}
                          title={hex}
                        />
                      ))}
                    </div>
                  </button>
                </div>
              );
            })}
          </div>

          <div
            className="fw-semibold mb-2"
            style={{ fontSize: "0.78rem", color: "var(--text-secondary)" }}
          >
            8 Reference Presets (1-Click Switch)
          </div>
          <div className="d-flex flex-wrap gap-2">
            {QUICK_PRESETS.map((preset) => {
              const active = mode === preset.mode && palette === preset.palette;
              return (
                <button
                  key={preset.id}
                  type="button"
                  onClick={() => applyPreset(preset.mode, preset.palette)}
                  className={`pos-pill ${active ? "active" : ""}`}
                >
                  {preset.name} · {preset.tag}
                </button>
              );
            })}
          </div>
        </div>
      </div>

      <div className="col-12 col-xl-4">
        <div className="pos-surface p-4">
          <h2 className="h6 fw-bold mb-3">Backend API Connection</h2>
          <div className="d-flex flex-column gap-3" style={{ fontSize: "0.84rem" }}>
            <div>
              <div className="fw-semibold mb-1">Identity Gateway Base URL</div>
              <code className="d-block pos-surface-muted p-2 text-break">{API_BASE_URL}</code>
            </div>
            <div>
              <div className="fw-semibold mb-1">Swagger Documentation</div>
              <a
                href="http://localhost:4000/docs"
                target="_blank"
                rel="noopener noreferrer"
                className="pos-btn-icon d-inline-flex align-items-center gap-2 px-3 py-2 text-decoration-none"
              >
                <span>Open Swagger UI</span>
                <FaExternalLinkAlt size={11} />
              </a>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
