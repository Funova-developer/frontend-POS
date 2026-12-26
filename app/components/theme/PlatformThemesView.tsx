"use client";

import { useCallback, useEffect, useState } from "react";
import { FaCheck, FaPalette } from "react-icons/fa";
import { useToast } from "../../context/ToastContext";
import { useTheme } from "../../context/ThemeContext";
import { orgApi } from "../../lib/api/orgApi";
import { themeApi, type PlatformThemes, type TenantThemeRules } from "../../lib/api/themeApi";
import type { TenantInfo } from "../../lib/api/types";
import { ApiError } from "../../lib/apiClient";
import { FONT_DEFS, themeDef, type Finish, type FontId, type Mode, type ThemeId } from "../../lib/theme/catalog";
import { deriveTheme } from "../../lib/theme/derive";
import { THEME_REFRESH_EVENT } from "../../lib/theme/storage";
import { themeErrorText } from "../../lib/theme/text";
import PageHeader from "../PageHeader";
import Button from "../ui/Button";
import Select from "../ui/Select";
import { ErrorState, LoadingState } from "../ui/StateBoxes";
import AccentPicker from "./AccentPicker";
import ThemePreview from "./ThemePreview";

const RULE_OPTIONS = [
  { value: "follow", label: "Follow the platform switch" },
  { value: "on", label: "Always on for this business" },
  { value: "off", label: "Always off for this business" },
];

