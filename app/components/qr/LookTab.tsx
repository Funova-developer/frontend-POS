"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { FaCheck } from "react-icons/fa";
import type { LookPatch, LookSaved, QrApi } from "../../lib/api/qrApi";
import { ApiError } from "../../lib/apiClient";
import { useToast } from "../../context/ToastContext";
import { accentOf, DEFAULT_LOOK, LOOK_PRESETS, PALETTES, type GuestLook } from "../../lib/guestLook";
import { SAMPLE_MENU } from "../../lib/guestSample";
import { useAction } from "../../lib/useAction";
import Button from "../ui/Button";
import FormField from "../ui/FormField";
import { ErrorState, LoadingState } from "../ui/StateBoxes";
import { GuestFrame, GuestHeader, GuestMenuView } from "../guest/GuestMenu";
import { Choice, Section, Toggle } from "./shared";
import type { Lang } from "../../lib/guestText";

const FIELDS: Array<keyof LookPatch> = [
  "style", "mode", "palette", "accent_color", "background", "layout", "corners", "welcome_title", "welcome_message", "tagline", "logo_url", "show_logo", "show_item_photos",
  "show_diet_marks", "show_popular", "show_search", "show_wait_time", "default_language", "allow_language_switch", "review_url", "instagram_url", "website_url",
];
const STEPS = [["start", "Ready-made"], ["style", "Colour and style"], ["words", "Words and logo"], ["menu", "Menu page"], ["links", "Links"]] as const;
const HEX = /^#[0-9a-fA-F]{6}$/;
const HTTPS = /^https:\/\/\S+$/;

const lookOf = (s: LookSaved | LookPatch & Partial<GuestLook>): GuestLook => {
  const base = { ...DEFAULT_LOOK, ...(s as Partial<GuestLook>) } as GuestLook;
  return { ...base, accent: accentOf(base) };
};

