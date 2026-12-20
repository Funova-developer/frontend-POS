"use client";

import Select from "./ui/Select";
import {
  FaCheck,
  FaExternalLinkAlt,
  FaMoon,
  FaRedo,
  FaServer,
  FaSlidersH,
  FaSun,
} from "react-icons/fa";
import {
  AccentStyle,
  DensityMode,
  RadiusStyle,
  usePreferences,
} from "../context/PreferencesContext";
import { useToast } from "../context/ToastContext";
import { NavPageId } from "../data/navData";
import { API_BASE_URL } from "../lib/apiClient";
import PageHeader from "./PageHeader";

export default function SettingsView() {
  const { prefs, updatePrefs, resetPrefs } = usePreferences();
  const toast = useToast();

  const handleReset = () => {
    resetPrefs();
    toast.success("Preferences restored to defaults.");
  };

  return (
    <div className="d-flex flex-column gap-3">
      <PageHeader
        badge="Workspace Preferences"
        title="Application Settings"
        subtitle="Customize color mode, accent style, table density, corner radius, and sidebar behavior."
        icon={<FaSlidersH size={11} />}
        actions={
          <button
            type="button"
            onClick={handleReset}
            className="pos-btn-icon px-3 py-2 d-inline-flex align-items-center gap-2"
            style={{ fontSize: "0.82rem" }}
          >
            <FaRedo size={11} />
            <span>Reset Defaults</span>
          </button>
        }
      />

      <div className="row g-4">
        {/* Appearance & Layout Options */}
        <div className="col-12 col-lg-7">
          <div className="pos-surface p-4 h-100">
            <h3 className="h6 fw-bold mb-3 d-flex align-items-center gap-2">
              <FaSlidersH size={14} style={{ color: "var(--accent)" }} />
              <span>Display &amp; Layout Controls</span>
            </h3>

            <div className="d-flex flex-column gap-4">
              {/* Light / Dark Mode */}
              <div className="d-flex flex-wrap align-items-center justify-content-between gap-2">
                <div>
                  <div className="fw-semibold" style={{ fontSize: "0.88rem" }}>
                    Color Mode
                  </div>
                  <div style={{ fontSize: "0.76rem", color: "var(--text-secondary)" }}>
                    Switch between Light Forest Cream and Dark Forest Night
                  </div>
                </div>
                <div className="df-seg-group">
                  <button
                    type="button"
                    onClick={() => updatePrefs({ mode: "light" })}
                    className={`df-seg-btn d-inline-flex align-items-center gap-1 ${
                      prefs.mode === "light" ? "active" : ""
                    }`}
                  >
                    <FaSun size={11} /> Light
                  </button>
                  <button
                    type="button"
                    onClick={() => updatePrefs({ mode: "dark" })}
                    className={`df-seg-btn d-inline-flex align-items-center gap-1 ${
                      prefs.mode === "dark" ? "active" : ""
                    }`}
                  >
                    <FaMoon size={11} /> Dark
                  </button>
                </div>
              </div>

              {/* Sidebar State */}
              <div className="d-flex flex-wrap align-items-center justify-content-between gap-2">
                <div>
                  <div className="fw-semibold" style={{ fontSize: "0.88rem" }}>
                    Sidebar Navigation
                  </div>
                  <div style={{ fontSize: "0.76rem", color: "var(--text-secondary)" }}>
                    Expand full labels or collapse into compact icon rail
                  </div>
                </div>
                <div className="df-seg-group">
                  <button
                    type="button"
                    onClick={() => updatePrefs({ sidebarCollapsed: false })}
                    className={`df-seg-btn ${!prefs.sidebarCollapsed ? "active" : ""}`}
                  >
                    Expanded
                  </button>
                  <button
                    type="button"
                    onClick={() => updatePrefs({ sidebarCollapsed: true })}
                    className={`df-seg-btn ${prefs.sidebarCollapsed ? "active" : ""}`}
                  >
                    Collapsed
                  </button>
                </div>
              </div>

              {/* Table Density */}
              <div className="d-flex flex-wrap align-items-center justify-content-between gap-2">
                <div>
                  <div className="fw-semibold" style={{ fontSize: "0.88rem" }}>
                    Table &amp; List Density
                  </div>
                  <div style={{ fontSize: "0.76rem", color: "var(--text-secondary)" }}>
                    Adjust vertical row spacing across Staff, Invites, and Audit tables
                  </div>
                </div>
                <div className="df-seg-group">
                  {(["comfortable", "compact"] as DensityMode[]).map((d) => (
                    <button
                      key={d}
                      type="button"
                      onClick={() => updatePrefs({ density: d })}
                      className={`df-seg-btn text-capitalize ${
                        prefs.density === d ? "active" : ""
                      }`}
                    >
                      {d}
                    </button>
                  ))}
                </div>
              </div>

              {/* Primary Button Highlight */}
              <div className="d-flex flex-wrap align-items-center justify-content-between gap-2">
                <div>
                  <div className="fw-semibold" style={{ fontSize: "0.88rem" }}>
                    Primary Button Highlight
                  </div>
                  <div style={{ fontSize: "0.76rem", color: "var(--text-secondary)" }}>
                    Choose Amber Gold (default) or Emerald Green for primary actions
                  </div>
                </div>
                <div className="df-seg-group">
                  {(
                    [
                      { id: "amber", label: "Amber Gold" },
                      { id: "emerald", label: "Emerald" },
                    ] as { id: AccentStyle; label: string }[]
                  ).map((a) => (
                    <button
                      key={a.id}
                      type="button"
                      onClick={() => updatePrefs({ accentStyle: a.id })}
                      className={`df-seg-btn ${
                        prefs.accentStyle === a.id ? "active" : ""
                      }`}
                    >
                      {a.label}
                    </button>
                  ))}
                </div>
              </div>

              {/* Corner Radius */}
              <div className="d-flex flex-wrap align-items-center justify-content-between gap-2">
                <div>
                  <div className="fw-semibold" style={{ fontSize: "0.88rem" }}>
                    Surface Corner Style
                  </div>
                  <div style={{ fontSize: "0.76rem", color: "var(--text-secondary)" }}>
                    Crisp (12px) or Soft Rounded (18px) cards and modals
                  </div>
                </div>
                <div className="df-seg-group">
                  {(["crisp", "rounded"] as RadiusStyle[]).map((r) => (
                    <button
                      key={r}
                      type="button"
                      onClick={() => updatePrefs({ radiusStyle: r })}
                      className={`df-seg-btn text-capitalize ${
                        prefs.radiusStyle === r ? "active" : ""
                      }`}
                    >
                      {r}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Workspace Defaults & Backend Info */}
        <div className="col-12 col-lg-5 d-flex flex-column gap-4">
          <div className="pos-surface p-4">
            <h3 className="h6 fw-bold mb-3 d-flex align-items-center gap-2">
              <FaCheck size={13} style={{ color: "var(--accent)" }} />
              <span>Workspace Defaults</span>
            </h3>
            <div className="d-flex flex-column gap-3">
              <div>
                <label className="form-label small fw-semibold">
                  Default Landing Page
                </label>
                <Select
                  value={prefs.defaultPage}
                  onChange={(e) => {
                    updatePrefs({ defaultPage: e.target.value as NavPageId });
                    toast.success("Default landing page updated.");
                  }}
                  className="w-100"
                  style={{ fontSize: "0.85rem" }}
                >
                  <option value="dashboard">Dashboard</option>
                  <option value="users">Staff Users</option>
                  <option value="invites">Invites</option>
                  <option value="organization">Organization</option>
                  <option value="devices">POS Devices</option>
                  <option value="security">Security &amp; Audit</option>
                </Select>
              </div>
              <div>
                <label className="form-label small fw-semibold">
                  Default Terminal Device Name
                </label>
                <input
                  type="text"
                  value={prefs.defaultDeviceName}
                  onChange={(e) =>
                    updatePrefs({ defaultDeviceName: e.target.value })
                  }
                  className="pos-input w-100 px-3 py-2"
                  style={{ fontSize: "0.85rem" }}
                />
              </div>
            </div>
          </div>

          <div className="pos-surface p-4">
            <h3 className="h6 fw-bold mb-3 d-flex align-items-center gap-2">
              <FaServer size={14} style={{ color: "var(--accent)" }} />
              <span>Backend API Connection</span>
            </h3>
            <div className="pos-surface-muted p-3 mb-3" style={{ fontSize: "0.82rem" }}>
              <div className="fw-semibold mb-1">Identity Gateway Base URL</div>
              <code className="d-block text-break">{API_BASE_URL}</code>
            </div>
            <a
              href="http://localhost:4000/docs"
              target="_blank"
              rel="noopener noreferrer"
              className="pos-btn-primary d-inline-flex align-items-center gap-2 px-3 py-2 text-decoration-none"
              style={{ fontSize: "0.8rem" }}
            >
              <span>Open Swagger UI</span>
              <FaExternalLinkAlt size={11} />
            </a>
          </div>
        </div>
      </div>
    </div>
  );
}