/** For us (the platform team): which themes exist for clients, the default theme and font, our own look, and exceptions per business. */
export default function PlatformThemesView() {
  const toast = useToast();
  const { refresh } = useTheme();
  const [data, setData] = useState<PlatformThemes | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [mode, setMode] = useState<Mode>("light");
  const [mine, setMine] = useState<{ theme_id: ThemeId; accent_hex: string | null; finish: Finish } | null>(null);
  const [tenants, setTenants] = useState<TenantInfo[]>([]);
  const [tenantId, setTenantId] = useState("");
  const [rules, setRules] = useState<TenantThemeRules | null>(null);

  const load = useCallback(async () => {
    try {
      const v = await themeApi.platform.view();
      setData(v);
      setMine({ theme_id: v.mine.theme_id, accent_hex: v.mine.accent_hex, finish: v.mine.finish });
      setErr(null);
    } catch (e) {
      setErr(e instanceof ApiError ? e.message : "Could not load the themes.");
    }
  }, []);
  useEffect(() => { const t = setTimeout(() => void load(), 0); return () => clearTimeout(t); }, [load]);
  useEffect(() => { orgApi.listPlatformTenants().then(setTenants).catch(() => setTenants([])); }, []);
  useEffect(() => {
    if (!tenantId) return;
    themeApi.platform.tenantRules(tenantId).then(setRules).catch((e) => toast.error(e instanceof ApiError ? e.message : "Could not load this business."));
  }, [tenantId, toast]);

  const run = async (key: string, job: () => Promise<unknown>, done: string) => {
    setBusy(key);
    try {
      await job();
      toast.success(done);
      await load();
    } catch (e) {
      toast.error(themeErrorText(e instanceof ApiError ? e.code : undefined, e instanceof Error ? e.message : "Could not save."));
    } finally {
      setBusy(null);
    }
  };

  if (err) return <ErrorState message={err} onRetry={() => void load()} />;
  if (!data || !mine) return <LoadingState label="Loading themes..." />;

  const tenantRuleValue = (id: string) => { const r = rules?.themes.find((t) => t.theme_id === id)?.rule; return r === true ? "on" : r === false ? "off" : "follow"; };
  const onlyOneOn = data.themes.filter((t) => t.enabled).length <= 1;
  const mineDerived = deriveTheme({ id: mine.theme_id, accentHex: mine.accent_hex, finish: mine.finish, mode });
  const mineChanged = mine.theme_id !== data.mine.theme_id || (mine.accent_hex ?? null) !== (data.mine.accent_hex ?? null) || mine.finish !== data.mine.finish || !data.mine.is_set;

  return (
    <div className="d-flex flex-column gap-3">
      <PageHeader badge="Platform" icon={<FaPalette size={11} />} title="Themes and fonts" subtitle="Choose which looks clients can pick from, the default theme and font for everyone, and your own look." />

      <div className="pos-surface p-3 p-md-4">
        <div className="d-flex flex-wrap align-items-center justify-content-between gap-2 mb-2">
          <div>
            <div className="fw-bold">Themes for clients</div>
            <div style={{ fontSize: "0.8rem", color: "var(--text-secondary)" }}>A switched-off theme disappears from every client&apos;s list. Anyone using it moves to the default.</div>
          </div>
          <div className="df-seg-group">
            <button type="button" className={`df-seg-btn ${mode === "light" ? "active" : ""}`} onClick={() => setMode("light")}>Light</button>
            <button type="button" className={`df-seg-btn ${mode === "dark" ? "active" : ""}`} onClick={() => setMode("dark")}>Dark</button>
          </div>
        </div>
        <div className="row g-3">
          {data.themes.map((t) => (
            <div key={t.id} className="col-12 col-md-6 col-xxl-3">
              <div className="p-2 h-100 d-flex flex-column" style={{ borderRadius: "var(--radius-card)", border: `2px solid ${t.is_default ? "var(--accent)" : "var(--border-color)"}`, opacity: t.enabled ? 1 : 0.62 }}>
                <ThemePreview themeId={t.id} finish={themeDef(t.id).finish} mode={mode} fontId={data.default_font} compact label={`${t.name} theme`} />
                <div className="d-flex align-items-center justify-content-between mt-2 px-1">
                  <span className="fw-bold">{t.name}</span>
                  {t.is_default && <span className="fv-chip fv-chip-brand">Default</span>}
                </div>
                <div className="px-1 mb-2" style={{ fontSize: "0.72rem", color: "var(--text-secondary)" }}>{t.good_for}</div>
                <div className="d-flex flex-wrap gap-2 mt-auto px-1 pb-1">
                  <div className="form-check form-switch m-0">
                    <input className="form-check-input" type="checkbox" role="switch" id={`on-${t.id}`} checked={t.enabled} disabled={busy !== null || (t.enabled && (t.is_default || onlyOneOn))} onChange={(e) => void run(`on-${t.id}`, () => themeApi.platform.setEnabled(t.id, e.target.checked), `${t.name} is now ${e.target.checked ? "on" : "off"} for clients.`)} />
                    <label className="form-check-label small" htmlFor={`on-${t.id}`}>{t.enabled ? "On for clients" : "Off"}</label>
                  </div>
                  {!t.is_default && t.enabled && (
                    <Button size="sm" variant="secondary" loading={busy === `def-${t.id}`} disabled={busy !== null} onClick={() => void run(`def-${t.id}`, () => themeApi.platform.setDefaults({ default_theme: t.id }), `${t.name} is now the default theme.`)}>Make default</Button>
                  )}
                </div>
              </div>
            </div>
          ))}
        </div>
      </div>

      <div className="pos-surface p-3 p-md-4">
        <div className="fw-bold">Font for every screen</div>
        <div style={{ fontSize: "0.8rem", color: "var(--text-secondary)" }} className="mb-2">Clients cannot change the font. One font keeps the app fast and the same everywhere.</div>
        <div className="row g-3">
          {FONT_DEFS.map((f) => {
            const on = data.default_font === f.id;
            return (
              <div key={f.id} className="col-12 col-md-4">
                <button type="button" aria-pressed={on} disabled={busy !== null} onClick={() => !on && void run(`font-${f.id}`, () => themeApi.platform.setDefaults({ default_font: f.id as FontId }), `${f.name} is now the font.`)} className="w-100 text-start p-3 theme-transition" style={{ borderRadius: "var(--radius-card)", border: `2px solid ${on ? "var(--accent)" : "var(--border-color)"}`, background: "var(--bg-surface)", color: "var(--text-primary)", fontFamily: f.css }}>
                  <div className="d-flex justify-content-between"><b>{f.name}</b>{on && <FaCheck size={12} style={{ color: "var(--accent)" }} />}</div>
                  <div style={{ fontSize: "1.25rem", fontWeight: 700, fontFamily: f.numbers }}>₹1,240.50</div>
                  <div>Chicken Biryani · 2 × ₹320</div>
                  <div style={{ fontSize: "0.8rem" }}>चिकन बिरयानी, पनीर टिक्का</div>
                  <div className="mt-1" style={{ fontSize: "0.72rem", color: "var(--text-secondary)", fontFamily: "var(--font-active)" }}>{f.blurb}</div>
                </button>
              </div>
            );
          })}
        </div>
      </div>

      <div className="pos-surface p-3 p-md-4">
        <div className="fw-bold">Your own look</div>
        <div style={{ fontSize: "0.8rem", color: "var(--text-secondary)" }} className="mb-3">Only for you, on this console. Clients are not affected.</div>
        <div className="row g-3">
          <div className="col-12 col-xl-6">
            <div className="d-flex flex-wrap gap-2 mb-3">
              {data.themes.map((t) => (
                <button key={t.id} type="button" aria-pressed={mine.theme_id === t.id} onClick={() => setMine({ ...mine, theme_id: t.id })} className="px-3 py-2 rounded-pill fw-semibold" style={{ border: `2px solid ${mine.theme_id === t.id ? "var(--accent)" : "var(--border-color)"}`, background: "var(--bg-surface)", color: "var(--text-primary)", fontSize: "0.8rem" }}>
                  {t.name}
                </button>
              ))}
            </div>
            <AccentPicker value={mine.accent_hex} onChange={(hex) => setMine({ ...mine, accent_hex: hex })} themeColour={deriveTheme({ id: mine.theme_id, finish: "matte", mode: "light" }).accentUsed} adjusted={mineDerived.adjusted} />
            <div className="df-seg-group mt-3">
              {(["matte", "glossy"] as Finish[]).map((f) => <button key={f} type="button" onClick={() => setMine({ ...mine, finish: f })} className={`df-seg-btn text-capitalize ${mine.finish === f ? "active" : ""}`}>{f}</button>)}
            </div>
            <div className="mt-3">
              <Button loading={busy === "mine"} disabled={!mineChanged || busy !== null} onClick={() => void run("mine", async () => { await themeApi.platform.setMine({ theme_id: mine.theme_id, accent_hex: mine.accent_hex, finish: mine.finish }); window.dispatchEvent(new Event(THEME_REFRESH_EVENT)); refresh(); }, "Your look is saved.")}>Save my look</Button>
            </div>
          </div>
          <div className="col-12 col-xl-6">
            <ThemePreview themeId={mine.theme_id} accentHex={mine.accent_hex} finish={mine.finish} mode={mode} fontId={data.default_font} label="Preview of your look" />
          </div>
        </div>
      </div>

      <div className="pos-surface p-3 p-md-4">
        <div className="fw-bold">Exceptions for one business</div>
        <div style={{ fontSize: "0.8rem", color: "var(--text-secondary)" }} className="mb-2">For example, keep a premium theme on for one client only, or give one client a different font. The business rule wins over the switches above.</div>
        <div style={{ maxWidth: 360 }}>
          <Select value={tenantId} onValueChange={(v) => { setRules(null); setTenantId(v); }} placeholder="Choose a business" options={tenants.map((t) => ({ value: t.id, label: t.name }))} />
        </div>
        {rules && (
          <div className="mt-3">
            <div className="table-responsive">
              <table className="table align-middle mb-3" style={{ fontSize: "0.86rem" }}>
                <thead><tr><th>Theme</th><th>Platform switch</th><th style={{ minWidth: 240 }}>For this business</th><th>Result</th></tr></thead>
                <tbody>
                  {rules.themes.map((t) => (
                    <tr key={t.theme_id}>
                      <td className="fw-semibold">{t.name}</td>
                      <td>{t.platform_enabled ? "On" : "Off"}</td>
                      <td>
                        <Select size="sm" value={tenantRuleValue(t.theme_id)} options={RULE_OPTIONS} disabled={busy !== null} onValueChange={(v) => void run(`rule-${t.theme_id}`, async () => {
                          if (v === "follow") {
                            // The server stores explicit on/off only; "follow" clears all rules of this business and re-applies the others.
                            const keep = (rules.themes.filter((x) => x.theme_id !== t.theme_id && x.rule !== null).map((x) => ({ theme_id: x.theme_id, enabled: x.rule as boolean })));
                            const font = rules.font_id;
                            await themeApi.platform.clearTenantRules(tenantId);
                            setRules(await themeApi.platform.setTenantRules(tenantId, { themes: keep, font_id: font }));
                          } else {
                            setRules(await themeApi.platform.setTenantRules(tenantId, { themes: [{ theme_id: t.theme_id, enabled: v === "on" }] }));
                          }
                        }, `${t.name} updated for this business.`)} />
                      </td>
                      <td>{t.available ? <span className="fv-chip fv-chip-success">Available</span> : <span className="fv-chip">Hidden</span>}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <div style={{ maxWidth: 320 }}>
              <label className="form-label small fw-semibold">Font for this business</label>
              <Select value={rules.font_id ?? "default"} disabled={busy !== null} options={[{ value: "default", label: `Platform font (${FONT_DEFS.find((f) => f.id === data.default_font)?.name})` }, ...FONT_DEFS.map((f) => ({ value: f.id, label: f.name }))]} onValueChange={(v) => void run("tfont", async () => setRules(await themeApi.platform.setTenantRules(tenantId, { font_id: v === "default" ? null : (v as FontId) })), "Font updated for this business.")} />
            </div>
            <div className="mt-3">
              <Button variant="secondary" disabled={busy !== null} onClick={() => void run("tclear", async () => setRules(await themeApi.platform.clearTenantRules(tenantId)), "This business now follows the platform switches.")}>Remove all exceptions</Button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
