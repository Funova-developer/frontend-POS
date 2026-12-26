"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import {
  FaBuilding,
  FaDesktop,
  FaMoon,
  FaPalette,
  FaStore,
  FaSun,
  FaUndo,
  FaUser,
} from "react-icons/fa";
import { useToast } from "../../context/ToastContext";
import { useTheme } from "../../context/ThemeContext";
import {
  themeApi,
  type Assignment,
  type ThemeOptions,
  type ThemeScope,
} from "../../lib/api/themeApi";
import { ApiError } from "../../lib/apiClient";
import { THEME_DEFS, type Finish, type Mode } from "../../lib/theme/catalog";
import { deriveTheme } from "../../lib/theme/derive";
import { isCustomWire } from "../../lib/theme/custom";
import { SCOPE_TEXT, shortDate, themeErrorText } from "../../lib/theme/text";
import { THEME_REFRESH_EVENT } from "../../lib/theme/storage";
import PageHeader from "../PageHeader";
import Button from "../ui/Button";
import ConfirmDialog from "../ui/ConfirmDialog";
import Select from "../ui/Select";
import { ErrorState, LoadingState } from "../ui/StateBoxes";
import AccentPicker from "./AccentPicker";
import ThemeCard from "./ThemeCard";
import ThemePreview from "./ThemePreview";

const SCOPE_ORDER: ThemeScope[] = ["tenant", "outlet", "terminal", "user"];
const SCOPE_ICON: Record<ThemeScope, React.ReactNode> = {
  tenant: <FaBuilding size={14} />,
  outlet: <FaStore size={14} />,
  terminal: <FaDesktop size={14} />,
  user: <FaUser size={14} />,
};

type Reset = null | { kind: "outlet" | "tenant" | "row"; row?: Assignment };

/**
 * Choose how the app looks for the business, an outlet, a counter, or only for yourself.
 * Everyone sees only what they may change. Every choice can be undone: back to the theme's own colour,
 * back to the level above, back for a whole outlet, or back for the whole business.
 */
