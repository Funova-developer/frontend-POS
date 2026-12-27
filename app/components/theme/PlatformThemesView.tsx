"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import {
  FaCalendarAlt,
  FaCheck,
  FaPalette,
  FaPlus,
  FaUndo,
  FaUsers,
} from "react-icons/fa";
import { useToast } from "../../context/ToastContext";
import { useTheme } from "../../context/ThemeContext";
import { orgApi } from "../../lib/api/orgApi";
import {
  themeApi,
  type Audience,
  type CustomThemeInput,
  type PlatformTheme,
  type PlatformThemes,
  type TenantThemeRules,
} from "../../lib/api/themeApi";
import type { TenantInfo } from "../../lib/api/types";
import { ApiError } from "../../lib/apiClient";
import { FONT_DEFS, type Finish, type Mode } from "../../lib/theme/catalog";
import { deriveTheme } from "../../lib/theme/derive";
import { isCustomWire } from "../../lib/theme/custom";
import { THEME_REFRESH_EVENT } from "../../lib/theme/storage";
import { shortDay, themeErrorText } from "../../lib/theme/text";
import PageHeader from "../PageHeader";
import Button from "../ui/Button";
import ConfirmDialog from "../ui/ConfirmDialog";
import Modal from "../ui/Modal";
import Select from "../ui/Select";
import { ErrorState, LoadingState } from "../ui/StateBoxes";
import AccentPicker from "./AccentPicker";
import AudienceModal from "./AudienceModal";
import ThemeBuilderModal from "./ThemeBuilderModal";
import ThemeCard, { type CardBadge } from "./ThemeCard";
import ThemePreview from "./ThemePreview";

type Tab = "themes" | "fonts" | "mine" | "business";
const TABS: { id: Tab; label: string }[] = [
  { id: "themes", label: "Themes" },
  { id: "fonts", label: "Font and default" },
  { id: "mine", label: "Our own look" },
  { id: "business", label: "One business" },
];
const RULE_OPTIONS = [
  { value: "follow", label: "Follow the switches" },
  { value: "on", label: "Always on for this business" },
  { value: "off", label: "Always off for this business" },
];
const STATUS_TEXT: Record<PlatformTheme["status"], string> = {
  on: "On for clients",
  off: "Off",
  scheduled: "Starts soon",
  ended: "Ended",
};

type Dialog =
  | null
  | { kind: "builder"; theme: PlatformTheme | null }
  | { kind: "audience"; theme: PlatformTheme; ids: string[] }
  | { kind: "dates"; theme: PlatformTheme }
  | { kind: "remove"; theme: PlatformTheme }
  | { kind: "restore" };

