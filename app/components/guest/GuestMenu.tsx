"use client";

import { useMemo, useState, type ReactNode } from "react";
import "../../guest.css";
import type { Menu, MenuItem } from "../../lib/api/guestApi";
import { guestClass, lookVars, type GuestLook } from "../../lib/guestLook";
import { fromPrice, itemDesc, itemName, rs, tr, type Lang } from "../../lib/guestText";

/** The look of the guest page without any logic: the real page and the Look studio preview both draw through this. */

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

export function GuestHeader({ look, lang, setLang, outletName, where, notice }: {
  look: GuestLook; lang: Lang; setLang?: (l: Lang) => void; outletName: string; where: string | null; notice?: { tone: "warn" | "bad" | "good" | "info"; text: string } | null;
}) {
  const t = tr(lang);
  const title = look.welcome_title?.trim() || outletName;
  return (
    <header>
      <div className="g-head">
        {look.show_logo && (look.logo_url ? (
          // The logo is a plain https address the owner pasted, so a normal img tag is right here.
          // eslint-disable-next-line @next/next/no-img-element
          <img className="g-logo" src={look.logo_url} alt={outletName} />
        ) : (
          <div className="g-logo g-logo-mono" aria-hidden>{outletName.trim().charAt(0).toUpperCase() || "F"}</div>
        ))}
        <div className="g-grow">
          <h1 className="g-h1">{title}</h1>
          {look.tagline && <div className="g-muted g-small" style={{ marginTop: 3 }}>{look.tagline}</div>}
          {where && <div className="g-eyebrow" style={{ marginTop: 8 }}>{where}</div>}
        </div>
        {setLang && look.allow_language_switch && (
          <div className="g-lang" role="group" aria-label={t("language")}>
            <button type="button" aria-pressed={lang === "en"} onClick={() => setLang("en")}>EN</button>
            <button type="button" aria-pressed={lang === "hi"} onClick={() => setLang("hi")}>हि</button>
          </div>
        )}
      </div>
      {look.welcome_message && <p className="g-muted" style={{ margin: "2px 2px 6px", fontSize: "0.92rem" }}>{look.welcome_message}</p>}
      {notice && <div className={`g-notice ${notice.tone}`} role="status">{notice.text}</div>}
    </header>
  );
}

