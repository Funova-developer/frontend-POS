"use client";

import { useMemo, useState } from "react";
import { FaMoon, FaSun } from "react-icons/fa";
import type { CustomThemeInput, PlatformTheme } from "../../lib/api/themeApi";
import { isHex } from "../../lib/theme/color";
import type { Finish, Mode } from "../../lib/theme/catalog";
import { buildCustomDef } from "../../lib/theme/custom";
import Button from "../ui/Button";
import Modal from "../ui/Modal";
import ThemePreview from "./ThemePreview";

const LOOKS: { name: string; sidebar: string; accent: string; highlight: string }[] = [
  { name: "Holi", sidebar: "#4A1D6B", accent: "#D6247A", highlight: "#F7B500" },
  { name: "Diwali", sidebar: "#2B1450", accent: "#C2570C", highlight: "#FFC93C" },
  { name: "Eid", sidebar: "#0B3B35", accent: "#0F766E", highlight: "#E8CF8A" },
  { name: "Christmas", sidebar: "#10301F", accent: "#B42318", highlight: "#F4D35E" },
  { name: "Independence Day", sidebar: "#1B2A4A", accent: "#E8590C", highlight: "#4CC38A" },
];

const today = () => new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Kolkata" });

function ColourField({ label, hint, value, onChange }: { label: string; hint: string; value: string; onChange: (v: string) => void }) {
  const bad = !isHex(value);
  return (
    <div>
      <label className="form-label small fw-semibold mb-1">{label}</label>
      <div className="d-flex gap-2">
        <input type="color" aria-label={`${label} colour picker`} value={isHex(value) ? value : "#000000"} onChange={(e) => onChange(e.target.value.toUpperCase())} style={{ width: 44, height: 38, padding: 0, border: "1px solid var(--border-color)", borderRadius: 8, background: "none" }} />
        <input className={`form-control form-control-sm ${bad ? "is-invalid" : ""}`} value={value} maxLength={7} onChange={(e) => onChange(e.target.value.startsWith("#") ? e.target.value : `#${e.target.value}`)} aria-label={`${label} colour code`} />
      </div>
      <div style={{ fontSize: "0.72rem", color: "var(--text-secondary)" }} className="mt-1">{hint}</div>
    </div>
  );
}

