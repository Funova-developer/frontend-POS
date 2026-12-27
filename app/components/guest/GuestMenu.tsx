"use client";

import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import "../../guest.css";
import "../../guest-premium.css";
import type { Menu, MenuItem } from "../../lib/api/guestApi";
import { guestClass, lookVars, type GuestLook } from "../../lib/guestLook";
import { Logo, Pic } from "./GuestExtras";
import { fromPrice, itemDesc, itemName, rs, tr, type Lang } from "../../lib/guestText";

/** The look of the guest page without any logic: the real page and the Look studio preview both draw through this.
 *  Built like the food apps guests already know: top bar, restaurant name, search + veg switch, sticky category tabs, dish rows with ADD on the right. */

/** Owners often type in capitals; a whole sentence in capitals shouts on a phone, so it is shown in normal case. A short word (an acronym, a name) is left alone. */
export const calm = (v: string): string => (v.length > 5 && v === v.toUpperCase() && /[A-Z]/.test(v) ? v.charAt(0) + v.slice(1).toLowerCase() : v);

const nowMs = () => (typeof performance !== "undefined" ? performance.now() : 0);

export const needsChoice = (i: MenuItem): boolean =>
  i.variants.length > 0 || i.modifier_groups.some((g) => (g.min_select ?? 0) > 0 || g.modifiers.some((m) => m.available));

export function DietMark({ diet }: { diet: MenuItem["diet"] }) {
  if (!diet) return null;
  return <span className={`g-diet ${diet}`} aria-label={String(diet)} />;
}

export function GuestFrame({ look, dark, lang, children, wide }: { look: GuestLook; dark: boolean; lang: Lang; children: ReactNode; wide?: boolean }) {
  return (
    <div className={`${guestClass(look, dark)} g-lang-${lang}`} style={lookVars(look, dark)}>
      <div className="g-bg" aria-hidden />
      <div className={`g-wrap${wide ? " g-wide" : ""}`}>{children}</div>
    </div>
  );
}

export function GuestHeader({ look, lang, setLang, outletName, where, notice, logoSrc }: {
  logoSrc?: string | null; look: GuestLook; lang: Lang; setLang?: (l: Lang) => void; outletName: string; where: string | null; notice?: { tone: "warn" | "bad" | "good" | "info"; text: string } | null;
}) {
  const t = tr(lang);
  const title = look.welcome_title?.trim() || outletName;
  const [place, floor] = (where ?? "").split(" · ");
  return (
    <header className="g-head">
      <div className="g-topbar">
        {look.show_logo && <Logo src={look.logo_url || logoSrc || null} name={outletName} />}
        {where
          ? <div className="g-table"><i aria-hidden><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M4 9h16M6 9v10M18 9v10M3 9l1.5-4h15L21 9" /></svg></i><b>{place}</b>{floor ? <small>{floor}</small> : null}</div>
          : <div className="g-where">{outletName}</div>}
        {setLang && look.allow_language_switch && (
          <div className="g-lang" role="group" aria-label={t("language")}>
            <button type="button" aria-pressed={lang === "en"} onClick={() => setLang("en")}>EN</button>
            <button type="button" aria-pressed={lang === "hi"} onClick={() => setLang("hi")}>हि</button>
          </div>
        )}
      </div>
      <div className="g-hero">
        <h1 className="g-h1 g-display">{title}</h1>
        {look.tagline && <div className="g-tagline">{calm(look.tagline)}</div>}
        {look.welcome_message && <p className="g-welcome-msg">{calm(look.welcome_message)}</p>}
      </div>
      {notice && <div className={`g-notice ${notice.tone}`} role="status">{notice.text}</div>}
    </header>
  );
}

