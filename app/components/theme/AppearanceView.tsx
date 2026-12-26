"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { FaCheck, FaMoon, FaPalette, FaSun } from "react-icons/fa";
import { useToast } from "../../context/ToastContext";
import { useTheme } from "../../context/ThemeContext";
import { themeApi, type Assignment, type ThemeOptions, type ThemeScope } from "../../lib/api/themeApi";
import { ApiError } from "../../lib/apiClient";
import { THEME_DEFS, themeDef, type Finish, type Mode, type ThemeId } from "../../lib/theme/catalog";
import { deriveTheme } from "../../lib/theme/derive";
import { SCOPE_TEXT, shortDate, themeErrorText } from "../../lib/theme/text";
import { THEME_REFRESH_EVENT } from "../../lib/theme/storage";
import PageHeader from "../PageHeader";
import Button from "../ui/Button";
import Select from "../ui/Select";
import { ErrorState, LoadingState } from "../ui/StateBoxes";
import AccentPicker from "./AccentPicker";
import ThemePreview from "./ThemePreview";

const SCOPE_ORDER: ThemeScope[] = ["tenant", "outlet", "terminal", "user"];

/** Choose how the app looks for the business, an outlet, a counter, or only for yourself. Everyone sees only what they may change. */
export default function AppearanceView() {
  const toast = useToast();
  const { refresh } = useTheme();
  const [opts, setOpts] = useState<ThemeOptions | null>(null);
  const [rows, setRows] = useState<Assignment[]>([]);
  const [err, setErr] = useState<string | null>(null);
  const [scope, setScope] = useState<ThemeScope | null>(null);
  const [outletId, setOutletId] = useState("");
  const [terminalId, setTerminalId] = useState("");
  const [themeId, setThemeId] = useState<ThemeId>("marine");
  const [accent, setAccent] = useState<string | null>(null);
  const [finish, setFinish] = useState<Finish>("matte");
  const [mode, setMode] = useState<Mode>("light");
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    try {
      const [o, a] = await Promise.all([themeApi.options(), themeApi.assignments()]);
      setOpts(o);
      setRows(a);
      setErr(null);
      setScope((s) => s ?? SCOPE_ORDER.find((k) => (k === "tenant" ? o.can.business : k === "outlet" ? o.can.outlets.length > 0 : k === "terminal" ? o.terminals.length > 0 : o.can.personal)) ?? null);
      setOutletId((v) => v || o.can.outlets[0]?.id || "");
      setTerminalId((v) => v || o.terminals[0]?.device_id || "");
    } catch (e) {
      setErr(e instanceof ApiError ? e.message : "Could not load the themes. Check your connection and try again.");
    }
  }, []);
  useEffect(() => { const t = setTimeout(() => void load(), 0); return () => clearTimeout(t); }, [load]);

  const scopeId = scope === "outlet" ? outletId : scope === "terminal" ? terminalId : "";
  const current = useMemo(
    () => rows.find((r) => r.scope === scope && (r.scope_id ?? "") === scopeId) ?? null,
    [rows, scope, scopeId],
  );

  // Show what is set for the chosen place whenever the place (or the saved data) changes.
  const draftKey = `${scope}|${scopeId}|${current?.updated_at ?? ""}|${opts?.default_theme ?? ""}`;
  const [seenKey, setSeenKey] = useState("");
  if (opts && seenKey !== draftKey) {
    setSeenKey(draftKey);
    setThemeId(current?.theme_id ?? opts.default_theme);
    setAccent(current?.accent_hex ?? null);
    setFinish(current?.finish ?? "matte");
  }

  const derived = useMemo(() => deriveTheme({ id: themeId, accentHex: accent, finish, mode, fontId: opts?.font.id }), [themeId, accent, finish, mode, opts?.font.id]);
  const unchanged = !!current && current.theme_id === themeId && (current.accent_hex ?? null) === (accent ? accent.toUpperCase() : null) && current.finish === finish;

  if (err) return <ErrorState message={err} onRetry={() => void load()} />;
  if (!opts) return <LoadingState label="Loading themes..." />;

  const available: ThemeScope[] = SCOPE_ORDER.filter((k) => (k === "tenant" ? opts.can.business : k === "outlet" ? opts.can.outlets.length > 0 : k === "terminal" ? opts.terminals.length > 0 : opts.can.personal));
  const outletName = (id: string) => opts.can.outlets.find((o) => o.id === id)?.name ?? "";
  const targetName =
    scope === "tenant" ? "the whole business" : scope === "user" ? "you" :
    scope === "outlet" ? outletName(outletId) :
    (opts.terminals.find((t) => t.device_id === terminalId)?.name ?? "this counter");
  const defaultName = themeDef(opts.default_theme).name;

  const save = async () => {
    if (!scope) return;
    setBusy(true);
    try {
      await themeApi.assign({ scope, ...(scopeId ? { scope_id: scopeId } : {}), theme_id: themeId, accent_hex: accent, finish });
      toast.success(`${themeDef(themeId).name} is now the look for ${targetName}.`);
      await load();
      window.dispatchEvent(new Event(THEME_REFRESH_EVENT));
      refresh();
    } catch (e) {
      toast.error(themeErrorText(e instanceof ApiError ? e.code : undefined, e instanceof Error ? e.message : "Could not save the theme."));
    } finally {
      setBusy(false);
    }
  };
  const clear = async () => {
    if (!scope) return;
    setBusy(true);
    try {
      await themeApi.clear(scope, scopeId || undefined);
      toast.success(`${targetName === "you" ? "You" : targetName[0].toUpperCase() + targetName.slice(1)} now follow ${SCOPE_TEXT[scope].above(defaultName)}.`);
      await load();
      window.dispatchEvent(new Event(THEME_REFRESH_EVENT));
      refresh();
    } catch (e) {
      toast.error(themeErrorText(e instanceof ApiError ? e.code : undefined, "Could not remove this choice."));
    } finally {
      setBusy(false);
    }
  };

  const placeLabel = (r: Assignment) =>
    r.scope === "tenant" ? "Whole business" : r.scope === "user" ? "Only me" :
    r.scope === "outlet" ? (r.outlet_name ?? "Outlet") :
    `${opts.terminals.find((t) => t.device_id === r.scope_id)?.name ?? "Counter"}${r.outlet_name ? ` · ${r.outlet_name}` : ""}`;

  return (
    <div className="d-flex flex-column gap-3">
      <PageHeader badge="Appearance" icon={<FaPalette size={11} />} title="Colours and look" subtitle="Pick a theme for the business, an outlet, a counter, or just for yourself. The change shows on every screen that follows it." />

      <div className="pos-surface p-3 p-md-4">
        <div className="fw-bold mb-1">1. What do you want to change?</div>
        <div className="d-flex flex-wrap gap-2 mt-2">
          {available.map((k) => (
            <button key={k} type="button" aria-pressed={scope === k} onClick={() => setScope(k)} className="text-start p-3 theme-transition" style={{ flex: "1 1 200px", maxWidth: 280, borderRadius: "var(--radius-card)", border: `2px solid ${scope === k ? "var(--accent)" : "var(--border-color)"}`, background: scope === k ? "var(--brand-soft)" : "var(--bg-surface)", color: "var(--text-primary)" }}>
              <div className="fw-bold d-flex align-items-center gap-2">{scope === k && <FaCheck size={11} style={{ color: "var(--accent)" }} />}{SCOPE_TEXT[k].title}</div>
              <div style={{ fontSize: "0.76rem", color: "var(--text-secondary)" }}>{SCOPE_TEXT[k].hint}</div>
            </button>
          ))}
        </div>
        {scope === "outlet" && opts.can.outlets.length > 1 && (
          <div className="mt-3" style={{ maxWidth: 320 }}>
            <label className="form-label small fw-semibold">Which outlet?</label>
            <Select value={outletId} onValueChange={setOutletId} options={opts.can.outlets.map((o) => ({ value: o.id, label: o.name }))} />
          </div>
        )}
        {scope === "terminal" && (
          <div className="mt-3" style={{ maxWidth: 360 }}>
            <label className="form-label small fw-semibold">Which counter?</label>
            <Select value={terminalId} onValueChange={setTerminalId} options={opts.terminals.map((t) => ({ value: t.device_id, label: `${t.name} · ${outletName(t.outlet_id)}` }))} />
          </div>
        )}
        {scope && (
          <div className="mt-3" style={{ fontSize: "0.8rem", color: "var(--text-secondary)" }}>
            {current ? `Set to ${themeDef(current.theme_id).name}${current.set_by_name ? ` by ${current.set_by_name}` : ""} on ${shortDate(current.updated_at)}.` : `Nothing chosen here, so ${targetName === "you" ? "you follow" : `${targetName} follows`} ${SCOPE_TEXT[scope].above(defaultName)}.`}
          </div>
        )}
      </div>

      {scope && (
        <div className="row g-3">
          <div className="col-12 col-xl-6 d-flex flex-column gap-3">
            <div className="pos-surface p-3 p-md-4">
              <div className="fw-bold mb-2">2. Choose a theme</div>
              <div className="row g-3">
                {opts.themes.map((t) => (
                  <div key={t.id} className="col-12 col-sm-6">
                    <button type="button" aria-pressed={themeId === t.id} onClick={() => setThemeId(t.id)} className="w-100 text-start p-2 theme-transition" style={{ borderRadius: "var(--radius-card)", border: `2px solid ${themeId === t.id ? "var(--accent)" : "var(--border-color)"}`, background: "var(--bg-surface)", color: "var(--text-primary)" }}>
                      <ThemePreview themeId={t.id} accentHex={null} finish={finish} mode={mode} fontId={opts.font.id} compact label={`${t.name} theme`} />
                      <div className="d-flex align-items-center justify-content-between mt-2 px-1">
                        <span className="fw-bold">{t.name}</span>
                        {themeId === t.id && <FaCheck size={12} style={{ color: "var(--accent)" }} />}
                      </div>
                      <div className="px-1" style={{ fontSize: "0.72rem", color: "var(--text-secondary)" }}>{t.good_for}</div>
                    </button>
                  </div>
                ))}
              </div>
            </div>
          </div>

          <div className="col-12 col-xl-6 d-flex flex-column gap-3">
            <div className="pos-surface p-3 p-md-4">
              <div className="fw-bold mb-2">3. Colour and finish</div>
              <div style={{ fontSize: "0.8rem", color: "var(--text-secondary)" }} className="mb-2">Keep the theme&apos;s own colour, or use your brand colour for buttons and highlights.</div>
              <AccentPicker value={accent} onChange={setAccent} themeColour={deriveTheme({ id: themeId, finish: "matte", mode: "light" }).accentUsed} adjusted={derived.adjusted} />
              <div className="mt-3">
                <div className="small fw-semibold mb-1">Finish</div>
                <div className="df-seg-group">
                  {([["matte", "Matte (flat, calm)"], ["glossy", "Glossy (soft shine)"]] as [Finish, string][]).map(([f, label]) => (
                    <button key={f} type="button" onClick={() => setFinish(f)} className={`df-seg-btn ${finish === f ? "active" : ""}`}>{label}</button>
                  ))}
                </div>
              </div>
            </div>

            <div className="pos-surface p-3 p-md-4">
              <div className="d-flex align-items-center justify-content-between mb-2">
                <div className="fw-bold">Preview</div>
                <div className="df-seg-group">
                  <button type="button" onClick={() => setMode("light")} className={`df-seg-btn ${mode === "light" ? "active" : ""}`}><FaSun size={11} /> Light</button>
                  <button type="button" onClick={() => setMode("dark")} className={`df-seg-btn ${mode === "dark" ? "active" : ""}`}><FaMoon size={11} /> Dark</button>
                </div>
              </div>
              <ThemePreview themeId={themeId} accentHex={accent} finish={finish} mode={mode} fontId={opts.font.id} label="Preview of your choice" />
              <div className="d-flex flex-wrap gap-2 mt-3">
                <Button onClick={() => void save()} loading={busy} disabled={unchanged}>Save for {targetName}</Button>
                {current && <Button variant="secondary" onClick={() => void clear()} disabled={busy}>Use {SCOPE_TEXT[scope].above(defaultName)}</Button>}
              </div>
              {scope === "user" && <div className="mt-2" style={{ fontSize: "0.76rem", color: "var(--text-secondary)" }}>Counters keep the look chosen for them, even when you sign in there.</div>}
            </div>
          </div>
        </div>
      )}

      {rows.length > 0 && (
        <div className="pos-surface p-3 p-md-4">
          <div className="fw-bold mb-2">Where a look is set</div>
          <div className="table-responsive">
            <table className="table align-middle mb-0" style={{ fontSize: "0.86rem" }}>
              <thead><tr><th>Place</th><th>Theme</th><th>Set by</th><th>On</th></tr></thead>
              <tbody>
                {rows.map((r) => (
                  <tr key={`${r.scope}-${r.scope_id ?? ""}`}>
                    <td>{placeLabel(r)}</td>
                    <td><span className="d-inline-flex align-items-center gap-2"><span style={{ width: 12, height: 12, borderRadius: 99, background: r.accent_hex ?? THEME_DEFS.find((t) => t.id === r.theme_id)?.accent }} />{themeDef(r.theme_id).name}{r.finish === "glossy" ? " · glossy" : ""}</span></td>
                    <td>{r.set_by_name ?? "-"}</td>
                    <td>{shortDate(r.updated_at)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