export default function AppearanceView() {
  const toast = useToast();
  const { refresh, markNewSeen } = useTheme();
  const [opts, setOpts] = useState<ThemeOptions | null>(null);
  const [allRows, setRows] = useState<Assignment[]>([]);
  const [err, setErr] = useState<string | null>(null);
  const [scope, setScope] = useState<ThemeScope | null>(null);
  const [outletId, setOutletId] = useState("");
  const [terminalId, setTerminalId] = useState("");
  const [themeId, setThemeId] = useState("marine");
  const [accent, setAccent] = useState<string | null>(null);
  const [finish, setFinish] = useState<Finish>("matte");
  const [mode, setMode] = useState<Mode>("light");
  const [busy, setBusy] = useState(false);
  const [reset, setReset] = useState<Reset>(null);

  const load = useCallback(async () => {
    try {
      const [o, a] = await Promise.all([
        themeApi.options(),
        themeApi.assignments(),
      ]);
      setOpts(o);
      setRows(a);
      setErr(null);
      setScope(
        (s) =>
          s ??
          SCOPE_ORDER.find((k) =>
            k === "tenant"
              ? o.can.business
              : k === "outlet"
                ? o.can.outlets.length > 0
                : k === "terminal"
                  ? o.terminals.length > 0
                  : o.can.personal,
          ) ??
          null,
      );
      setOutletId((v) => v || o.can.outlets[0]?.id || "");
      setTerminalId((v) => v || o.terminals[0]?.device_id || "");
    } catch (e) {
      setErr(
        e instanceof ApiError
          ? e.message
          : "Could not load the themes. Check your connection and try again.",
      );
    }
  }, []);
  useEffect(() => {
    const t = setTimeout(() => void load(), 0);
    return () => clearTimeout(t);
  }, [load]);
  // Once the list is on screen the person has seen what is new, so the small dot on the menu can go.
  const loaded = !!opts;
  useEffect(() => {
    if (!loaded) return;
    const t = setTimeout(() => markNewSeen(), 1500);
    return () => clearTimeout(t);
  }, [loaded, markNewSeen]);

  // The business-wide look belongs to the owner: nobody else sees (or resets) that row here.
  const rows = useMemo(
    () => allRows.filter((r) => r.scope !== "tenant" || !!opts?.can.business),
    [allRows, opts],
  );
  const scopeId =
    scope === "outlet" ? outletId : scope === "terminal" ? terminalId : "";
  const current = useMemo(
    () =>
      rows.find((r) => r.scope === scope && (r.scope_id ?? "") === scopeId) ??
      null,
    [rows, scope, scopeId],
  );
  const themeById = useMemo(
    () => new Map((opts?.themes ?? []).map((t) => [t.id, t])),
    [opts],
  );
  const nameOf = useCallback(
    (id: string) =>
      themeById.get(id)?.name ??
      THEME_DEFS.find((t) => t.id === id)?.name ??
      "A theme that is no longer available",
    [themeById],
  );

  // Show what is set for the chosen place whenever the place (or the saved data) changes.
  const draftKey = `${scope}|${scopeId}|${current?.updated_at ?? ""}|${opts?.default_theme ?? ""}`;
  const [seenKey, setSeenKey] = useState("");
  if (opts && seenKey !== draftKey) {
    setSeenKey(draftKey);
    // A saved theme that was switched off, ended or removed is not in the list any more: start from the default instead of an empty screen.
    setThemeId(
      current && themeById.has(current.theme_id)
        ? current.theme_id
        : opts.default_theme,
    );
    setAccent(current?.accent_hex ?? null);
    setFinish(current?.finish ?? "matte");
  }

  const chosen = themeById.get(themeId) ?? null;
  const custom = chosen?.def && isCustomWire(chosen.def) ? chosen.def : null;
  const derived = useMemo(
    () =>
      deriveTheme({
        id: themeId,
        accentHex: accent,
        finish,
        mode,
        fontId: opts?.font.id,
        custom,
      }),
    [themeId, accent, finish, mode, opts?.font.id, custom],
  );
  const themeColour = useMemo(
    () =>
      deriveTheme({ id: themeId, finish: "matte", mode: "light", custom })
        .accentUsed,
    [themeId, custom],
  );
  const savedMissing = !!current && !themeById.has(current.theme_id);
  const unchanged =
    !!current &&
    !savedMissing &&
    current.theme_id === themeId &&
    (current.accent_hex ?? null) === (accent ? accent.toUpperCase() : null) &&
    current.finish === finish;
  const dirty = current ? !unchanged : false;

  if (err) return <ErrorState message={err} onRetry={() => void load()} />;
  if (!opts) return <LoadingState label="Loading themes..." />;

  const available: ThemeScope[] = SCOPE_ORDER.filter((k) =>
    k === "tenant"
      ? opts.can.business
      : k === "outlet"
        ? opts.can.outlets.length > 0
        : k === "terminal"
          ? opts.terminals.length > 0
          : opts.can.personal,
  );
  const outletName = (id: string) =>
    opts.can.outlets.find((o) => o.id === id)?.name ?? "";
  const targetName =
    scope === "tenant"
      ? "the whole business"
      : scope === "user"
        ? "you"
        : scope === "outlet"
          ? outletName(outletId)
          : (opts.terminals.find((t) => t.device_id === terminalId)?.name ??
            "this counter");
  const defaultName = nameOf(opts.default_theme);
  const after = () => {
    window.dispatchEvent(new Event(THEME_REFRESH_EVENT));
    refresh();
  };
  const fail = (e: unknown, fallback: string) =>
    toast.error(
      themeErrorText(
        e instanceof ApiError ? e.code : undefined,
        e instanceof Error ? e.message || fallback : fallback,
      ),
    );

  const save = async () => {
    if (!scope) return;
    setBusy(true);
    try {
      await themeApi.assign({
        scope,
        ...(scopeId ? { scope_id: scopeId } : {}),
        theme_id: themeId,
        accent_hex: accent,
        finish,
      });
      toast.success(`${nameOf(themeId)} is now the look for ${targetName}.`);
      await load();
      after();
    } catch (e) {
      fail(e, "Could not save the theme.");
      if (e instanceof ApiError && e.code === "THEME_NOT_AVAILABLE")
        void load();
    } finally {
      setBusy(false);
    }
  };
  const clearOne = async (s: ThemeScope, id?: string, label?: string) => {
    setBusy(true);
    try {
      await themeApi.clear(s, id || undefined);
      toast.success(
        `${label ?? targetName} now follow${label === "You" || (!label && targetName === "you") ? "" : "s"} ${SCOPE_TEXT[s].above(defaultName)}.`,
      );
      await load();
      after();
    } catch (e) {
      fail(e, "Could not remove this choice.");
    } finally {
      setBusy(false);
    }
  };
  const runReset = async () => {
    if (!reset) return;
    setBusy(true);
    try {
      if (reset.kind === "row" && reset.row) {
        await themeApi.clear(reset.row.scope, reset.row.scope_id ?? undefined);
        toast.success("Back to the look of the level above.");
      } else {
        const r = await themeApi.reset(
          reset.kind === "tenant"
            ? { scope: "tenant" }
            : { scope: "outlet", outlet_id: outletId },
        );
        toast.success(
          r.cleared > 0
            ? `Done. ${r.cleared} custom ${r.cleared === 1 ? "look was" : "looks were"} removed.`
            : "Nothing was set there, so nothing changed.",
        );
      }
      setReset(null);
      await load();
      after();
    } catch (e) {
      fail(e, "Could not reset.");
    } finally {
      setBusy(false);
    }
  };

  const placeLabel = (r: Assignment) =>
    r.scope === "tenant"
      ? "Whole business"
      : r.scope === "user"
        ? "Only me"
        : r.scope === "outlet"
          ? (r.outlet_name ?? "Outlet")
          : `${opts.terminals.find((t) => t.device_id === r.scope_id)?.name ?? "Counter"}${r.outlet_name ? ` · ${r.outlet_name}` : ""}`;
  const swatch = (r: Assignment) =>
    r.accent_hex ??
    themeById.get(r.theme_id)?.def?.accent ??
    THEME_DEFS.find((t) => t.id === r.theme_id)?.accent ??
    "var(--border-color)";
  const summary = (k: ThemeScope) => {
    const r = rows.find(
      (x) =>
        x.scope === k &&
        (k === "tenant" ||
          k === "user" ||
          (k === "outlet"
            ? x.scope_id === outletId
            : x.scope_id === terminalId)),
    );
    return r
      ? `${nameOf(r.theme_id)}${r.accent_hex ? " · own colour" : ""}`
      : k === "tenant"
        ? `Funova default (${defaultName})`
        : "Follows the level above";
  };
  const newOnes = opts.themes.filter((t) => t.is_new);
  const showOutletReset =
    opts.can.outlets.length > 0 &&
    rows.some(
      (r) =>
        r.outlet_id === outletId ||
        (r.scope === "outlet" && r.scope_id === outletId),
    );
  const showTenantReset =
    opts.can.business && rows.some((r) => r.scope !== "user");

  const resetText =
    reset?.kind === "tenant"
      ? {
          title: "Reset the whole business?",
          desc: `Every outlet and counter goes back to the business look (${nameOf(rows.find((r) => r.scope === "tenant")?.theme_id ?? opts.default_theme)}). The look of the whole business and everyone's personal look stay as they are.`,
          label: "Reset everything below the business",
        }
      : reset?.kind === "outlet"
        ? {
            title: `Reset ${outletName(outletId)}?`,
            desc: "This outlet and all its counters go back to the business look. Personal looks stay as they are.",
            label: "Reset this outlet",
          }
        : {
            title: "Go back to the level above?",
            desc: reset?.row
              ? `${placeLabel(reset.row)} will follow ${SCOPE_TEXT[reset.row.scope].above(defaultName)} again.`
              : "",
            label: "Go back",
          };

  return (
    <div
      className="d-flex flex-column gap-3"
      style={{ paddingBottom: dirty ? 76 : 0 }}
    >
      <PageHeader
        badge="Appearance"
        icon={<FaPalette size={11} />}
        title="Colours and look"
        subtitle="Pick a theme for the business, an outlet, a counter, or just for yourself. The change shows on every screen that follows it."
      />

      {newOnes.length > 0 && (
        <div
          className="d-flex align-items-center gap-3 p-3"
          style={{
            borderRadius: "var(--radius-card)",
            background: "var(--brand-soft)",
            color: "var(--brand-ink)",
          }}
          role="status"
        >
          <span className="fw-bold">New</span>
          <span style={{ fontSize: "0.88rem" }}>
            {newOnes.length === 1
              ? `${newOnes[0].name} was just added.`
              : `${newOnes.length} new themes were just added: ${newOnes.map((t) => t.name).join(", ")}.`}
            {newOnes.some((t) => t.ends_on)
              ? " Some are only here for a short time."
              : ""}
          </span>
        </div>
      )}

      {available.length === 0 ? (
        <div
          className="pos-surface p-4 text-center"
          style={{ color: "var(--text-secondary)" }}
        >
          You do not have a look to change here. Ask the owner if you need a
          different theme.
        </div>
      ) : (
        <>
          <div className="pos-surface p-3 p-md-4">
            <div className="fw-bold">What do you want to change?</div>
            <div className="row g-2 mt-1">
              {available.map((k) => (
                <div key={k} className="col-12 col-sm-6 col-xl-3">
                  <button
                    type="button"
                    aria-pressed={scope === k}
                    onClick={() => setScope(k)}
                    className="w-100 h-100 text-start p-3 theme-transition d-flex gap-3"
                    style={{
                      borderRadius: "var(--radius-card)",
                      border: `2px solid ${scope === k ? "var(--accent)" : "var(--border-color)"}`,
                      background:
                        scope === k ? "var(--brand-soft)" : "var(--bg-surface)",
                      color: "var(--text-primary)",
                    }}
                  >
                    <span
                      style={{
                        width: 34,
                        height: 34,
                        borderRadius: 10,
                        display: "grid",
                        placeItems: "center",
                        flexShrink: 0,
                        background:
                          scope === k
                            ? "var(--btn-primary-bg)"
                            : "var(--bg-surface-muted)",
                        color:
                          scope === k
                            ? "var(--btn-primary-text)"
                            : "var(--text-secondary)",
                      }}
                    >
                      {SCOPE_ICON[k]}
                    </span>
                    <span style={{ minWidth: 0 }}>
                      <span className="fw-bold d-block">
                        {SCOPE_TEXT[k].title}
                      </span>
                      <span
                        className="d-block text-truncate"
                        style={{
                          fontSize: "0.78rem",
                          color:
                            scope === k
                              ? "var(--brand-ink)"
                              : "var(--text-secondary)",
                        }}
                      >
                        {summary(k)}
                      </span>
                    </span>
                  </button>
                </div>
              ))}
            </div>
            {scope === "outlet" && opts.can.outlets.length > 1 && (
              <div className="mt-3" style={{ maxWidth: 320 }}>
                <label className="form-label small fw-semibold">
                  Which outlet?
                </label>
                <Select
                  value={outletId}
                  onValueChange={setOutletId}
                  options={opts.can.outlets.map((o) => ({
                    value: o.id,
                    label: o.name,
                  }))}
                />
              </div>
            )}
            {scope === "terminal" && (
              <div className="mt-3" style={{ maxWidth: 360 }}>
                <label className="form-label small fw-semibold">
                  Which counter?
                </label>
                <Select
                  value={terminalId}
                  onValueChange={setTerminalId}
                  options={opts.terminals.map((t) => ({
                    value: t.device_id,
                    label: `${t.name} · ${outletName(t.outlet_id)}`,
                  }))}
                />
              </div>
            )}
            {scope && (
              <div
                className="mt-3"
                style={{ fontSize: "0.82rem", color: "var(--text-secondary)" }}
              >
                {SCOPE_TEXT[scope].hint}{" "}
                {savedMissing
                  ? `The saved look (${nameOf(current!.theme_id)}) is not available any more, so people see ${SCOPE_TEXT[scope].above(defaultName)}. Pick a new one below, or reset.`
                  : current
                    ? `Set to ${nameOf(current.theme_id)}${current.set_by_name ? ` by ${current.set_by_name}` : ""} on ${shortDate(current.updated_at)}.`
                    : `Nothing is chosen here, so ${targetName === "you" ? "you follow" : `${targetName} follows`} ${SCOPE_TEXT[scope].above(defaultName)}.`}
              </div>
            )}
          </div>

          {scope && (
            <div className="row g-3 align-items-start">
              <div className="col-12 col-xl-7">
                <div className="pos-surface p-3 p-md-4">
                  <div className="d-flex align-items-center justify-content-between mb-3">
                    <div className="fw-bold">Choose a theme</div>
                    <span
                      style={{
                        fontSize: "0.78rem",
                        color: "var(--text-secondary)",
                      }}
                    >
                      {opts.themes.length} available
                    </span>
                  </div>
                  <div className="row g-3">
                    {opts.themes.map((t) => (
                      <div key={t.id} className="col-12 col-sm-6 col-xxl-4">
                        <ThemeCard
                          theme={t}
                          finish={finish}
                          mode={mode}
                          fontId={opts.font.id}
                          selected={themeId === t.id}
                          onClick={() => setThemeId(t.id)}
                          badges={[
                            ...(t.id === opts.default_theme
                              ? [{ text: "Default", tone: "muted" as const }]
                              : []),
                            ...(current?.theme_id === t.id && !dirty
                              ? [{ text: "Current", tone: "brand" as const }]
                              : []),
                          ]}
                        />
                      </div>
                    ))}
                  </div>
                </div>
              </div>

              <div
                className="col-12 col-xl-5"
                style={{ position: "sticky", top: 12 }}
              >
                <div className="pos-surface p-3 p-md-4 d-flex flex-column gap-3">
                  <div className="d-flex align-items-center justify-content-between">
                    <div className="fw-bold">Preview · {nameOf(themeId)}</div>
                    <div className="df-seg-group">
                      <button
                        type="button"
                        onClick={() => setMode("light")}
                        className={`df-seg-btn ${mode === "light" ? "active" : ""}`}
                      >
                        <FaSun size={11} /> Light
                      </button>
                      <button
                        type="button"
                        onClick={() => setMode("dark")}
                        className={`df-seg-btn ${mode === "dark" ? "active" : ""}`}
                      >
                        <FaMoon size={11} /> Dark
                      </button>
                    </div>
                  </div>
                  <ThemePreview
                    themeId={themeId}
                    custom={custom}
                    accentHex={accent}
                    finish={finish}
                    mode={mode}
                    fontId={opts.font.id}
                    label="Preview of your choice"
                  />

                  <div>
                    <div className="d-flex align-items-center justify-content-between mb-1">
                      <div className="small fw-semibold">Colour</div>
                      {accent && (
                        <Button
                          size="sm"
                          variant="ghost"
                          leftIcon={<FaUndo size={10} />}
                          onClick={() => setAccent(null)}
                        >
                          Use the theme&apos;s colour
                        </Button>
                      )}
                    </div>
                    <AccentPicker
                      value={accent}
                      onChange={setAccent}
                      themeColour={themeColour}
                      adjusted={derived.adjusted}
                    />
                  </div>
                  <div>
                    <div className="small fw-semibold mb-1">Finish</div>
                    <div className="df-seg-group">
                      {(
                        [
                          ["matte", "Matte (flat, calm)"],
                          ["glossy", "Glossy (soft shine)"],
                        ] as [Finish, string][]
                      ).map(([f, label]) => (
                        <button
                          key={f}
                          type="button"
                          onClick={() => setFinish(f)}
                          className={`df-seg-btn ${finish === f ? "active" : ""}`}
                        >
                          {label}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="d-flex flex-wrap gap-2 pt-1">
                    <Button
                      onClick={() => void save()}
                      loading={busy}
                      disabled={unchanged}
                    >
                      Save for {targetName}
                    </Button>
                    {current && (
                      <Button
                        variant="secondary"
                        disabled={busy}
                        onClick={() =>
                          void clearOne(
                            scope!,
                            scopeId,
                            targetName === "you"
                              ? "You"
                              : targetName[0].toUpperCase() +
                                  targetName.slice(1),
                          )
                        }
                      >
                        Follow {SCOPE_TEXT[scope].above(defaultName)}
                      </Button>
                    )}
                  </div>
                  {scope === "user" && (
                    <div
                      style={{
                        fontSize: "0.76rem",
                        color: "var(--text-secondary)",
                      }}
                    >
                      Counters keep the look chosen for them, even when you sign
                      in there.
                    </div>
                  )}
                </div>
              </div>
            </div>
          )}

          {rows.length > 0 && (
            <div className="pos-surface p-3 p-md-4">
              <div className="d-flex flex-wrap align-items-center justify-content-between gap-2 mb-2">
                <div className="fw-bold">Where a look is set</div>
                <div className="d-flex flex-wrap gap-2">
                  {showOutletReset && (
                    <Button
                      size="sm"
                      variant="secondary"
                      disabled={busy}
                      onClick={() => setReset({ kind: "outlet" })}
                      leftIcon={<FaUndo size={10} />}
                    >
                      Reset {outletName(outletId) || "this outlet"} and its
                      counters
                    </Button>
                  )}
                  {showTenantReset && (
                    <Button
                      size="sm"
                      variant="danger-soft"
                      disabled={busy}
                      onClick={() => setReset({ kind: "tenant" })}
                      leftIcon={<FaUndo size={10} />}
                    >
                      Reset all outlets and counters
                    </Button>
                  )}
                </div>
              </div>
              <div className="table-responsive">
                <table
                  className="table align-middle mb-0"
                  style={{ fontSize: "0.86rem" }}
                >
                  <thead>
                    <tr>
                      <th>Place</th>
                      <th>Theme</th>
                      <th>Set by</th>
                      <th>On</th>
                      <th />
                    </tr>
                  </thead>
                  <tbody>
                    {rows.map((r) => {
                      const gone = !themeById.has(r.theme_id);
                      return (
                        <tr key={`${r.scope}-${r.scope_id ?? ""}`}>
                          <td>{placeLabel(r)}</td>
                          <td>
                            <span className="d-inline-flex align-items-center gap-2">
                              <span
                                style={{
                                  width: 12,
                                  height: 12,
                                  borderRadius: 99,
                                  background: swatch(r),
                                }}
                              />
                              {nameOf(r.theme_id)}
                              {r.finish === "glossy" ? " · glossy" : ""}
                              {gone && (
                                <span className="fv-chip fv-chip-warning">
                                  Not available now
                                </span>
                              )}
                            </span>
                          </td>
                          <td>{r.set_by_name ?? "-"}</td>
                          <td>{shortDate(r.updated_at)}</td>
                          <td className="text-end">
                            <Button
                              size="sm"
                              variant="ghost"
                              disabled={busy}
                              onClick={() => setReset({ kind: "row", row: r })}
                            >
                              Reset
                            </Button>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </>
      )}

      {dirty && (
        <div
          role="region"
          aria-label="Unsaved changes"
          className="d-flex flex-wrap align-items-center justify-content-between gap-2 px-3 py-2"
          style={{
            position: "fixed",
            left: "50%",
            transform: "translateX(-50%)",
            bottom: 14,
            zIndex: 1030,
            width: "min(720px, calc(100vw - 24px))",
            background: "var(--bg-surface)",
            border: "1px solid var(--border-color)",
            borderRadius: 14,
            boxShadow: "var(--shadow-md)",
          }}
        >
          <span className="fw-semibold" style={{ fontSize: "0.88rem" }}>
            You have changes that are not saved yet.
          </span>
          <span className="d-flex gap-2">
            <Button
              size="sm"
              variant="secondary"
              onClick={() => {
                setThemeId(
                  current && themeById.has(current.theme_id)
                    ? current.theme_id
                    : opts.default_theme,
                );
                setAccent(current?.accent_hex ?? null);
                setFinish(current?.finish ?? "matte");
              }}
            >
              Undo changes
            </Button>
            <Button size="sm" loading={busy} onClick={() => void save()}>
              Save for {targetName}
            </Button>
          </span>
        </div>
      )}

      <ConfirmDialog
        open={!!reset}
        title={resetText.title}
        description={resetText.desc}
        confirmLabel={resetText.label}
        danger={reset?.kind === "tenant"}
        hint="You can choose a look again at any time."
        submitting={busy}
        onCancel={() => setReset(null)}
        onConfirm={() => void runReset()}
      />
    </div>
  );
}