/** Make or change a theme (for example a festival look). Only three colours are needed: the app keeps the text readable by itself. */
export default function ThemeBuilderModal({
  open, existing, busy, error, onClose, onSave, fontId,
}: {
  open: boolean;
  existing: PlatformTheme | null;
  busy: boolean;
  error: string | null;
  onClose: () => void;
  onSave: (b: CustomThemeInput) => void;
  fontId: string;
}) {
  const d = existing?.def;
  const [name, setName] = useState(existing?.name ?? "");
  const [blurb, setBlurb] = useState(existing?.blurb ?? "");
  const [sidebar, setSidebar] = useState(d?.sidebar ?? "#4A1D6B");
  const [accent, setAccent] = useState(d?.accent ?? "#D6247A");
  const [highlight, setHighlight] = useState(d?.highlight ?? "#F7B500");
  const [finish, setFinish] = useState<Finish>(d?.finish ?? "glossy");
  const [light, setLight] = useState(d?.light_sidebar ?? false);
  const [warm, setWarm] = useState(d?.warm ?? false);
  const [dated, setDated] = useState(!!(existing?.starts_on || existing?.ends_on));
  const [from, setFrom] = useState(existing?.starts_on ?? "");
  const [to, setTo] = useState(existing?.ends_on ?? "");
  const [live, setLive] = useState(existing?.enabled ?? false);
  const [mode, setMode] = useState<Mode>("light");

  const colours = isHex(sidebar) && isHex(accent) && isHex(highlight);
  const wire = useMemo(() => ({ sidebar, accent, highlight, radius: 12, warm, light_sidebar: light, finish }), [sidebar, accent, highlight, warm, light, finish]);
  const badDates = dated && !!from && !!to && to < from;
  const pastEnd = dated && !!to && to < today();
  const nameOk = name.trim().length >= 2;
  const canSave = nameOk && colours && !badDates && !pastEnd && !busy;
  const previewDef = colours ? wire : null;
  // The accent actually used if the chosen one is too light for white text.
  const adjusted = colours && buildCustomDef("x", wire).accent.toUpperCase() !== accent.toUpperCase();

  return (
    <Modal
      open={open} onClose={onClose} size="xl" dirty={!busy}
      title={existing ? `Edit ${existing.name}` : "Make a new theme"}
      description="Pick three colours. The app works out every other colour and keeps all text easy to read, so any bright festival colour is safe."
      footer={<><Button variant="secondary" onClick={onClose} disabled={busy}>Cancel</Button><Button loading={busy} disabled={!canSave} onClick={() => onSave({ name: name.trim(), blurb: blurb.trim(), sidebar: sidebar.toUpperCase(), accent: accent.toUpperCase(), highlight: highlight.toUpperCase(), finish, light_sidebar: light, warm, starts_on: dated && from ? from : null, ends_on: dated && to ? to : null, ...(existing ? {} : { enabled: live }) })}>{existing ? "Save changes" : "Make theme"}</Button></>}
    >
      <div className="row g-4">
        <div className="col-12 col-lg-6 d-flex flex-column gap-3">
          <div>
            <label className="form-label small fw-semibold mb-1">Name</label>
            <input className="form-control" value={name} maxLength={40} placeholder="Holi 2027" onChange={(e) => setName(e.target.value)} />
          </div>
          <div>
            <label className="form-label small fw-semibold mb-1">One line about the look (optional)</label>
            <input className="form-control" value={blurb} maxLength={160} placeholder="Bright magenta for the festival week." onChange={(e) => setBlurb(e.target.value)} />
          </div>
          {!existing && (
            <div>
              <div className="small fw-semibold mb-1">Start from a festival look</div>
              <div className="d-flex flex-wrap gap-2">
                {LOOKS.map((l) => (
                  <button key={l.name} type="button" className="px-3 py-1 rounded-pill fw-semibold d-inline-flex align-items-center gap-2" style={{ border: "1px solid var(--border-color)", background: "var(--bg-surface)", color: "var(--text-primary)", fontSize: "0.78rem" }} onClick={() => { setSidebar(l.sidebar); setAccent(l.accent); setHighlight(l.highlight); if (!name.trim()) setName(l.name); }}>
                    <span style={{ width: 12, height: 12, borderRadius: 99, background: l.accent }} />{l.name}
                  </button>
                ))}
              </div>
            </div>
          )}
          <div className="row g-3">
            <div className="col-12 col-sm-4"><ColourField label="Menu" hint="The side menu." value={sidebar} onChange={setSidebar} /></div>
            <div className="col-12 col-sm-4"><ColourField label="Main colour" hint="Buttons and links." value={accent} onChange={setAccent} /></div>
            <div className="col-12 col-sm-4"><ColourField label="Marker" hint="Beside the chosen menu item." value={highlight} onChange={setHighlight} /></div>
          </div>
          {adjusted && <div style={{ fontSize: "0.76rem", color: "var(--text-secondary)" }}>The main colour is a little too light for white text, so buttons use a slightly deeper shade of it.</div>}
          <div className="d-flex flex-wrap gap-4">
            <div>
              <div className="small fw-semibold mb-1">Finish</div>
              <div className="df-seg-group">{(["matte", "glossy"] as Finish[]).map((f) => <button key={f} type="button" className={`df-seg-btn text-capitalize ${finish === f ? "active" : ""}`} onClick={() => setFinish(f)}>{f}</button>)}</div>
            </div>
            <div className="d-flex flex-column gap-1">
              <div className="form-check form-switch m-0"><input className="form-check-input" type="checkbox" role="switch" id="tb-light" checked={light} onChange={(e) => setLight(e.target.checked)} /><label className="form-check-label small" htmlFor="tb-light">White menu with dark text</label></div>
              <div className="form-check form-switch m-0"><input className="form-check-input" type="checkbox" role="switch" id="tb-warm" checked={warm} onChange={(e) => setWarm(e.target.checked)} /><label className="form-check-label small" htmlFor="tb-warm">Warm greys</label></div>
            </div>
          </div>

          <div className="p-3" style={{ border: "1px solid var(--border-color)", borderRadius: "var(--radius-card)" }}>
            <div className="form-check form-switch m-0">
              <input className="form-check-input" type="checkbox" role="switch" id="tb-dated" checked={dated} onChange={(e) => setDated(e.target.checked)} />
              <label className="form-check-label fw-semibold small" htmlFor="tb-dated">Only for a few days (festival dates)</label>
            </div>
            {dated && (
              <div className="row g-2 mt-1">
                <div className="col-6"><label className="form-label small mb-1">From</label><input type="date" className="form-control form-control-sm" value={from} onChange={(e) => setFrom(e.target.value)} /></div>
                <div className="col-6"><label className="form-label small mb-1">Until (last day)</label><input type="date" className="form-control form-control-sm" value={to} onChange={(e) => setTo(e.target.value)} /></div>
                <div className="col-12" style={{ fontSize: "0.74rem", color: badDates || pastEnd ? "var(--fv-red)" : "var(--text-secondary)" }}>
                  {badDates ? "The last day cannot be before the first day." : pastEnd ? "The last day has already passed." : "It appears on the first day and goes away by itself after the last day (India time). Places that used it fall back to their usual look."}
                </div>
              </div>
            )}
            {!existing && (
              <div className="form-check form-switch m-0 mt-3">
                <input className="form-check-input" type="checkbox" role="switch" id="tb-live" checked={live} onChange={(e) => setLive(e.target.checked)} />
                <label className="form-check-label small" htmlFor="tb-live">Show it to clients right away (otherwise it stays off until you switch it on)</label>
              </div>
            )}
          </div>
          {error && <div role="alert" style={{ color: "var(--fv-red)", fontSize: "0.82rem" }}>{error}</div>}
        </div>

        <div className="col-12 col-lg-6">
          <div className="d-flex align-items-center justify-content-between mb-2">
            <div className="fw-bold">Preview</div>
            <div className="df-seg-group">
              <button type="button" className={`df-seg-btn ${mode === "light" ? "active" : ""}`} onClick={() => setMode("light")}><FaSun size={11} /> Light</button>
              <button type="button" className={`df-seg-btn ${mode === "dark" ? "active" : ""}`} onClick={() => setMode("dark")}><FaMoon size={11} /> Dark</button>
            </div>
          </div>
          <ThemePreview themeId={existing?.id ?? "cpreview"} custom={previewDef} finish={finish} mode={mode} fontId={fontId} label="Preview of the new theme" />
        </div>
      </div>
    </Modal>
  );
}
