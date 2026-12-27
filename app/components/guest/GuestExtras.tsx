"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import type { GuestOffer } from "../../lib/api/guestApi";
import type { Banner, GuestLook } from "../../lib/guestLook";
import { lookVars } from "../../lib/guestLook";
import { rs, tr, type Lang } from "../../lib/guestText";

/** The parts that make the page the restaurant's own: the logo, the animated opening, banners and posts, and offers. Shared by the real page and the Look studio preview. */

/** A logo that never shows a broken picture: when it cannot be loaded, the first letter of the restaurant is shown instead. */
export function Logo({ src, name, className = "g-logo" }: { src: string | null; name: string; className?: string }) {
  const [bad, setBad] = useState<string | null>(null);
  if (!src || bad === src) return <div className={`${className} g-logo-mono`} aria-hidden>{name.trim().charAt(0).toUpperCase() || "F"}</div>;
  // The logo of Bill and receipt comes from the server (or a link the owner pasted): a plain img tag is right for it.
  // eslint-disable-next-line @next/next/no-img-element
  return <img className={className} src={src} alt={name} onError={() => setBad(src)} />;
}

/** A picture that never shows a broken icon: if it cannot be loaded it is asked for once more, then `fallback` is shown (nothing by default). The address goes to the browser console so a problem can be traced. */
export function Pic({ src, className, fallback = null }: { src: string; className?: string; fallback?: React.ReactNode }) {
  const [tries, setTries] = useState<{ src: string; n: number }>({ src, n: 0 });
  const n = tries.src === src ? tries.n : 0;
  if (n >= 2) return <>{fallback}</>;
  // eslint-disable-next-line @next/next/no-img-element
  return <img key={n} className={className} src={n ? `${src}${src.includes("?") ? "&" : "?"}r=${n}` : src} alt="" loading="lazy" onError={() => { console.warn("[guest] picture did not load:", src.replace(/token=[^&]+/, "token=…")); window.setTimeout(() => setTries({ src, n: n + 1 }), n ? 0 : 1200); }} />;
}

/** The opening: logo, name, table. It plays once per visit, a tap skips it, and it never blocks the menu from loading underneath. */
export function GuestWelcome({ look, name, logoSrc, where, lang, inline, onDone }: {
  look: GuestLook; name: string; logoSrc: string | null; where: string | null; lang: Lang; inline?: boolean; onDone: () => void;
}) {
  const t = tr(lang);
  const done = useRef(onDone);
  useEffect(() => { done.current = onDone; });
  const secs = Math.min(8, Math.max(1, look.welcome_seconds || 3));
  useEffect(() => {
    const reduce = typeof window !== "undefined" && window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    const id = window.setTimeout(() => done.current(), reduce ? 700 : secs * 1000 + 80);
    return () => window.clearTimeout(id);
  }, [secs]);
  const title = look.welcome_title?.trim() || name;
  const [place, floor] = (where ?? "").split(" · ");
  return (
    <div className={`g-welcome g-w-${look.welcome_style}${inline ? " inline" : ""}`} style={{ ...lookVars(look, false), "--w-dur": `${secs}s` } as React.CSSProperties} role="presentation" onClick={() => done.current()}>
      {look.welcome_style === "curtain" && <><i className="g-w-panel l" aria-hidden /><i className="g-w-panel r" aria-hidden /></>}
      <i className="g-w-glow" aria-hidden /><i className="g-w-glow two" aria-hidden />
      <div className="g-w-body">
        <div className="g-w-badge"><Logo src={look.show_logo ? look.logo_url || logoSrc : null} name={name} className="g-w-logo" /></div>
        <h1 className="g-w-title">{title}</h1>
        {look.tagline && <div className="g-w-sub">{look.tagline}</div>}
        {look.welcome_message && <p className="g-w-msg">{look.welcome_message}</p>}
        {where && <div className="g-w-chip"><b>{place}</b>{floor ? <span>{floor}</span> : null}</div>}
      </div>
      <div className="g-w-foot" aria-hidden><div className="g-w-bar"><i /></div><div className="g-w-skip">{t("tapSkip")}</div></div>
    </div>
  );
}

type Slide = { kind: "banner"; id: string; b: Banner } | { kind: "offer"; id: string; o: GuestOffer };