/** The owner's studio for the guest page: ready-made looks, every choice, and a live phone preview that is the real guest page. */
export default function LookTab({ api, outletName }: { api: QrApi; outletName: string }) {
  const [saved, setSaved] = useState<LookSaved | null>(null);
  const [draft, setDraft] = useState<GuestLook | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [previewDark, setPreviewDark] = useState(false);
  const [previewLang, setPreviewLang] = useState<Lang>("en");
  const [step, setStep] = useState<(typeof STEPS)[number][0]>("start");
  const [logoUrl, setLogoUrl] = useState<string | null>(null);
  const { run, busy } = useAction();
  const toast = useToast();

  const load = useCallback(async () => {
    try { const l = await api.look(); setSaved(l); setDraft(lookOf(l)); setPreviewLang(l.default_language); setError(null); }
    catch (e) { setError(e instanceof ApiError ? e.message : "Could not load the look."); }
  }, [api]);
  useEffect(() => { const t = setTimeout(() => void load(), 0); return () => clearTimeout(t); }, [load]);
  // The logo is the one of Bill and receipt: nobody uploads it twice. It is loaded here only to show it in the preview.
  const hasLogo = saved?.brand_logo !== undefined && saved.brand_logo !== "none";
  useEffect(() => {
    if (!hasLogo) return;
    let url: string | null = null; let live = true;
    api.brandLogo().then((b) => { if (!live) return; url = URL.createObjectURL(b); setLogoUrl(url); }).catch(() => { if (live) setLogoUrl(null); });
    return () => { live = false; if (url) URL.revokeObjectURL(url); };
  }, [api, hasLogo]);

  const patch = useMemo<LookPatch>(() => {
    if (!saved || !draft) return {};
    const out: Record<string, unknown> = {};
    for (const k of FIELDS) if ((draft as unknown as Record<string, unknown>)[k] !== (saved as unknown as Record<string, unknown>)[k]) out[k] = (draft as unknown as Record<string, unknown>)[k];
    return out as LookPatch;
  }, [saved, draft]);
  const dirty = Object.keys(patch).length > 0;

  const problems = useMemo(() => {
    const p: Record<string, string> = {};
    if (!draft) return p;
    if (draft.palette === "custom" && !HEX.test(draft.accent_color ?? "")) p.accent_color = "Use a colour like #1F7A4D.";
    for (const k of ["logo_url", "review_url", "instagram_url", "website_url"] as const) if (draft[k] && !HTTPS.test(draft[k]!)) p[k] = "The link must start with https://";
    return p;
  }, [draft]);

  if (error && !draft) return <ErrorState message={error} onRetry={() => void load()} />;
  if (!draft || !saved) return <LoadingState label="Loading the look..." />;

  const set = <K extends keyof GuestLook>(k: K, v: GuestLook[K]) => setDraft((d) => (d ? { ...d, [k]: v, accent: k === "palette" || k === "accent_color" ? accentOf({ palette: k === "palette" ? (v as GuestLook["palette"]) : d.palette, accent_color: k === "accent_color" ? (v as string | null) : d.accent_color }) : d.accent } : d));
  const text = (k: "welcome_title" | "welcome_message" | "tagline" | "logo_url" | "review_url" | "instagram_url" | "website_url", v: string) => set(k, (v.trim() ? v : null) as GuestLook[typeof k]);
  const applyPreset = (p: Partial<GuestLook>) => setDraft((d) => { if (!d) return d; const n = { ...d, ...p } as GuestLook; return { ...n, accent: accentOf(n) }; });

  const save = async () => {
    if (Object.keys(problems).length) { toast.warning("Fix the red parts first.", "Not saved"); return; }
    const ok = await run(() => api.saveLook(patch, saved.version), {
      success: "Guests see the new look the next time they open the menu.", successTitle: "Saved", silent: true,
      onError: (m, e) => { toast.error(e instanceof ApiError && e.code === "LOOK_VERSION_CONFLICT" ? "Someone else saved a look a moment ago. The latest is loaded, please check and save again." : m, "Not saved"); if (e instanceof ApiError && e.code === "LOOK_VERSION_CONFLICT") void load(); },
    });
    if (ok) { setSaved(ok); setDraft(lookOf(ok)); toast.success("Guests see the new look the next time they open the menu.", "Saved"); }
  };

  const resolvedDark = draft.mode === "dark" ? true : draft.mode === "light" ? false : previewDark;
  const swatch = (hex: string, on: boolean, name: string, click: () => void) => (
    <button key={name} type="button" aria-label={name} aria-pressed={on} onClick={click} title={name}
      style={{ width: 38, height: 38, borderRadius: 99, background: hex, border: on ? "3px solid var(--text-primary)" : "2px solid var(--border-color)", display: "grid", placeItems: "center", color: "#fff", padding: 0 }}>
      {on ? <FaCheck size={12} /> : null}
    </button>
  );

  return (
    <div className="row g-4">
      <div className="col-12 col-xl-7">
        <div className="d-flex flex-wrap gap-2 mb-3" role="tablist" aria-label="Parts of the look">
          {STEPS.map(([id, label]) => <button key={id} type="button" role="tab" aria-selected={step === id} className={`pos-pill ${step === id ? "active" : ""}`} onClick={() => setStep(id)}>{label}</button>)}
        </div>
        {step === "start" && (
        <Section title="Start from a ready-made look" subtitle="Pick one, then change anything you like below.">
          <div className="row g-2">
            {LOOK_PRESETS.map((p) => {
              const l = lookOf({ ...draft, ...p.look } as GuestLook);
              return (
                <div className="col-6 col-md-4" key={p.id}>
                  <button type="button" className="w-100 text-start rounded-3 border p-2" style={{ background: "var(--bg-surface)" }} onClick={() => applyPreset(p.look)}>
                    <span className="d-flex gap-1 mb-2" aria-hidden>
                      <span style={{ flex: 1, height: 34, borderRadius: 8, background: l.mode === "dark" ? "#151c25" : "#fff", border: "1px solid var(--border-color)" }} />
                      <span style={{ width: 34, height: 34, borderRadius: 8, background: l.accent }} />
                    </span>
                    <span className="d-block fw-semibold" style={{ fontSize: "0.84rem" }}>{p.name}</span>
                    <span className="d-block text-secondary" style={{ fontSize: "0.72rem" }}>{p.hint}</span>
                  </button>
                </div>
              );
            })}
          </div>
        </Section>
        )}

        {step === "style" && (
        <Section title="Look and feel">
          <FormField label="Style">{() => <Choice label="Style" value={draft.style} onChange={(v) => set("style", v)} options={[
            { value: "glass", label: "Glass", help: "Frosted, see-through cards" }, { value: "glossy", label: "Glossy", help: "Shiny buttons and cards" },
            { value: "matte", label: "Matte", help: "Flat and calm" }, { value: "classic", label: "Classic", help: "Plain white, thin lines" }]} />}</FormField>
          <div className="mt-3"><FormField label="Light or dark">{() => <Choice label="Mode" value={draft.mode} onChange={(v) => set("mode", v)} options={[
            { value: "light", label: "Light" }, { value: "dark", label: "Dark" }, { value: "auto", label: "Follow the guest's phone" }]} />}</FormField></div>
          <div className="mt-3"><FormField label="Main colour" error={problems.accent_color}>{() => (
            <div className="d-flex flex-wrap align-items-center gap-2">
              {PALETTES.map((p) => swatch(p.accent, draft.palette === p.id, p.name, () => set("palette", p.id)))}
              {swatch(draft.palette === "custom" && HEX.test(draft.accent_color ?? "") ? draft.accent_color! : "conic-gradient(red, yellow, lime, aqua, blue, magenta, red)", draft.palette === "custom", "Your own colour", () => { set("palette", "custom"); if (!draft.accent_color) set("accent_color", draft.accent); })}
              {draft.palette === "custom" && (
                <>
                  <input type="color" aria-label="Pick a colour" value={HEX.test(draft.accent_color ?? "") ? draft.accent_color! : "#1F7A4D"} onChange={(e) => set("accent_color", e.target.value.toUpperCase())} style={{ width: 44, height: 38, border: 0, background: "none", padding: 0 }} />
                  <input className="fv-input" style={{ width: 120 }} value={draft.accent_color ?? ""} maxLength={7} onChange={(e) => set("accent_color", e.target.value.toUpperCase())} aria-label="Colour code" />
                </>
              )}
            </div>
          )}</FormField></div>
          <div className="mt-3"><FormField label="Dishes are shown as">{() => <Choice label="Layout" value={draft.layout} onChange={(v) => set("layout", v)} options={[
            { value: "list", label: "A simple list", help: "Fast to scan, no pictures" }, { value: "grid", label: "Two columns", help: "More dishes on screen" }, { value: "cards", label: "Big cards", help: "Best for showing off dishes" }]} />}</FormField></div>
          <div className="row g-3 mt-0">
            <div className="col-12 col-md-6"><FormField label="Corners">{() => <Choice label="Corners" value={draft.corners} onChange={(v) => set("corners", v)} options={[
              { value: "sharp", label: "Sharp" }, { value: "soft", label: "Soft" }, { value: "round", label: "Round" }]} />}</FormField></div>
            <div className="col-12 col-md-6"><FormField label="Background">{() => <Choice label="Background" value={draft.background} onChange={(v) => set("background", v)} options={[
              { value: "gradient", label: "Soft colour glow" }, { value: "solid", label: "Plain" }]} />}</FormField></div>
          </div>
        </Section>
        )}

        {step === "words" && (
        <Section title="Your words and logo" subtitle="Shown at the top of the guest page.">
          <div className="row g-3">
            <div className="col-12 col-md-6"><FormField label="Welcome title" optional hint="Empty: your outlet name.">{(p) => <input className="fv-input" {...p} maxLength={60} value={draft.welcome_title ?? ""} placeholder={outletName} onChange={(e) => text("welcome_title", e.target.value)} />}</FormField></div>
            <div className="col-12 col-md-6"><FormField label="Short line under the name" optional>{(p) => <input className="fv-input" {...p} maxLength={80} value={draft.tagline ?? ""} placeholder="Pure veg · Since 1998" onChange={(e) => text("tagline", e.target.value)} />}</FormField></div>
            <div className="col-12"><FormField label="Welcome message" optional>{(p) => <input className="fv-input" {...p} maxLength={200} value={draft.welcome_message ?? ""} placeholder="Order here and we will bring it to your table." onChange={(e) => text("welcome_message", e.target.value)} />}</FormField></div>
            <div className="col-12">
              <div className="d-flex align-items-center gap-3 rounded-3 p-3" style={{ background: "var(--bg-surface-muted)" }}>
                {logoUrl ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={logoUrl} alt="Your logo" style={{ width: 56, height: 56, objectFit: "contain", background: "#fff", borderRadius: 10, border: "1px solid var(--border-color)" }} />
                ) : <div style={{ width: 56, height: 56, borderRadius: 10, display: "grid", placeItems: "center", background: "var(--accent-soft)", fontWeight: 800 }}>{outletName.trim().charAt(0).toUpperCase() || "F"}</div>}
                <div className="small">
                  {draft.logo_url ? <Button size="sm" variant="secondary" className="float-end ms-2" onClick={() => set("logo_url", null)}>Use the bill logo</Button> : null}
                  <div className="fw-semibold">{hasLogo ? "Your bill logo is used here" : "No logo yet"}</div>
                  <div className="text-secondary">{hasLogo ? "It is the logo from Bill and receipt, so you set it only once. To change or remove it, use that page." : "Add your logo once under Bill and receipt, and it shows here, on the bill and on the guest page. Until then the first letter of your name is shown."}</div>
                </div>
              </div>
            </div>
          </div>
          <Toggle label="Show the logo" checked={draft.show_logo} onChange={(v) => set("show_logo", v)} />
        </Section>
        )}

        {step === "menu" && (
        <Section title="What is on the menu page">
          <Toggle label="Search box" checked={draft.show_search} onChange={(v) => set("show_search", v)} />
          <Toggle label="Popular dishes on top" checked={draft.show_popular} onChange={(v) => set("show_popular", v)} />
          <Toggle label="Veg and non-veg marks" checked={draft.show_diet_marks} onChange={(v) => set("show_diet_marks", v)} />
          <Toggle label="Dish pictures" help="Shown for dishes that have a picture. Guest pictures are not switched on yet, so nothing changes today." checked={draft.show_item_photos} onChange={(v) => set("show_item_photos", v)} />
          <Toggle label="Kitchen waiting time" help="Tells guests how long food takes right now." checked={draft.show_wait_time} onChange={(v) => set("show_wait_time", v)} />
          <Toggle label="Let guests change the language (English / Hindi)" checked={draft.allow_language_switch} onChange={(v) => set("allow_language_switch", v)} />
          <div className="mt-2"><FormField label="Starts in">{() => <Choice label="Language" value={draft.default_language} onChange={(v) => { set("default_language", v); setPreviewLang(v); }} options={[{ value: "en", label: "English" }, { value: "hi", label: "हिन्दी" }]} />}</FormField></div>
        </Section>
        )}

        {step === "links" && (
        <Section title="Links" subtitle="Optional. A guest who gives 4 or 5 stars is sent to your review link.">
          <div className="row g-3">
            <div className="col-12"><FormField label="Google review link" optional error={problems.review_url}>{(p) => <input className="fv-input" {...p} value={draft.review_url ?? ""} placeholder="https://g.page/r/..." onChange={(e) => text("review_url", e.target.value)} />}</FormField></div>
            <div className="col-12 col-md-6"><FormField label="Instagram" optional error={problems.instagram_url}>{(p) => <input className="fv-input" {...p} value={draft.instagram_url ?? ""} placeholder="https://instagram.com/..." onChange={(e) => text("instagram_url", e.target.value)} />}</FormField></div>
            <div className="col-12 col-md-6"><FormField label="Website" optional error={problems.website_url}>{(p) => <input className="fv-input" {...p} value={draft.website_url ?? ""} placeholder="https://..." onChange={(e) => text("website_url", e.target.value)} />}</FormField></div>
          </div>
        </Section>
        )}

        <div className="d-flex flex-wrap gap-2 position-sticky bottom-0 py-3 px-1" style={{ background: "var(--bg-surface)", borderTop: "1px solid var(--border-color)", zIndex: 5 }}>
          <Button loading={busy} disabled={!dirty} onClick={() => void save()}>Save the look</Button>
          <Button variant="secondary" disabled={!dirty || busy} onClick={() => setDraft(lookOf(saved))}>Undo changes</Button>
          {dirty && <span className="align-self-center text-secondary small">You have changes that are not saved.</span>}
        </div>
      </div>

      <div className="col-12 col-xl-5">
        <div className="position-sticky" style={{ top: 12 }}>
          <div className="d-flex flex-wrap justify-content-center gap-2 mb-2">
            {draft.mode === "auto" && <button type="button" className="pos-pill" onClick={() => setPreviewDark((v) => !v)} aria-pressed={previewDark}>{previewDark ? "Phone is in dark mode" : "Phone is in light mode"}</button>}
            <button type="button" className="pos-pill" onClick={() => setPreviewLang((l) => (l === "en" ? "hi" : "en"))}>{previewLang === "en" ? "English" : "हिन्दी"}</button>
          </div>
          <div className="g-preview-phone" aria-label="Preview of the guest page">
            <div className="g-preview-screen">
              <GuestFrame look={draft} dark={resolvedDark} lang={previewLang}>
                <GuestHeader look={draft} lang={previewLang} setLang={setPreviewLang} outletName={outletName} where="Table 4 · Ground floor" logoSrc={logoUrl} />
                <GuestMenuView look={draft} lang={previewLang} menu={SAMPLE_MENU} qtyOf={(id) => (id === "i1" ? 1 : 0)} raised canOrder onPick={() => undefined} onQuick={() => undefined} kitchenNote="Ready in about 15 min" />
                <div className="g-bar"><div className="g-basketbtn"><span className="g-grow">1 {previewLang === "hi" ? "आइटम" : "item"}<small>₹240</small></span><span>{previewLang === "hi" ? "टोकरी देखें" : "View basket"} ›</span></div></div>
              </GuestFrame>
            </div>
          </div>
          <p className="text-secondary text-center small mt-2 mb-0">This is the real guest page with sample dishes. Scroll it.</p>
        </div>
      </div>
    </div>
  );
}
