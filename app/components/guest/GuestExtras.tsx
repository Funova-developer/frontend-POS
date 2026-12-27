"use client";

import { useEffect, useRef, useState } from "react";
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
  return (
    <div className={`g-welcome g-w-${look.welcome_style}${inline ? " inline" : ""}`} style={{ ...lookVars(look, false), "--w-dur": `${secs}s` } as React.CSSProperties} role="presentation" onClick={() => done.current()}>
      {look.welcome_style === "curtain" && <><i className="g-w-panel l" aria-hidden /><i className="g-w-panel r" aria-hidden /></>}
      <div className="g-w-body">
        <Logo src={look.show_logo ? look.logo_url || logoSrc : null} name={name} className="g-w-logo" />
        <h1 className="g-w-title">{title}</h1>
        {look.tagline && <div className="g-w-sub">{look.tagline}</div>}
        {look.welcome_message && <p className="g-w-msg">{look.welcome_message}</p>}
        {where && <div className="g-w-chip">{where}</div>}
        <div className="g-w-skip">{t("tapSkip")}</div>
      </div>
    </div>
  );
}

/** Banners and posts. A picture fills the banner; without one the owner's colour does. A banner with a button opens its link. */
export function GuestBanners({ banners, srcOf }: { banners: Banner[]; srcOf: (b: Banner) => string | null }) {
  const [idx, setIdx] = useState(0);
  const box = useRef<HTMLDivElement>(null);
  const paused = useRef(false);
  const many = banners.length > 1;
  useEffect(() => {
    if (!many) return;
    const reduce = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    if (reduce) return;
    const id = window.setInterval(() => {
      const el = box.current;
      if (!el || paused.current) return;
      const w = el.clientWidth;
      const at = Math.round(el.scrollLeft / (el.scrollWidth / banners.length));
      el.scrollTo({ left: ((at + 1) % banners.length) * (el.scrollWidth / banners.length), behavior: "smooth" });
      void w;
    }, 4800);
    return () => window.clearInterval(id);
  }, [many, banners.length]);
  if (!banners.length) return null;
  const onScroll = () => {
    const el = box.current;
    if (!el) return;
    setIdx(Math.round(el.scrollLeft / (el.scrollWidth / banners.length)));
  };
  return (
    <div className="g-banners" onTouchStart={() => { paused.current = true; }} onTouchEnd={() => { window.setTimeout(() => { paused.current = false; }, 4000); }} onMouseEnter={() => { paused.current = true; }} onMouseLeave={() => { paused.current = false; }}>
      <div className="g-banner-track" ref={box} onScroll={onScroll}>
        {banners.map((b) => {
          const src = srcOf(b);
          return (
            <article key={b.id} className={`g-banner tone-${b.tone}${src ? " has-pic" : ""}${many ? " many" : ""}`}>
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
        })}
      </div>
      {many && <div className="g-dots" aria-hidden>{banners.map((b, i) => <i key={b.id} className={i === idx ? "on" : ""} />)}</div>}
    </div>
  );
}

const offerHead = (o: GuestOffer, lang: Lang) => {
  const t = tr(lang);
  return o.kind === "percent" ? `${o.value / 100}% ${t("offerOff")}` : `${rs(o.value)} ${t("offerOff")}`;
};

/** Offers the restaurant chose to show: one tap puts the code on the basket. */
export function GuestOffers({ offers, lang, onApply, applied }: { offers: GuestOffer[]; lang: Lang; onApply: (code: string) => void; applied?: string | null }) {
  const t = tr(lang);
  if (!offers.length) return null;
  return (
    <section className="g-offers" aria-label={t("offersTitle")}>
      <h2 className="g-section-title" style={{ margin: "18px 0 8px" }}>{t("offersTitle")}</h2>
      <div className={`g-offer-track${offers.length === 1 ? " one" : ""}`}>
        {offers.map((o) => {
          const on = applied === o.code;
          const fine = [o.kind === "percent" && o.max_discount_paise ? `${t("upTo")} ${rs(o.max_discount_paise)}` : "", o.min_bill_paise ? `${t("minBill")} ${rs(o.min_bill_paise)}` : ""].filter(Boolean).join(" · ");
          return (
            <div className={`g-offer${on ? " on" : ""}`} key={o.code}>
              <div className="g-offer-top">
                <div className="g-offer-ic" aria-hidden>%</div>
                <div className="g-offer-main">
                  <b>{offerHead(o, lang)}</b>
                  <span>{o.description || o.name}</span>
                  {fine ? <small>{fine}</small> : null}
                </div>
              </div>
              <div className="g-offer-bot">
                <code>{o.code}</code>
                <button type="button" className="g-offer-apply" onClick={() => onApply(o.code)} aria-pressed={on}>{on ? `✓ ${t("applied")}` : t("apply")}</button>
              </div>
            </div>
          );
        })}
      </div>
    </section>
  );
}