export type OfferGroup = "festival" | "birthday" | "anniversary" | "meals" | "general";
const FLAVOURS: Array<[RegExp, string, string, OfferGroup]> = [
  [/birth ?day|b-?day|जन्मदिन/i, "🎂", "birthday", "birthday"],
  [/anniversar|सालगिरह/i, "💞", "love", "anniversary"],
  [/diwali|deepavali|dhanteras|दिवाली|दीवाली/i, "🪔", "gold", "festival"],
  [/holi|होली/i, "🎨", "holi", "festival"],
  [/\beid\b|ramzan|ramadan|ईद/i, "🌙", "night", "festival"],
  [/christmas|xmas|new ?year|nye|क्रिसमस/i, "🎄", "cool", "festival"],
  [/navratri|dussehra|दशहरा|नवरात्र|raksha|rakhi|राखी/i, "🎉", "gold", "festival"],
  [/festiv|festival|त्योहार|उत्सव|mega|bumper/i, "🎉", "party", "festival"],
  [/breakfast|brunch|नाश्ता/i, "🥐", "sun", "meals"],
  [/lunch|लंच/i, "🍱", "sun", "meals"],
  [/dinner|डिनर/i, "🍽️", "night", "meals"],
  [/weekend|sunday|saturday|happy ?hour|वीकेंड/i, "🍹", "party", "meals"],
];
/** A festival, birthday or anniversary offer gets its own colours and picture from the words the owner used; every other offer wears the restaurant's colour. */
export const offerFlavour = (o: Pick<GuestOffer, "name" | "description" | "code">): { emoji: string; tone: string; group: OfferGroup } => {
  const text = `${o.name} ${o.description ?? ""} ${o.code}`;
  for (const [re, emoji, tone, group] of FLAVOURS) if (re.test(text)) return { emoji, tone, group };
  return { emoji: "%", tone: "brand", group: "general" };
};

const offerBig = (o: GuestOffer) => (o.kind === "percent" ? `${o.value / 100}%` : rs(o.value));

/** The hero at the top of the menu: the owner's banners and the live offers, in one swipeable row. A banner with a button opens its link, an offer puts its code on the basket in one tap. */
export function GuestBanners({ banners, srcOf, offers = [], lang = "en", onApply, applied }: {
  banners: Banner[]; srcOf: (b: Banner) => string | null; offers?: GuestOffer[]; lang?: Lang; onApply?: (code: string) => void; applied?: string | null;
}) {
  const t = tr(lang);
  const slides = useMemo<Slide[]>(() => [...banners.map((b): Slide => ({ kind: "banner", id: b.id, b })), ...offers.slice(0, 4).map((o): Slide => ({ kind: "offer", id: `o-${o.code}`, o }))], [banners, offers]);
  const n = slides.length;
  const [idx, setIdx] = useState(0);
  const [all, setAll] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  const paused = useRef(false);
  const many = n > 1;
  useEffect(() => {
    if (!many) return;
    const reduce = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    if (reduce) return;
    const id = window.setInterval(() => {
      const el = box.current;
      if (!el || paused.current) return;
      const step = el.scrollWidth / n;
      const at = Math.round(el.scrollLeft / step);
      el.scrollTo({ left: ((at + 1) % n) * step, behavior: "smooth" });
    }, 5200);
    return () => window.clearInterval(id);
  }, [many, n]);
  if (!n && !offers.length) return null;
  const onScroll = () => {
    const el = box.current;
    if (el) setIdx(Math.min(n - 1, Math.round(el.scrollLeft / (el.scrollWidth / n))));
  };
  return (
    <div className="g-banners" aria-label={t("offersTitle")} onTouchStart={() => { paused.current = true; }} onTouchEnd={() => { window.setTimeout(() => { paused.current = false; }, 4000); }} onMouseEnter={() => { paused.current = true; }} onMouseLeave={() => { paused.current = false; }}>
      <div className="g-banner-track" ref={box} onScroll={onScroll}>
        {slides.map((sl) => {
          if (sl.kind === "banner") {
            const b = sl.b;
            const src = srcOf(b);
            return (
              <article key={sl.id} className={`g-banner tone-${b.tone}${src ? " has-pic" : ""}${many ? " many" : ""}`}>
                {src && <Pic src={src} />}
                <div className="g-banner-copy">
                  {b.title && <h3>{b.title}</h3>}
                  {b.text && <p>{b.text}</p>}
                  {b.button_label && (b.button_url
                    ? <a className="g-banner-btn" href={b.button_url} target="_blank" rel="noopener noreferrer">{b.button_label}</a>
                    : <span className="g-banner-btn">{b.button_label}</span>)}
                </div>
              </article>
            );
          }
          const o = sl.o;
          const on = applied === o.code;
          const f = offerFlavour(o);
          const fine = [o.kind === "percent" && o.max_discount_paise ? `${t("upTo")} ${rs(o.max_discount_paise)}` : "", o.min_bill_paise ? `${t("minBill")} ${rs(o.min_bill_paise)}` : ""].filter(Boolean).join(" · ");
          return (
            <article key={sl.id} className={`g-banner g-bn-offer o-${f.tone}${many ? " many" : ""}${on ? " on" : ""}`}>
              <i className="g-bn-art" aria-hidden>{f.emoji}</i>
              <div className="g-banner-copy">
                <span className="g-bn-name">{o.name}</span>
                <h3 className="g-bn-value"><b>{offerBig(o)}</b> <span>{t("offerOff")}</span></h3>
                {fine ? <small>{fine}</small> : null}
              </div>
              <div className="g-bn-stub">
                <code>{o.code}</code>
                <button type="button" className="g-bn-apply" onClick={() => onApply?.(o.code)} aria-pressed={on} title={on ? t("remove") : undefined}>{on ? `✓ ${t("applied")}` : t("apply")}</button>
              </div>
            </article>
          );
        })}
      </div>
      {many && <div className="g-dots" aria-hidden>{slides.map((sl, i) => <i key={sl.id} className={i === idx ? "on" : ""} />)}</div>}
      {offers.length > 0 && <button type="button" className="g-alloffers" onClick={() => setAll(true)}><span>🏷️ {t("allOffers")} ({offers.length})</span><span aria-hidden>›</span></button>}
      {all && <AllOffers offers={offers} lang={lang} applied={applied} onApply={(c) => { onApply?.(c); }} onClose={() => setAll(false)} />}
    </div>
  );
}

