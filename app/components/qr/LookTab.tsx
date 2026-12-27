"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { FaCheck } from "react-icons/fa";
import type { LookPatch, LookSaved, QrApi } from "../../lib/api/qrApi";
import { ApiError } from "../../lib/apiClient";
import { useToast } from "../../context/ToastContext";
import { prepareBannerPhoto } from "../../lib/bannerImage";
import { accentOf, DEFAULT_LOOK, guestClass, LOOK_PRESETS, lookVars, newBannerId, PALETTES, type Banner, type GuestLook } from "../../lib/guestLook";
import { SAMPLE_MENU } from "../../lib/guestSample";
import { formatRupees } from "../../lib/money.ts";
import { useAction } from "../../lib/useAction";
import Button from "../ui/Button";
import FormField from "../ui/FormField";
import { ErrorState, LoadingState } from "../ui/StateBoxes";
import { GuestFrame, GuestHeader, GuestMenuView } from "../guest/GuestMenu";
import { GuestBanners, GuestWelcome } from "../guest/GuestExtras";
import type { GuestOffer } from "../../lib/api/guestApi";
import { Choice, Section, Toggle } from "./shared";
import type { Lang } from "../../lib/guestText";

const FIELDS: Array<keyof LookPatch> = [
  "style", "mode", "palette", "accent_color", "background", "layout", "corners", "welcome_title", "welcome_message", "tagline", "logo_url", "show_logo", "show_item_photos",
  "show_diet_marks", "show_popular", "show_search", "show_wait_time", "default_language", "allow_language_switch", "review_url", "instagram_url", "website_url",
  "welcome_style", "welcome_seconds", "banners", "show_offers", "offer_codes",
];
/** What is compared and sent: a banner's picture version only comes from the server, so it is left out. */
const plain = (k: string, v: unknown): string => JSON.stringify(k === "banners" ? (v as Banner[]).map((b) => ({ id: b.id, title: b.title, text: b.text, button_label: b.button_label, button_url: b.button_url, tone: b.tone })) : v);
const STEPS = [["start", "Ready-made"], ["style", "Colour and style"], ["words", "Words and logo"], ["welcome", "Welcome animation"], ["banners", "Banners and offers"], ["menu", "Menu page"], ["links", "Links"]] as const;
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
  const [pics, setPics] = useState<Record<string, string>>({});
  const picKeys = useRef<Record<string, string>>({});
  const [coupons, setCoupons] = useState<Array<{ code: string; name: string; kind: "percent" | "amount"; value: number; min_bill_paise: number; ends_at: string | null }> | null>(null);
  const [playing, setPlaying] = useState(0);
  const [picBusy, setPicBusy] = useState<string | null>(null);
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

  // The pictures of the saved banners, for the preview (they are behind the staff login, so they are fetched with it).
  useEffect(() => {
    if (!saved) return;
    let live = true;
    for (const b of saved.banners) {
      if (!b.image_rev || picKeys.current[b.id] === b.image_rev) continue;
      picKeys.current[b.id] = b.image_rev;
      api.bannerImage(b.id).then((blob) => { if (live) setPics((p) => ({ ...p, [b.id]: URL.createObjectURL(blob) })); }).catch(() => { delete picKeys.current[b.id]; });
    }
    return () => { live = false; };
  }, [api, saved]);
  useEffect(() => { api.lookCoupons().then((r) => setCoupons(r.data)).catch(() => setCoupons([])); }, [api]);
  const picsRef = useRef(pics);
  useEffect(() => { picsRef.current = pics; }, [pics]);
  useEffect(() => () => { for (const u of Object.values(picsRef.current)) URL.revokeObjectURL(u); }, []);

  const patch = useMemo<LookPatch>(() => {
    if (!saved || !draft) return {};
    const out: Record<string, unknown> = {};
    const d = draft as unknown as Record<string, unknown>; const sv = saved as unknown as Record<string, unknown>;
    for (const k of FIELDS) if (plain(k, d[k]) !== plain(k, sv[k])) out[k] = k === "banners" ? (d[k] as Banner[]).map((b) => ({ id: b.id, title: b.title ?? null, text: b.text ?? null, button_label: b.button_label ?? null, button_url: b.button_url ?? null, tone: b.tone })) : d[k];
    return out as LookPatch;
  }, [saved, draft]);
  const dirty = Object.keys(patch).length > 0;

  const problems = useMemo(() => {
    const p: Record<string, string> = {};
    if (!draft) return p;
    if (draft.palette === "custom" && !HEX.test(draft.accent_color ?? "")) p.accent_color = "Use a colour like #1F7A4D.";
    for (const k of ["logo_url", "review_url", "instagram_url", "website_url"] as const) if (draft[k] && !HTTPS.test(draft[k]!)) p[k] = "The link must start with https://";
    draft.banners.forEach((b, i) => {
      if (b.button_url && !HTTPS.test(b.button_url)) p[`banner_${i}_url`] = "The link must start with https://";
      if (!b.title?.trim() && !b.text?.trim() && !b.image_rev) p[`banner_${i}`] = "Add a picture or some words, or remove this banner.";
    });
    return p;
  }, [draft]);

  if (error && !draft) return <ErrorState message={error} onRetry={() => void load()} />;
  if (!draft || !saved) return <LoadingState label="Loading the look..." />;

  const set = <K extends keyof GuestLook>(k: K, v: GuestLook[K]) => setDraft((d) => (d ? { ...d, [k]: v, accent: k === "palette" || k === "accent_color" ? accentOf({ palette: k === "palette" ? (v as GuestLook["palette"]) : d.palette, accent_color: k === "accent_color" ? (v as string | null) : d.accent_color }) : d.accent } : d));
  const text = (k: "welcome_title" | "welcome_message" | "tagline" | "logo_url" | "review_url" | "instagram_url" | "website_url", v: string) => set(k, (v.trim() ? v : null) as GuestLook[typeof k]);
  const applyPreset = (p: Partial<GuestLook>) => setDraft((d) => { if (!d) return d; const n = { ...d, ...p } as GuestLook; return { ...n, accent: accentOf(n) }; });

  const setBanners = (fn: (b: Banner[]) => Banner[]) => setDraft((d) => (d ? { ...d, banners: fn(d.banners) } : d));
  const editBanner = (id: string, ch: Partial<Banner>) => setBanners((bs) => bs.map((b) => (b.id === id ? { ...b, ...ch } : b)));
  const addBanner = () => setBanners((bs) => (bs.length >= 8 ? bs : [...bs, { id: newBannerId(), title: null, text: null, button_label: null, button_url: null, tone: "accent", image_rev: null }]));
  const moveBanner = (i: number, d: -1 | 1) => setBanners((bs) => { const j = i + d; if (j < 0 || j >= bs.length) return bs; const n = [...bs]; [n[i], n[j]] = [n[j], n[i]]; return n; });
  const pickPicture = async (id: string, file: File | undefined) => {
    if (!file) return;
    setPicBusy(id);
    try {
      const ready = await prepareBannerPhoto(file);
      const r = await api.putBannerImage(id, ready);
      picKeys.current[id] = r.image_rev ?? "";
      setPics((p) => ({ ...p, [id]: URL.createObjectURL(ready) }));
      editBanner(id, { image_rev: r.image_rev });
    } catch (e) { toast.error(e instanceof Error ? e.message : "The picture could not be added.", "Picture not added"); }
    finally { setPicBusy(null); }
  };
  const dropPicture = async (id: string) => {
    setPicBusy(id);
    try { await api.deleteBannerImage(id).catch((e) => { if (!(e instanceof ApiError && e.status === 404)) throw e; }); delete picKeys.current[id]; setPics((p) => { const n = { ...p }; delete n[id]; return n; }); editBanner(id, { image_rev: null }); }
    catch (e) { toast.error(e instanceof Error ? e.message : "The picture could not be removed.", "Not removed"); }
    finally { setPicBusy(null); }
  };
  const toggleOffer = (code: string) => set("offer_codes", draft.offer_codes.includes(code) ? draft.offer_codes.filter((c) => c !== code) : draft.offer_codes.length >= 6 ? draft.offer_codes : [...draft.offer_codes, code]);
  const previewOffers: GuestOffer[] = (coupons ?? []).filter((c) => draft.offer_codes.includes(c.code))
    .map((c) => ({ code: c.code, name: c.name, description: null, kind: c.kind, value: c.value, max_discount_paise: null, min_bill_paise: c.min_bill_paise, ends_at: c.ends_at }));
  const replay = () => { setStep("welcome"); document.querySelector(".g-preview-screen")?.scrollTo({ top: 0 }); setPlaying((n) => n + 1); };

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

        {step === "welcome" && (
        <Section title="Welcome animation" subtitle="Plays for a moment when a guest scans the table QR. A tap skips it. It plays once per visit.">
          <FormField label="How it opens">{() => <Choice label="Welcome animation" value={draft.welcome_style} onChange={(v) => set("welcome_style", v)} options={[
            { value: "curtain", label: "Curtain", help: "Two halves slide apart" }, { value: "fade", label: "Fade", help: "Soft and quick" },
            { value: "zoom", label: "Zoom", help: "Your logo zooms away" }, { value: "off", label: "Off", help: "Straight to the menu" }]} />}</FormField>
          {draft.welcome_style !== "off" && (
            <div className="mt-3 d-flex flex-wrap align-items-center gap-3">
              <label className="small fw-semibold" htmlFor="w-secs">Stays for {draft.welcome_seconds} seconds</label>
              <input id="w-secs" type="range" min={1} max={8} value={draft.welcome_seconds} onChange={(e) => set("welcome_seconds", Number(e.target.value))} style={{ maxWidth: 220 }} />
              <Button size="sm" variant="secondary" onClick={replay}>Play it in the phone</Button>
            </div>
          )}
          <p className="text-secondary small mt-3 mb-0">It shows your logo from Bill and receipt, the welcome title, your short line and the table name. Change those under Words and logo.</p>
        </Section>
        )}

        {step === "banners" && (
        <>
        <Section title="Banners and posts" subtitle="Shown at the top of the menu, one after the other. Use them for today's special, an event, a festival offer or a thank-you note.">
          {draft.banners.length === 0 && <p className="text-secondary small">No banner yet. Add one with a picture and a few words.</p>}
          {draft.banners.map((b, i) => (
            <div key={b.id} className="rounded-3 border p-3 mb-3" style={{ background: "var(--bg-surface)" }}>
              <div className="d-flex align-items-center gap-2 mb-2">
                <strong className="me-auto">Banner {i + 1}</strong>
                <Button size="sm" variant="secondary" disabled={i === 0} onClick={() => moveBanner(i, -1)} aria-label="Move up">↑</Button>
                <Button size="sm" variant="secondary" disabled={i === draft.banners.length - 1} onClick={() => moveBanner(i, 1)} aria-label="Move down">↓</Button>
                <Button size="sm" variant="secondary" onClick={() => setBanners((bs) => bs.filter((x) => x.id !== b.id))}>Remove</Button>
              </div>
              <div className="d-flex flex-wrap gap-3 align-items-start">
                <div style={{ width: 168, height: 84, borderRadius: 12, overflow: "hidden", background: "var(--bg-surface-muted)", display: "grid", placeItems: "center", flex: "none", border: "1px solid var(--border-color)" }}>
                  {pics[b.id] && b.image_rev ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={pics[b.id]} alt="" style={{ width: "100%", height: "100%", objectFit: "cover" }} />
                  ) : <span className="text-secondary small px-2 text-center">No picture</span>}
                </div>
                <div className="d-flex flex-column gap-2">
                  <label className={`pos-pill ${picBusy === b.id ? "disabled" : ""}`} style={{ cursor: "pointer" }}>
                    {picBusy === b.id ? "Working..." : b.image_rev ? "Change picture" : "Add a picture"}
                    <input type="file" accept="image/png,image/jpeg,image/webp" hidden disabled={picBusy === b.id} onChange={(e) => { void pickPicture(b.id, e.target.files?.[0]); e.target.value = ""; }} />
                  </label>
                  {b.image_rev && <button type="button" className="pos-pill" disabled={picBusy === b.id} onClick={() => void dropPicture(b.id)}>Remove picture</button>}
                  <span className="text-secondary" style={{ fontSize: "0.72rem" }}>A wide picture works best (about 1200 x 600).</span>
                </div>
              </div>
              <div className="row g-2 mt-1">
                <div className="col-12 col-md-6"><FormField label="Big words" optional>{(p) => <input className="fv-input" {...p} maxLength={60} value={b.title ?? ""} placeholder="Sunday brunch" onChange={(e) => editBanner(b.id, { title: e.target.value.trim() ? e.target.value : null })} />}</FormField></div>
                <div className="col-12 col-md-6"><FormField label="Small line" optional>{(p) => <input className="fv-input" {...p} maxLength={160} value={b.text ?? ""} placeholder="Live music, 11 am to 3 pm" onChange={(e) => editBanner(b.id, { text: e.target.value.trim() ? e.target.value : null })} />}</FormField></div>
                <div className="col-12 col-md-4"><FormField label="Button words" optional>{(p) => <input className="fv-input" {...p} maxLength={24} value={b.button_label ?? ""} placeholder="Book a table" onChange={(e) => editBanner(b.id, { button_label: e.target.value.trim() ? e.target.value : null })} />}</FormField></div>
                <div className="col-12 col-md-8"><FormField label="Button link" optional error={problems[`banner_${i}_url`]}>{(p) => <input className="fv-input" {...p} value={b.button_url ?? ""} placeholder="https://..." onChange={(e) => editBanner(b.id, { button_url: e.target.value.trim() ? e.target.value.trim() : null })} />}</FormField></div>
                <div className="col-12"><FormField label="Colour when there is no picture">{() => <Choice label="Banner colour" value={b.tone} onChange={(v) => editBanner(b.id, { tone: v })} options={[
                  { value: "accent", label: "Your colour" }, { value: "dark", label: "Dark" }, { value: "light", label: "Light" }]} />}</FormField></div>
              </div>
              {problems[`banner_${i}`] && <div className="text-danger small mt-2">{problems[`banner_${i}`]}</div>}
            </div>
          ))}
          <Button variant="secondary" disabled={draft.banners.length >= 8} onClick={addBanner}>{draft.banners.length ? "Add another banner" : "Add a banner"}</Button>
          {draft.banners.length >= 8 && <span className="text-secondary small ms-2">8 is the most.</span>}
        </Section>
        <Section title="Offers" subtitle="Tick the coupons to show on the page. A guest taps one to put it on the basket.">
          <Toggle label="Show offers on the menu page" checked={draft.show_offers} onChange={(v) => set("show_offers", v)} />
          {draft.show_offers && (coupons === null ? <p className="text-secondary small mt-2">Loading your coupons...</p> : coupons.length === 0 ? (
            <p className="text-secondary small mt-2">You have no coupon for everyone yet. Make one under Customers, then come back and tick it here.</p>
          ) : coupons.map((c) => (
            <Toggle key={c.code} label={`${c.name} (${c.code})`} help={`${c.kind === "percent" ? `${c.value / 100}% off` : `${formatRupees(c.value)} off`}${c.min_bill_paise ? ` · min bill ${formatRupees(c.min_bill_paise)}` : ""}${c.ends_at ? ` · till ${new Date(c.ends_at).toLocaleDateString()}` : ""}`}
              checked={draft.offer_codes.includes(c.code)} onChange={() => toggleOffer(c.code)} />
          )))}
          {draft.offer_codes.length >= 6 && <p className="text-secondary small mt-2 mb-0">6 offers is the most.</p>}
        </Section>
        </>
        )}

        {step === "menu" && (
        <Section title="What is on the menu page">
          <Toggle label="Search box" checked={draft.show_search} onChange={(v) => set("show_search", v)} />
          <Toggle label="Popular dishes on top" checked={draft.show_popular} onChange={(v) => set("show_popular", v)} />
          <Toggle label="Veg and non-veg marks" checked={draft.show_diet_marks} onChange={(v) => set("show_diet_marks", v)} />
          <Toggle label="Dish pictures" help="Shown for dishes that have a picture (set on the menu page)." checked={draft.show_item_photos} onChange={(v) => set("show_item_photos", v)} />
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
            <div className="g-preview-wrap">
              {playing > 0 && draft.welcome_style !== "off" && (
                <GuestWelcome key={playing} inline look={draft} name={outletName} logoSrc={logoUrl} where="Table 4 · Ground floor" lang={previewLang} onDone={() => setPlaying(0)} />
              )}
            <div className="g-preview-screen">
              <GuestFrame look={draft} dark={resolvedDark} lang={previewLang}>
                <GuestHeader look={draft} lang={previewLang} setLang={setPreviewLang} outletName={outletName} where="Table 4 · Ground floor" logoSrc={logoUrl} />
                <GuestMenuView top={<>
                  <GuestBanners banners={draft.banners} srcOf={(b) => pics[b.id] ?? null} lang={previewLang} offers={draft.show_offers ? previewOffers : []} onApply={() => undefined} />
                </>} look={draft} lang={previewLang} menu={SAMPLE_MENU} qtyOf={(id) => (id === "i1" ? 1 : 0)} raised canOrder onPick={() => undefined} onQuick={() => undefined} kitchenNote="Ready in about 15 min" />
              </GuestFrame>
            </div>
            <div className={`${guestClass(draft, resolvedDark)} g-preview-dock`} style={lookVars(draft, resolvedDark)} aria-hidden>
              <div className="g-bar">
                <div className="g-basketbtn"><span className="g-bk-count">1</span><span className="g-grow">1 {previewLang === "hi" ? "आइटम" : "item"}<small>₹240</small></span><span className="g-bk-go">{previewLang === "hi" ? "टोकरी देखें" : "View basket"} ›</span></div>
                <nav className="g-nav">{(["🍴", "🧾", "💳", "🛎️"] as const).map((e, i) => <button type="button" role="tab" tabIndex={-1} key={e} aria-selected={i === 0}><span style={{ fontSize: "1.15rem" }}>{e}</span>{["Menu", "Orders", "Bill", "Help"][i]}</button>)}</nav>
              </div>
            </div>
            </div>
          </div>
          <p className="text-secondary text-center small mt-2 mb-0">This is the real guest page with sample dishes. Scroll it.</p>
        </div>
      </div>
    </div>
  );
}