function Dish({ item, look, lang, qty, showPrice, canOrder, best, onPick, onQuick, picSrc, ph }: {
  picSrc: string | null; ph: boolean; item: MenuItem; look: GuestLook; lang: Lang; qty: number; showPrice: boolean; canOrder: boolean; best: boolean; onPick: (i: MenuItem) => void; onQuick: (i: MenuItem, delta?: number) => void;
}) {
  const t = tr(lang);
  const off = !item.available_now;
  const price = fromPrice(item);
  const desc = itemDesc(item, lang);
  const pic = look.show_item_photos && !!picSrc;
  const topPic = look.layout === "grid" && look.show_item_photos;
  const choose = needsChoice(item);
  return (
    <div className={`g-dish${off ? " off" : ""}`} role="group">
      {topPic && (picSrc
        ? <Pic className="g-pic-top" src={picSrc} fallback={ph ? <div className="g-pic-top g-pic-ph" aria-hidden>{itemName(item, lang).charAt(0).toUpperCase()}</div> : null} />
        : ph ? <div className="g-pic-top g-pic-ph" aria-hidden>{itemName(item, lang).charAt(0).toUpperCase()}</div> : null)}
      <div className="g-dish-main">
        <div className="g-row" style={{ gap: 7 }}>
          {look.show_diet_marks && <DietMark diet={item.diet} />}
          {best && <span className="g-best">★ {t("bestseller")}</span>}
        </div>
        <div className="g-item-name">{itemName(item, lang)}</div>
        {showPrice && price != null && <div className="g-price">{item.variants.length > 1 ? `${rs(price)}+` : rs(price)}</div>}
        {desc && <div className="g-item-desc">{desc}</div>}
        {item.prep_time_min != null && <div className="g-small g-muted" style={{ marginTop: 4 }}>{item.prep_time_min} {t("minutes")}</div>}
      </div>
      <div className="g-dish-side">
        {pic && !topPic && <Pic className="g-pic" src={picSrc!} />}
        {off ? (
          <div className="g-sold">{t("soldOut")}</div>
        ) : canOrder ? (
          <>
            <div className="g-addwrap">
              {qty > 0 && !choose ? (
                <span className="g-qty">
                  <button type="button" aria-label="−" onClick={() => onQuick(item, -1)}>−</button>
                  <span>{qty}</span>
                  <button type="button" aria-label="+" onClick={() => onQuick(item)}>+</button>
                </span>
              ) : (
                <button type="button" className="g-add" onClick={() => (choose ? onPick(item) : onQuick(item))}>
                  {qty > 0 ? `${t("add")} · ${qty}` : t("add")}
                </button>
              )}
            </div>
            {choose && <div className="g-custom">{t("customise")}</div>}
          </>
        ) : null}
      </div>
    </div>
  );
}