const GROUPS: Array<[OfferGroup, "grpFestival" | "grpBirthday" | "grpAnniversary" | "grpMeals" | "grpGeneral"]> = [
  ["festival", "grpFestival"], ["birthday", "grpBirthday"], ["anniversary", "grpAnniversary"], ["meals", "grpMeals"], ["general", "grpGeneral"],
];

/** Every offer on its own page: "All" first, then a tab for each kind the restaurant really has (festival, birthday, anniversary, meal-time deals, the rest). */
function AllOffers({ offers, lang, applied, onApply, onClose }: { offers: GuestOffer[]; lang: Lang; applied?: string | null; onApply: (code: string) => void; onClose: () => void }) {
  const t = tr(lang);
  const [tab, setTab] = useState<"all" | OfferGroup>("all");
  const rows = useMemo(() => offers.map((o) => ({ o, f: offerFlavour(o) })), [offers]);
  const tabs = GROUPS.filter(([g]) => rows.some((r) => r.f.group === g));
  const shown = tab === "all" ? rows : rows.filter((r) => r.f.group === tab);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") onClose(); };
    document.addEventListener("keydown", onKey);
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => { document.removeEventListener("keydown", onKey); document.body.style.overflow = prev; };
  }, [onClose]);
  return (
    <>
      <div className="g-scrim" onClick={onClose} />
      <div className="g-sheet g-offers-sheet" role="dialog" aria-modal="true" aria-label={t("allOffers")}>
        <div className="g-sheet-grip" />
        <div className="g-sheet-head"><h2 className="g-h2 g-grow">{t("allOffers")}</h2><button type="button" className="g-x" onClick={onClose} aria-label={t("close")}>×</button></div>
        {tabs.length > 1 && (
          <div className="g-offer-tabs" role="tablist">
            <button type="button" role="tab" aria-selected={tab === "all"} onClick={() => setTab("all")}>{t("grpAll")} <small>{rows.length}</small></button>
            {tabs.map(([g, key]) => <button key={g} type="button" role="tab" aria-selected={tab === g} onClick={() => setTab(g)}>{t(key)} <small>{rows.filter((r) => r.f.group === g).length}</small></button>)}
          </div>
        )}
        <div className="g-sheet-body g-offer-list">
          {shown.map(({ o, f }) => {
            const on = applied === o.code;
            const fine = [o.kind === "percent" && o.max_discount_paise ? `${t("upTo")} ${rs(o.max_discount_paise)}` : "", o.min_bill_paise ? `${t("minBill")} ${rs(o.min_bill_paise)}` : ""].filter(Boolean).join(" · ");
            return (
              <div key={o.code} className={`g-offer-row o-${f.tone}${on ? " on" : ""}`}>
                <i className="g-offer-badge" aria-hidden>{f.emoji}</i>
                <div className="g-grow">
                  <b>{offerBig(o)} {t("offerOff")}</b>
                  <div className="g-small">{o.description || o.name}</div>
                  <div className="g-small g-muted">{fine}{fine ? " · " : ""}<code>{o.code}</code></div>
                  {on && <div className="g-small" style={{ color: "var(--g-green)", fontWeight: 700 }}>{t("applied")} · {t("remove")}?</div>}
                </div>
                <button type="button" className="g-offer-apply" aria-pressed={on} onClick={() => onApply(o.code)}>{on ? `✓ ${t("applied")}` : t("apply")}</button>
              </div>
            );
          })}
        </div>
      </div>
    </>
  );
}

/** Kept for the places that still want the offers as their own row; the menu page now shows them inside the hero above. */
export function GuestOffers({ offers, lang, onApply, applied }: { offers: GuestOffer[]; lang: Lang; onApply: (code: string) => void; applied?: string | null }) {
  return <GuestBanners banners={[]} srcOf={() => null} offers={offers} lang={lang} onApply={onApply} applied={applied} />;
}