/** For us (the platform team): themes for clients (including festival themes), who may use each, the default theme and font, our own look, and exceptions per business. */
export default function PlatformThemesView() {
  const toast = useToast();
  const { refresh } = useTheme();
  const [data, setData] = useState<PlatformThemes | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [tab, setTab] = useState<Tab>("themes");
  const [mode, setMode] = useState<Mode>("light");
  const [dialog, setDialog] = useState<Dialog>(null);
  const [dialogErr, setDialogErr] = useState<string | null>(null);
  const [mine, setMine] = useState<{
    theme_id: string;
    accent_hex: string | null;
    finish: Finish;
  } | null>(null);
  const [tenants, setTenants] = useState<TenantInfo[]>([]);
  const [tenantId, setTenantId] = useState("");
  const [rules, setRules] = useState<TenantThemeRules | null>(null);
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");

  const load = useCallback(async () => {
    try {
      const v = await themeApi.platform.view();
      setData(v);
      setMine({
        theme_id: v.mine.theme_id,
        accent_hex: v.mine.accent_hex,
        finish: v.mine.finish,
      });
      setErr(null);
    } catch (e) {
      setErr(e instanceof ApiError ? e.message : "Could not load the themes.");
    }
  }, []);
  useEffect(() => {
    const t = setTimeout(() => void load(), 0);
    return () => clearTimeout(t);
  }, [load]);
  useEffect(() => {
    orgApi
      .listPlatformTenants()
      .then(setTenants)
      .catch(() => setTenants([]));
  }, []);
  useEffect(() => {
    if (!tenantId) return;
    themeApi.platform
      .tenantRules(tenantId)
      .then(setRules)
      .catch((e) =>
        toast.error(
          e instanceof ApiError ? e.message : "Could not load this business.",
        ),
      );
  }, [tenantId, toast]);

  const msg = (e: unknown, fallback: string) =>
    themeErrorText(
      e instanceof ApiError ? e.code : undefined,
      e instanceof Error && e.message ? e.message : fallback,
    );
  const run = async (
    key: string,
    job: () => Promise<unknown>,
    done: string,
  ) => {
    setBusy(key);
    try {
      await job();
      toast.success(done);
      await load();
      return true;
    } catch (e) {
      toast.error(msg(e, "Could not save."));
      return false;
    } finally {
      setBusy(null);
    }
  };
  const dialogRun = async (
    key: string,
    job: () => Promise<unknown>,
    done: string,
  ) => {
    setBusy(key);
    setDialogErr(null);
    try {
      await job();
      toast.success(done);
      setDialog(null);
      await load();
    } catch (e) {
      setDialogErr(msg(e, "Could not save."));
    } finally {
      setBusy(null);
    }
  };
  const open = (d: Dialog) => {
    setDialogErr(null);
    setDialog(d);
  };
  const nudge = () => {
    window.dispatchEvent(new Event(THEME_REFRESH_EVENT));
    refresh();
  };

  const themeById = useMemo(
    () => new Map((data?.themes ?? []).map((t) => [t.id, t])),
    [data],
  );

  if (err) return <ErrorState message={err} onRetry={() => void load()} />;
  if (!data || !mine) return <LoadingState label="Loading themes..." />;

  const customCount = data.themes.filter((t) => t.custom).length;
  const onCount = data.themes.filter((t) => t.status === "on").length;
  const mineDef = themeById.get(mine.theme_id);
  const mineCustom =
    mineDef?.def && isCustomWire(mineDef.def) ? mineDef.def : null;
  const mineDerived = deriveTheme({
    id: mine.theme_id,
    accentHex: mine.accent_hex,
    finish: mine.finish,
    mode,
    custom: mineCustom,
  });
  const mineChanged =
    mine.theme_id !== data.mine.theme_id ||
    (mine.accent_hex ?? null) !== (data.mine.accent_hex ?? null) ||
    mine.finish !== data.mine.finish;
  const defaultName = themeById.get(data.default_theme)?.name ?? "Marine";
  const fontName = (id: string) =>
    FONT_DEFS.find((f) => f.id === id)?.name ?? id;
  const tenantName = (id: string) =>
    tenants.find((t) => t.id === id)?.name ?? "this business";
  const ruleValue = (id: string) => {
    const r = rules?.themes.find((t) => t.theme_id === id)?.rule;
    return r === true ? "on" : r === false ? "off" : "follow";
  };

  const badges = (t: PlatformTheme): CardBadge[] => {
    const b: CardBadge[] = [];
    if (t.is_default) b.push({ text: "Default", tone: "brand" });
    if (t.status === "scheduled")
      b.push({ text: `Starts ${shortDay(t.starts_on)}`, tone: "warn" });
    if (t.status === "ended") b.push({ text: "Ended", tone: "muted" });
    if (t.audience === "selected")
      b.push({
        text: `${t.audience_count ?? 0} ${t.audience_count === 1 ? "business" : "businesses"} only`,
        tone: "muted",
      });
    if (t.custom) b.push({ text: "Made by us", tone: "muted" });
    return b;
  };

  const openAudience = async (t: PlatformTheme) => {
    setBusy(`aud-${t.id}`);
    try {
      const a = await themeApi.platform.audience(t.id);
      open({ kind: "audience", theme: t, ids: a.tenant_ids });
    } catch (e) {
      toast.error(msg(e, "Could not load who can use this theme."));
    } finally {
      setBusy(null);
    }
  };

  return (
    <div className="d-flex flex-column gap-3">
      <PageHeader
        badge="Platform"
        icon={<FaPalette size={11} />}
        title="Themes and fonts"
        subtitle="Decide which looks clients can pick from, who gets each one, and what the default is. Festival themes switch on and off by themselves."
        actions={
          <Button
            leftIcon={<FaPlus size={11} />}
            onClick={() => open({ kind: "builder", theme: null })}
            disabled={customCount >= data.custom_limit}
          >
            Make a theme
          </Button>
        }
      />

      <div className="d-flex flex-wrap gap-2 align-items-center justify-content-between">
        <div className="df-seg-group" role="tablist">
          {TABS.map((t) => (
            <button
              key={t.id}
              type="button"
              role="tab"
              aria-selected={tab === t.id}
              className={`df-seg-btn ${tab === t.id ? "active" : ""}`}
              onClick={() => setTab(t.id)}
            >
              {t.label}
            </button>
          ))}
        </div>
        {(tab === "themes" || tab === "mine") && (
          <div className="df-seg-group">
            <button
              type="button"
              className={`df-seg-btn ${mode === "light" ? "active" : ""}`}
              onClick={() => setMode("light")}
            >
              Light
            </button>
            <button
              type="button"
              className={`df-seg-btn ${mode === "dark" ? "active" : ""}`}
              onClick={() => setMode("dark")}
            >
              Dark
            </button>
          </div>
        )}
      </div>

      {tab === "themes" && (
        <div className="pos-surface p-3 p-md-4">
          <div className="d-flex flex-wrap align-items-center justify-content-between gap-2 mb-3">
            <div
              style={{ fontSize: "0.82rem", color: "var(--text-secondary)" }}
            >
              {onCount} of {data.themes.length} themes are on for clients. A
              theme you switch off disappears from every client list, and people
              using it see the default ({defaultName}). New themes show a
              &ldquo;New&rdquo; badge to clients for about three weeks.
            </div>
            <Button
              size="sm"
              variant="secondary"
              leftIcon={<FaUndo size={10} />}
              onClick={() => open({ kind: "restore" })}
            >
              Restore Funova defaults
            </Button>
          </div>
          <div className="row g-3">
            {data.themes.map((t) => (
              <div key={t.id} className="col-12 col-md-6 col-xxl-4">
                <ThemeCard
                  theme={t}
                  finish={t.def?.finish ?? "matte"}
                  mode={mode}
                  fontId={data.default_font}
                  dimmed={t.status !== "on"}
                  badges={badges(t)}
                  footer={
                    <div className="d-flex flex-column gap-2 pb-1">
                      <div
                        className="d-flex align-items-center justify-content-between gap-2"
                        style={{ minHeight: 32 }}
                      >
                        <div className="form-check form-switch m-0">
                          <input
                            className="form-check-input"
                            type="checkbox"
                            role="switch"
                            id={`on-${t.id}`}
                            checked={t.enabled}
                            disabled={
                              busy !== null || (t.enabled && t.is_default)
                            }
                            onChange={(e) =>
                              void run(
                                `on-${t.id}`,
                                () =>
                                  themeApi.platform.setEnabled(
                                    t.id,
                                    e.target.checked,
                                  ),
                                `${t.name} is now ${e.target.checked ? "on" : "off"} for clients.`,
                              )
                            }
                          />
                          <label
                            className="form-check-label small"
                            htmlFor={`on-${t.id}`}
                          >
                            {STATUS_TEXT[t.status]}
                          </label>
                        </div>
                        {!t.is_default &&
                          t.enabled &&
                          t.audience === "all" &&
                          !t.starts_on &&
                          !t.ends_on && (
                            <Button
                              size="sm"
                              variant="soft"
                              disabled={busy !== null}
                              onClick={() =>
                                void run(
                                  `def-${t.id}`,
                                  () =>
                                    themeApi.platform.setDefaults({
                                      default_theme: t.id,
                                    }),
                                  `${t.name} is now the default theme.`,
                                )
                              }
                            >
                              Make default
                            </Button>
                          )}
                      </div>
                      <div className="d-flex flex-wrap gap-1">
                        <Button
                          size="sm"
                          variant="secondary"
                          leftIcon={<FaUsers size={10} />}
                          disabled={busy !== null || t.is_default}
                          onClick={() => void openAudience(t)}
                        >
                          {t.audience === "all"
                            ? "Everybody"
                            : `${t.audience_count ?? 0} chosen`}
                        </Button>
                        <Button
                          size="sm"
                          variant="secondary"
                          leftIcon={<FaCalendarAlt size={10} />}
                          disabled={busy !== null || t.is_default}
                          onClick={() => {
                            setFrom(t.starts_on ?? "");
                            setTo(t.ends_on ?? "");
                            open({ kind: "dates", theme: t });
                          }}
                        >
                          {t.starts_on || t.ends_on
                            ? `${shortDay(t.starts_on) || "…"} to ${shortDay(t.ends_on) || "…"}`
                            : "Add dates"}
                        </Button>
                        {t.custom && (
                          <Button
                            size="sm"
                            variant="ghost"
                            disabled={busy !== null}
                            onClick={() => open({ kind: "builder", theme: t })}
                          >
                            Edit
                          </Button>
                        )}
                        {t.custom && !t.is_default && (
                          <Button
                            size="sm"
                            variant="ghost"
                            disabled={busy !== null}
                            onClick={() => open({ kind: "remove", theme: t })}
                          >
                            Remove
                          </Button>
                        )}
                      </div>
                    </div>
                  }
                />
              </div>
            ))}
          </div>
          <div
            className="mt-3"
            style={{ fontSize: "0.76rem", color: "var(--text-secondary)" }}
          >
            {customCount} of {data.custom_limit} custom themes used.
          </div>
        </div>
      )}

      {tab === "fonts" && (
        <div className="pos-surface p-3 p-md-4">
          <div className="d-flex flex-wrap align-items-center justify-content-between gap-2">
            <div>
              <div className="fw-bold">Font for every screen</div>
              <div
                style={{ fontSize: "0.8rem", color: "var(--text-secondary)" }}
                className="mb-2"
              >
                Only we choose the font. Clients cannot change it, which keeps
                the app fast and the same everywhere. Right now:{" "}
                {fontName(data.default_font)}.
              </div>
            </div>
            <Button
              size="sm"
              variant="secondary"
              leftIcon={<FaUndo size={10} />}
              onClick={() => open({ kind: "restore" })}
            >
              Restore Funova defaults
            </Button>
          </div>
          <div className="row g-3">
            {FONT_DEFS.map((f) => {
              const on = data.default_font === f.id;
              return (
                <div key={f.id} className="col-12 col-md-6 col-xl-4">
                  <button
                    type="button"
                    aria-pressed={on}
                    disabled={busy !== null}
                    onClick={() =>
                      !on &&
                      void run(
                        `font-${f.id}`,
                        () =>
                          themeApi.platform.setDefaults({ default_font: f.id }),
                        `${f.name} is now the font.`,
                      ).then((ok) => ok && nudge())
                    }
                    className="w-100 h-100 text-start p-3 theme-transition"
                    style={{
                      borderRadius: "var(--radius-card)",
                      border: `2px solid ${on ? "var(--accent)" : "var(--border-color)"}`,
                      background: "var(--bg-surface)",
                      color: "var(--text-primary)",
                      fontFamily: f.css,
                    }}
                  >
                    <div className="d-flex justify-content-between">
                      <b>{f.name}</b>
                      {on && (
                        <FaCheck size={12} style={{ color: "var(--accent)" }} />
                      )}
                    </div>
                    <div
                      style={{
                        fontSize: "1.25rem",
                        fontWeight: 700,
                        fontFamily: f.numbers,
                      }}
                    >
                      ₹1,240.50
                    </div>
                    <div>Chicken Biryani · 2 × ₹320</div>
                    <div style={{ fontSize: "0.8rem" }}>
                      चिकन बिरयानी, पनीर टिक्का
                    </div>
                    <div
                      className="mt-1"
                      style={{
                        fontSize: "0.72rem",
                        color: "var(--text-secondary)",
                        fontFamily: "var(--font-active)",
                      }}
                    >
                      {f.blurb}
                    </div>
                  </button>
                </div>
              );
            })}
          </div>
          <div
            className="mt-3"
            style={{ fontSize: "0.78rem", color: "var(--text-secondary)" }}
          >
            The default theme is <b>{defaultName}</b>. Change it from the Themes
            tab with &ldquo;Make default&rdquo;. Adding a brand-new font file is
            a separate step, because it needs a licence check.
          </div>
        </div>
      )}

      {tab === "mine" && (
        <div className="pos-surface p-3 p-md-4">
          <div className="fw-bold">Your own look</div>
          <div
            style={{ fontSize: "0.8rem", color: "var(--text-secondary)" }}
            className="mb-3"
          >
            Only for you, on this console. Clients are not affected.
            {!data.mine.is_set
              ? ` Right now you see the default (${defaultName}).`
              : ""}
          </div>
          <div className="row g-3">
            <div className="col-12 col-xl-6">
              <div className="d-flex flex-wrap gap-2 mb-3">
                {data.themes
                  .filter((t) => t.status === "on" || t.id === mine.theme_id)
                  .map((t) => (
                    <button
                      key={t.id}
                      type="button"
                      aria-pressed={mine.theme_id === t.id}
                      onClick={() => setMine({ ...mine, theme_id: t.id })}
                      className="px-3 py-2 rounded-pill fw-semibold"
                      style={{
                        border: `2px solid ${mine.theme_id === t.id ? "var(--accent)" : "var(--border-color)"}`,
                        background: "var(--bg-surface)",
                        color: "var(--text-primary)",
                        fontSize: "0.8rem",
                      }}
                    >
                      {t.name}
                    </button>
                  ))}
              </div>
              <div className="d-flex align-items-center justify-content-between mb-1">
                <div className="small fw-semibold">Colour</div>
                {mine.accent_hex && (
                  <Button
                    size="sm"
                    variant="ghost"
                    leftIcon={<FaUndo size={10} />}
                    onClick={() => setMine({ ...mine, accent_hex: null })}
                  >
                    Use the theme&apos;s colour
                  </Button>
                )}
              </div>
              <AccentPicker
                value={mine.accent_hex}
                onChange={(hex) => setMine({ ...mine, accent_hex: hex })}
                themeColour={
                  deriveTheme({
                    id: mine.theme_id,
                    finish: "matte",
                    mode: "light",
                    custom: mineCustom,
                  }).accentUsed
                }
                adjusted={mineDerived.adjusted}
              />
              <div className="df-seg-group mt-3">
                {(["matte", "glossy"] as Finish[]).map((f) => (
                  <button
                    key={f}
                    type="button"
                    onClick={() => setMine({ ...mine, finish: f })}
                    className={`df-seg-btn text-capitalize ${mine.finish === f ? "active" : ""}`}
                  >
                    {f}
                  </button>
                ))}
              </div>
              <div className="mt-3 d-flex flex-wrap gap-2">
                <Button
                  loading={busy === "mine"}
                  disabled={!mineChanged || busy !== null}
                  onClick={() =>
                    void run(
                      "mine",
                      async () => {
                        await themeApi.platform.setMine({
                          theme_id: mine.theme_id,
                          accent_hex: mine.accent_hex,
                          finish: mine.finish,
                        });
                        nudge();
                      },
                      "Your look is saved.",
                    )
                  }
                >
                  Save my look
                </Button>
                {data.mine.is_set && (
                  <Button
                    variant="secondary"
                    loading={busy === "mine-reset"}
                    disabled={busy !== null}
                    onClick={() =>
                      void run(
                        "mine-reset",
                        async () => {
                          await themeApi.platform.clearMine();
                          nudge();
                        },
                        `Back to the default look (${defaultName}).`,
                      )
                    }
                  >
                    Use the default look
                  </Button>
                )}
              </div>
            </div>
            <div className="col-12 col-xl-6">
              <ThemePreview
                themeId={mine.theme_id}
                custom={mineCustom}
                accentHex={mine.accent_hex}
                finish={mine.finish}
                mode={mode}
                fontId={data.default_font}
                label="Preview of your look"
              />
            </div>
          </div>
        </div>
      )}

      {tab === "business" && (
        <div className="pos-surface p-3 p-md-4">
          <div className="fw-bold">Exceptions for one business</div>
          <div
            style={{ fontSize: "0.8rem", color: "var(--text-secondary)" }}
            className="mb-2"
          >
            For a single client: keep a premium theme on, hide one, or give a
            different font. A rule here wins over the switches. To change many
            businesses at once, use &ldquo;Who can use it&rdquo; on a theme
            instead.
          </div>
          <div style={{ maxWidth: 360 }}>
            <Select
              value={tenantId}
              onValueChange={(v) => {
                setRules(null);
                setTenantId(v);
              }}
              placeholder="Choose a business"
              options={tenants.map((t) => ({ value: t.id, label: t.name }))}
            />
          </div>
          {rules && tenantId && (
            <div className="mt-3">
              <div className="table-responsive">
                <table
                  className="table align-middle mb-3"
                  style={{ fontSize: "0.86rem" }}
                >
                  <thead>
                    <tr>
                      <th>Theme</th>
                      <th>For everybody</th>
                      <th style={{ minWidth: 250 }}>
                        For {tenantName(tenantId)}
                      </th>
                      <th>Result</th>
                    </tr>
                  </thead>
                  <tbody>
                    {rules.themes.map((t) => (
                      <tr key={t.theme_id}>
                        <td className="fw-semibold">{t.name}</td>
                        <td>{t.platform_enabled ? "On" : "Off or limited"}</td>
                        <td>
                          <Select
                            size="sm"
                            value={ruleValue(t.theme_id)}
                            options={RULE_OPTIONS}
                            disabled={busy !== null}
                            onValueChange={(v) =>
                              void run(
                                `rule-${t.theme_id}`,
                                async () => {
                                  if (v === "follow") {
                                    // The server stores explicit on/off only, so "follow" clears this business's rules and puts the others back.
                                    const keep = rules.themes
                                      .filter(
                                        (x) =>
                                          x.theme_id !== t.theme_id &&
                                          x.rule !== null,
                                      )
                                      .map((x) => ({
                                        theme_id: x.theme_id,
                                        enabled: x.rule as boolean,
                                      }));
                                    const font = rules.font_id;
                                    await themeApi.platform.clearTenantRules(
                                      tenantId,
                                    );
                                    setRules(
                                      await themeApi.platform.setTenantRules(
                                        tenantId,
                                        { themes: keep, font_id: font },
                                      ),
                                    );
                                  } else {
                                    setRules(
                                      await themeApi.platform.setTenantRules(
                                        tenantId,
                                        {
                                          themes: [
                                            {
                                              theme_id: t.theme_id,
                                              enabled: v === "on",
                                            },
                                          ],
                                        },
                                      ),
                                    );
                                  }
                                },
                                `${t.name} updated for ${tenantName(tenantId)}.`,
                              )
                            }
                          />
                        </td>
                        <td>
                          {t.available ? (
                            <span className="fv-chip fv-chip-success">
                              Available
                            </span>
                          ) : (
                            <span className="fv-chip">Hidden</span>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <div style={{ maxWidth: 320 }}>
                <label className="form-label small fw-semibold">
                  Font for this business
                </label>
                <Select
                  value={rules.font_id ?? "default"}
                  disabled={busy !== null}
                  options={[
                    {
                      value: "default",
                      label: `Platform font (${fontName(data.default_font)})`,
                    },
                    ...FONT_DEFS.map((f) => ({ value: f.id, label: f.name })),
                  ]}
                  onValueChange={(v) =>
                    void run(
                      "tfont",
                      async () =>
                        setRules(
                          await themeApi.platform.setTenantRules(tenantId, {
                            font_id: v === "default" ? null : v,
                          }),
                        ),
                      "Font updated for this business.",
                    )
                  }
                />
              </div>
              <div className="mt-3">
                <Button
                  variant="secondary"
                  leftIcon={<FaUndo size={10} />}
                  disabled={busy !== null}
                  onClick={() =>
                    void run(
                      "tclear",
                      async () =>
                        setRules(
                          await themeApi.platform.clearTenantRules(tenantId),
                        ),
                      "This business now follows the platform switches.",
                    )
                  }
                >
                  Remove all exceptions
                </Button>
              </div>
            </div>
          )}
        </div>
      )}

      {dialog?.kind === "builder" && (
        <ThemeBuilderModal
          key={dialog.theme?.id ?? "new"}
          open
          existing={dialog.theme}
          busy={busy === "builder"}
          error={dialogErr}
          fontId={data.default_font}
          onClose={() => setDialog(null)}
          onSave={(b: CustomThemeInput) =>
            void dialogRun(
              "builder",
              async () => {
                if (dialog.theme)
                  await themeApi.platform.updateCustom(dialog.theme.id, b);
                else await themeApi.platform.createCustom(b);
                nudge();
              },
              dialog.theme
                ? `${b.name} is saved.`
                : `${b.name} is ready.${b.enabled ? " Clients can see it now." : " It is off until you switch it on."}`,
            )
          }
        />
      )}
      {dialog?.kind === "audience" && (
        <AudienceModal
          key={dialog.theme.id}
          open
          themeName={dialog.theme.name}
          tenants={tenants}
          initialMode={dialog.theme.audience}
          initialIds={dialog.ids}
          busy={busy === "audience"}
          error={dialogErr}
          onClose={() => setDialog(null)}
          onSave={(m: Audience, ids: string[]) =>
            void dialogRun(
              "audience",
              () =>
                themeApi.platform.setAudience(
                  dialog.theme.id,
                  m === "all"
                    ? { mode: "all" }
                    : { mode: "selected", tenant_ids: ids },
                ),
              m === "all"
                ? `${dialog.theme.name} is open to every business.`
                : `${dialog.theme.name} is now for ${ids.length} ${ids.length === 1 ? "business" : "businesses"}.`,
            )
          }
        />
      )}
      {dialog?.kind === "dates" && (
        <Modal
          open
          onClose={() => setDialog(null)}
          size="md"
          title={`Dates for ${dialog.theme.name}`}
          description="The theme is available from the first day to the last day (India time) and switches itself on and off. Leave both empty for no dates."
          footer={
            <>
              <Button
                variant="secondary"
                onClick={() => setDialog(null)}
                disabled={busy !== null}
              >
                Cancel
              </Button>
              <Button
                loading={busy === "dates"}
                disabled={!!from && !!to && to < from}
                onClick={() =>
                  void dialogRun(
                    "dates",
                    () =>
                      themeApi.platform.setSchedule(dialog.theme.id, {
                        starts_on: from || null,
                        ends_on: to || null,
                      }),
                    from || to
                      ? "Dates saved."
                      : "Dates removed. The theme has no end date now.",
                  )
                }
              >
                Save dates
              </Button>
            </>
          }
        >
          <div className="row g-3">
            <div className="col-6">
              <label className="form-label small fw-semibold">First day</label>
              <input
                type="date"
                className="form-control"
                value={from}
                onChange={(e) => setFrom(e.target.value)}
              />
            </div>
            <div className="col-6">
              <label className="form-label small fw-semibold">Last day</label>
              <input
                type="date"
                className="form-control"
                value={to}
                onChange={(e) => setTo(e.target.value)}
              />
            </div>
          </div>
          {!!from && !!to && to < from && (
            <div
              role="alert"
              className="mt-2"
              style={{ color: "var(--fv-red)", fontSize: "0.82rem" }}
            >
              The last day cannot be before the first day.
            </div>
          )}
          {(from || to) && (
            <Button
              size="sm"
              variant="ghost"
              className="mt-2"
              onClick={() => {
                setFrom("");
                setTo("");
              }}
            >
              Clear both dates
            </Button>
          )}
          {dialogErr && (
            <div
              role="alert"
              className="mt-2"
              style={{ color: "var(--fv-red)", fontSize: "0.82rem" }}
            >
              {dialogErr}
            </div>
          )}
        </Modal>
      )}
      <ConfirmDialog
        open={dialog?.kind === "remove"}
        title={`Remove ${dialog?.kind === "remove" ? dialog.theme.name : ""}?`}
        description="It disappears for every client at once. Places that used it show the look of the level above. You cannot bring it back, but you can make a new one."
        confirmLabel="Remove theme"
        danger
        error={dialogErr}
        submitting={busy === "remove"}
        onCancel={() => setDialog(null)}
        onConfirm={() =>
          dialog?.kind === "remove" &&
          void dialogRun(
            "remove",
            async () => {
              await themeApi.platform.archiveCustom(dialog.theme.id);
              nudge();
            },
            `${dialog.theme.name} was removed.`,
          )
        }
      />
      <ConfirmDialog
        open={dialog?.kind === "restore"}
        title="Restore Funova defaults?"
        description="The default theme goes back to Marine and the default font back to Inter. Themes you switched on or off, and what clients chose, stay as they are."
        confirmLabel="Restore defaults"
        hint="You can change them again at any time."
        error={dialogErr}
        submitting={busy === "restore"}
        onCancel={() => setDialog(null)}
        onConfirm={() =>
          void dialogRun(
            "restore",
            async () => {
              await themeApi.platform.resetDefaults();
              nudge();
            },
            "Marine and Inter are the defaults again.",
          )
        }
      />
    </div>
  );
}