function Dish({ item, look, lang, qty, showPrice, canOrder, onPick, onQuick }: {
  item: MenuItem; look: GuestLook; lang: Lang; qty: number; showPrice: boolean; canOrder: boolean; onPick: (i: MenuItem) => void; onQuick: (i: MenuItem, delta?: number) => void;
}) {
  const t = tr(lang);
  const off = !item.available_now;
  const price = fromPrice(item);
  const desc = itemDesc(item, lang);
  const pic = look.show_item_photos && !!item.image_url;
  const choose = needsChoice(item);
  return (
    <div className={`g-item${off ? " off" : ""}`} role="group">
      {pic && (
        // eslint-disable-next-line @next/next/no-img-element
        <img className="g-pic" src={item.image_url!} alt="" loading="lazy" style={{ objectFit: "cover" }} />
      )}
      <div className="g-grow" style={{ display: "flex", flexDirection: "column", minHeight: 0 }}>
        <div className="g-row" style={{ alignItems: "flex-start", gap: 7 }}>
          {look.show_diet_marks && <span style={{ marginTop: 3 }}><DietMark diet={item.diet} /></span>}
          <div className="g-item-name">{itemName(item, lang)}</div>
        </div>
        {desc && <div className="g-item-desc">{desc}</div>}
        {off && <div className="g-small" style={{ marginTop: 6, color: "var(--g-amber)", fontWeight: 700 }}>{t("soldOut")}</div>}
        <div className="g-row" style={{ marginTop: "auto", paddingTop: 10, flexWrap: "wrap", rowGap: 8 }}>
          {showPrice && price != null && (
            <span className="g-price">{item.variants.length > 1 ? `${rs(price)}+` : rs(price)}</span>
          )}
          {item.prep_time_min != null && <span className="g-tag">{item.prep_time_min} {t("minutes")}</span>}
          {canOrder && !off && (qty > 0 && !choose ? (
            <span className="g-qty" style={{ marginLeft: "auto" }}>
              <button type="button" aria-label="−" onClick={() => onQuick(item, -1)}>−</button>
              <span>{qty}</span>
              <button type="button" aria-label="+" onClick={() => onQuick(item)}>+</button>
            </span>
          ) : (
            <button type="button" className="g-add" onClick={() => (choose ? onPick(item) : onQuick(item))}>
              {qty > 0 ? `${t("add")} · ${qty}` : choose ? t("customise") : t("add")}
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}

export function GuestMenuView({ look, lang, menu, qtyOf, canOrder, onPick, onQuick, kitchenNote }: {
  look: GuestLook; lang: Lang; menu: Menu; qtyOf: (productId: string) => number; canOrder: boolean;
  onPick: (i: MenuItem) => void; onQuick: (i: MenuItem, delta?: number) => void; kitchenNote?: string | null;
}) {
  const t = tr(lang);
  const [cat, setCat] = useState<string>("all");
  const [q, setQ] = useState("");
  const cats = useMemo(() => [...menu.categories].filter((c) => c.available_now !== false).sort((a, b) => a.sort_order - b.sort_order), [menu.categories]);
  const needle = q.trim().toLowerCase();

  const sections = useMemo(() => {
    const match = (i: MenuItem) => !needle || `${i.name} ${i.name_local ?? ""} ${i.description ?? ""}`.toLowerCase().includes(needle);
    const byCat = new Map<string | null, MenuItem[]>();
    for (const i of menu.items) {
      if (!match(i)) continue;
      const k = i.category_id && cats.some((c) => c.id === i.category_id) ? i.category_id : null;
      byCat.set(k, [...(byCat.get(k) ?? []), i]);
    }
    const out: Array<{ id: string; title: string; items: MenuItem[] }> = [];
    for (const c of cats) {
      const items = byCat.get(c.id);
      if (items?.length && (cat === "all" || cat === c.id)) out.push({ id: c.id, title: lang === "hi" && c.name_local ? c.name_local : c.name, items: items.sort((a, b) => a.sort_order - b.sort_order) });
    }
    const rest = byCat.get(null);
    if (rest?.length && cat === "all") out.push({ id: "_", title: t("rest"), items: rest });
    return out;
  }, [menu.items, cats, cat, needle, lang, t]);

  const popular = useMemo(() => (look.show_popular && cat === "all" && !needle ? menu.popular_ids.map((id) => menu.items.find((i) => i.id === id)).filter((i): i is MenuItem => !!i && i.available_now).slice(0, 6) : []), [look.show_popular, cat, needle, menu]);
  const dish = (i: MenuItem) => <Dish key={i.id} item={i} look={look} lang={lang} qty={qtyOf(i.id)} showPrice={menu.show_prices} canOrder={canOrder} onPick={onPick} onQuick={onQuick} />;

  return (
    <div>
      {kitchenNote && look.show_wait_time && <div className="g-notice info">{kitchenNote}</div>}
      {look.show_search && (
        <label className="g-search">
          <span aria-hidden>⌕</span>
          <input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder={t("search")} aria-label={t("search")} />
        </label>
      )}
      <div className="g-cats" role="tablist" aria-label="Categories">
        <button type="button" className="g-chip" aria-pressed={cat === "all"} onClick={() => setCat("all")}>{t("all")}</button>
        {cats.map((c) => (
          <button key={c.id} type="button" className="g-chip" aria-pressed={cat === c.id} onClick={() => setCat(c.id)}>{lang === "hi" && c.name_local ? c.name_local : c.name}</button>
        ))}
      </div>
      {popular.length > 0 && (
        <section>
          <h2 className="g-section-title">{t("popular")}</h2>
          <div className="g-items">{popular.map(dish)}</div>
        </section>
      )}
      {sections.map((s) => (
        <section key={s.id}>
          <h2 className="g-section-title">{s.title}</h2>
          <div className="g-items">{s.items.map(dish)}</div>
        </section>
      ))}
      {sections.length === 0 && <div className="g-center" style={{ minHeight: 200 }}><div className="g-muted">{t("noItems")}</div></div>}
    </div>
  );
}