export function GuestMenuView({ look, lang, menu, qtyOf, canOrder, onPick, onQuick, kitchenNote, raised, top, picOf }: {
  top?: ReactNode; picOf?: (i: MenuItem) => string | null; raised?: boolean; look: GuestLook; lang: Lang; menu: Menu; qtyOf: (productId: string) => number; canOrder: boolean;
  onPick: (i: MenuItem) => void; onQuick: (i: MenuItem, delta?: number) => void; kitchenNote?: string | null;
}) {
  const t = tr(lang);
  const [q, setQ] = useState("");
  const [diet, setDiet] = useState<"all" | "veg" | "non_veg" | "egg" | "vegan">("all");
  const [active, setActive] = useState<string>("");
  const [jump, setJump] = useState(false);
  const holder = useRef<HTMLDivElement>(null);
  const lock = useRef(0);
  const cats = useMemo(() => [...menu.categories].filter((c) => c.available_now !== false).sort((a, b) => a.sort_order - b.sort_order), [menu.categories]);
  const needle = q.trim().toLowerCase();
  const kinds = useMemo(() => {
    const has = (d: string) => menu.items.some((i) => i.diet === d);
    const out: Array<["veg" | "non_veg" | "egg" | "vegan", string]> = [];
    if (has("veg") || has("vegan")) out.push(["veg", t("dietVeg")]);
    if (has("non_veg")) out.push(["non_veg", t("dietNonVeg")]);
    if (has("egg")) out.push(["egg", t("dietEgg")]);
    if (has("vegan")) out.push(["vegan", t("dietVegan")]);
    return out;
  }, [menu.items, t]);
  const pic = useMemo(() => picOf ?? ((i: MenuItem) => i.image_url ?? null), [picOf]);
  const anyPic = useMemo(() => menu.items.some((i) => !!pic(i)), [menu.items, pic]);

  const sections = useMemo(() => {
    const match = (i: MenuItem) =>
      (!needle || `${i.name} ${i.name_local ?? ""} ${i.description ?? ""}`.toLowerCase().includes(needle)) &&
      (diet === "all" || (diet === "veg" ? i.diet === "veg" || i.diet === "vegan" : i.diet === diet));
    const byCat = new Map<string | null, MenuItem[]>();
    for (const i of menu.items) {
      if (!match(i)) continue;
      const k = i.category_id && cats.some((c) => c.id === i.category_id) ? i.category_id : null;
      byCat.set(k, [...(byCat.get(k) ?? []), i]);
    }
    const out: Array<{ id: string; title: string; items: MenuItem[] }> = [];
    for (const c of cats) {
      const items = byCat.get(c.id);
      if (items?.length) out.push({ id: c.id, title: lang === "hi" && c.name_local ? c.name_local : c.name, items: [...items].sort((a, b) => a.sort_order - b.sort_order) });
    }
    const rest = byCat.get(null);
    if (rest?.length) out.push({ id: "_", title: t("rest"), items: rest });
    return out;
  }, [menu.items, cats, needle, diet, lang, t]);

  const popularIds = useMemo(() => new Set(look.show_popular ? menu.popular_ids.slice(0, 6) : []), [look.show_popular, menu.popular_ids]);

  // Scroll-spy: the tab of the section on screen is underlined. A tap on a tab pauses it for a moment so it does not jump around.
  useEffect(() => {
    const root = holder.current;
    if (!root || typeof IntersectionObserver === "undefined") return;
    const els = Array.from(root.querySelectorAll<HTMLElement>("[data-sec]"));
    if (!els.length) return;
    const io = new IntersectionObserver((entries) => {
      if (nowMs() < lock.current) return;
      const seen = entries.filter((e) => e.isIntersecting).sort((a, b) => a.boundingClientRect.top - b.boundingClientRect.top)[0];
      if (seen) setActive((seen.target as HTMLElement).dataset.sec ?? "");
    }, { rootMargin: "-56px 0px -65% 0px", threshold: 0 });
    els.forEach((e) => io.observe(e));
    return () => io.disconnect();
  }, [sections]);

  const go = (id: string) => {
    lock.current = nowMs() + 700;
    setActive(id); setJump(false);
    holder.current?.querySelector<HTMLElement>(`[data-sec="${CSS.escape(id)}"]`)?.scrollIntoView({ behavior: "smooth", block: "start" });
  };
  const current = sections.some((s) => s.id === active) ? active : sections[0]?.id;

  return (
    <div ref={holder}>
      {kitchenNote && look.show_wait_time && <div className="g-wait"><i aria-hidden>⏱</i>{kitchenNote}</div>}
      {top}
      {look.show_search && (
        <div className="g-tools">
          <label className="g-search">
            <span aria-hidden>⌕</span>
            <input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder={t("search")} aria-label={t("search")} />
          </label>
        </div>
      )}
      {kinds.length > 0 && (
        <div className="g-diets" role="group" aria-label="Food type">
          {kinds.map(([k, label]) => (
            <button key={k} type="button" className="g-dietchip" aria-pressed={diet === k} onClick={() => setDiet(diet === k ? "all" : k)}><span className={`g-diet ${k}`} aria-hidden />{label}</button>
          ))}
        </div>
      )}
      {sections.length > 1 && (
        <div className="g-rail" role="tablist" aria-label="Categories">
          {sections.map((s) => (
            <button key={s.id} type="button" role="tab" aria-selected={current === s.id} aria-current={current === s.id} onClick={() => go(s.id)}>{s.title}</button>
          ))}
        </div>
      )}
      {sections.map((s) => (
        <section key={s.id} data-sec={s.id}>
          <h2 className="g-section-title"><span>{s.title}</span><small>{s.items.length} {s.items.length === 1 ? t("item") : t("items")}</small></h2>
          <div className="g-items">
            {s.items.map((i) => (
              <Dish key={i.id} item={i} look={look} lang={lang} qty={qtyOf(i.id)} showPrice={menu.show_prices} canOrder={canOrder} best={popularIds.has(i.id)} onPick={onPick} onQuick={onQuick} picSrc={pic(i)} ph={anyPic} />
            ))}
          </div>
        </section>
      ))}
      {sections.length > 1 && (
        <>
          {jump && <button type="button" className="g-scrim" aria-label="Close" onClick={() => setJump(false)} style={{ zIndex: 30, background: "rgba(8,10,14,0.35)" }} />}
          <div className={`g-fab-wrap${raised ? " up" : ""}`}>
            {jump && (
              <div className="g-jump" role="menu">
                {sections.map((x) => <button key={x.id} type="button" role="menuitem" onClick={() => go(x.id)}><span>{x.title}</span><b>{x.items.length}</b></button>)}
              </div>
            )}
            <button type="button" className="g-fab" aria-expanded={jump} onClick={() => setJump((v) => !v)}>☰ {t("tabMenu")}</button>
          </div>
        </>
      )}
      {sections.length === 0 && <div className="g-center" style={{ minHeight: 200 }}><div className="g-muted">{t("noItems")}</div></div>}
    </div>
  );
}
