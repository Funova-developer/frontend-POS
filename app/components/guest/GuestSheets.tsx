"use client";

import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { guestApi, type CartLineIn, type FeedbackDone, type FeedbackMine, type MenuItem } from "../../lib/api/guestApi";
import { itemDesc, itemName, rs, tr, type Lang, type TextKey } from "../../lib/guestText";
import { DietMark } from "./GuestMenu";

/** A bottom sheet that sits above the page. It lives inside the .g-root so it takes the same look. */
export function Sheet({ title, onClose, children, foot, lang }: { title: ReactNode; onClose: () => void; children: ReactNode; foot?: ReactNode; lang: Lang }) {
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
      <div className="g-sheet" role="dialog" aria-modal="true" aria-label={typeof title === "string" ? title : undefined}>
        <div className="g-sheet-grip" />
        <div className="g-sheet-head">
          <h2 className="g-h2 g-grow">{title}</h2>
          <button type="button" className="g-x" onClick={onClose} aria-label={tr(lang)("close")}>×</button>
        </div>
        <div className="g-sheet-body">{children}</div>
        {foot && <div className="g-sheet-foot">{foot}</div>}
      </div>
    </>
  );
}

export function CustomiseSheet({ item, lang, showPrice, maxQty, onAdd, onClose }: {
  item: MenuItem; lang: Lang; showPrice: boolean; maxQty: number; onAdd: (line: CartLineIn) => Promise<void>; onClose: () => void;
}) {
  const t = tr(lang);
  const [variantId, setVariantId] = useState<string | null>(() => (item.variants.find((v) => v.is_default) ?? item.variants[0])?.id ?? null);
  const [picks, setPicks] = useState<Record<string, string[]>>(() => Object.fromEntries(item.modifier_groups.map((g) => [g.group_id, g.modifiers.filter((m) => m.is_default && m.available).map((m) => m.id)])));
  const [qty, setQty] = useState(1);
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);

  const variant = item.variants.find((v) => v.id === variantId) ?? null;
  const base = variant?.price_paise ?? item.price_paise ?? 0;
  const extras = item.modifier_groups.flatMap((g) => g.modifiers.filter((m) => picks[g.group_id]?.includes(m.id))).reduce((s, m) => s + (m.price_paise ?? 0), 0);
  const missing = item.modifier_groups.find((g) => (picks[g.group_id]?.length ?? 0) < (g.min_select ?? 0));
  const total = (base + extras) * qty;

  const toggle = (gid: string, mid: string, single: boolean, max: number | null) => setPicks((p) => {
    const cur = p[gid] ?? [];
    if (single) return { ...p, [gid]: [mid] };
    if (cur.includes(mid)) return { ...p, [gid]: cur.filter((x) => x !== mid) };
    if (max && cur.length >= max) return p;
    return { ...p, [gid]: [...cur, mid] };
  });

  const adding = useRef(false);
  const add = async () => {
    if (adding.current) return;
    adding.current = true;
    setBusy(true);
    try {
      await onAdd({ product_id: item.id, variant_id: variantId, quantity: qty, modifier_ids: Object.values(picks).flat(), ...(note.trim() ? { note: note.trim() } : {}) });
    } finally { adding.current = false; setBusy(false); }
  };

  const desc = itemDesc(item, lang);
  return (
    <Sheet title={<span className="g-row" style={{ gap: 8 }}>{<DietMark diet={item.diet} />}{itemName(item, lang)}</span>} onClose={onClose} lang={lang}
      foot={
        <div className="g-row">
          <span className="g-qty"><button type="button" aria-label="−" onClick={() => setQty((q) => Math.max(1, q - 1))}>−</button><span>{qty}</span><button type="button" aria-label="+" onClick={() => setQty((q) => Math.min(maxQty, q + 1))}>+</button></span>
          <button type="button" className="g-btn g-grow" disabled={busy || !!missing} onClick={add}>{t("addToBasket")}{showPrice ? ` · ${rs(total)}` : ""}</button>
        </div>
      }>
      {desc && <p className="g-muted" style={{ marginTop: 0 }}>{desc}</p>}
      {(item.spice_level != null || item.allergens.length > 0) && (
        <div className="g-row" style={{ flexWrap: "wrap", marginBottom: 6 }}>
          {item.spice_level != null && item.spice_level > 0 && <span className="g-tag">{t("spice")}: {"🌶".repeat(Math.min(3, item.spice_level))}</span>}
          {item.allergens.length > 0 && <span className="g-tag">{t("allergens")}: {item.allergens.join(", ")}</span>}
        </div>
      )}
      {item.variants.length > 0 && (
        <div>
          <label className="g-label">{t("chooseSize")}</label>
          <div className="g-stack" style={{ gap: 8 }}>
            {item.variants.map((v) => (
              <button type="button" key={v.id} className="g-opt" aria-pressed={variantId === v.id} onClick={() => setVariantId(v.id)}>
                <span className="dot">{variantId === v.id ? "●" : ""}</span>
                <span className="g-grow">{lang === "hi" && v.name_local ? v.name_local : v.name}</span>
                {showPrice && <b>{rs(v.price_paise ?? item.price_paise)}</b>}
              </button>
            ))}
          </div>
        </div>
      )}
      {item.modifier_groups.map((g) => {
        const single = g.max_select === 1;
        const need = (g.min_select ?? 0) > 0;
        return (
          <div key={g.group_id}>
            <label className="g-label">
              {lang === "hi" && g.name_local ? g.name_local : g.name}
              <span className="g-muted g-small" style={{ fontWeight: 500 }}> · {need ? t("required") : single ? t("pickOne") : g.max_select ? `${t("pickUpTo")} ${g.max_select}` : t("chooseExtras")}</span>
            </label>
            <div className="g-stack" style={{ gap: 8 }}>
              {g.modifiers.filter((m) => m.available).map((m) => {
                const on = picks[g.group_id]?.includes(m.id) ?? false;
                return (
                  <button type="button" key={m.id} className="g-opt" aria-pressed={on} onClick={() => toggle(g.group_id, m.id, single, g.max_select)}>
                    <span className={`dot${single ? "" : " sq"}`}>{on ? "✓" : ""}</span>
                    <span className="g-grow">{lang === "hi" && m.name_local ? m.name_local : m.name}</span>
                    {showPrice && !!m.price_paise && <span className="g-muted">+{rs(m.price_paise)}</span>}
                  </button>
                );
              })}
            </div>
          </div>
        );
      })}
      <label className="g-label" htmlFor="g-note">{t("note")}</label>
      <textarea id="g-note" className="g-input" value={note} maxLength={200} onChange={(e) => setNote(e.target.value)} placeholder={t("notePh")} />
    </Sheet>
  );
}

const TAGS: Array<{ id: string; key: TextKey }> = [
  { id: "food", key: "tagFood" }, { id: "service", key: "tagService" }, { id: "ambience", key: "tagAmbience" },
  { id: "price", key: "tagPrice" }, { id: "speed", key: "tagSpeed" }, { id: "cleanliness", key: "tagCleanliness" },
];

/** Stars, a few tags and a comment. After the guest rates, a happy rating gets the outlet's Google review link. */
export function RatingCard({ token, qr, lang, onError }: { token: string; qr: string; lang: Lang; onError: (m: string) => void }) {
  const t = tr(lang);
  const [mine, setMine] = useState<FeedbackMine | null>(null);
  const [rating, setRating] = useState(0);
  const [tags, setTags] = useState<string[]>([]);
  const [comment, setComment] = useState("");
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState<FeedbackDone | null>(null);
  const sending = useRef(false);

  useEffect(() => {
    let live = true;
    guestApi.feedbackMine(token).then((m) => {
      if (!live) return;
      setMine(m);
      if (m.feedback) { setRating(m.feedback.rating); setTags(m.feedback.tags); setComment(m.feedback.comment ?? ""); return; }
      // Half-written review: come back to it after a tab switch or a reload, never lose it.
      try {
        const d = JSON.parse(sessionStorage.getItem(`g-rate-${qr}`) ?? "null") as { rating?: number; tags?: string[]; comment?: string } | null;
        if (d) { setRating(d.rating ?? 0); setTags(Array.isArray(d.tags) ? d.tags : []); setComment(d.comment ?? ""); }
      } catch { /* a broken draft is ignored */ }
    }).catch(() => { /* the card simply stays hidden */ });
    return () => { live = false; };
  }, [token, qr]);

  useEffect(() => {
    if (done) return;
    try {
      if (rating || comment) sessionStorage.setItem(`g-rate-${qr}`, JSON.stringify({ rating, tags, comment }));
    } catch { /* private mode: no draft, nothing else breaks */ }
  }, [qr, rating, tags, comment, done]);

  const useful = useMemo(() => mine?.enabled, [mine]);
  if (!mine || !useful) return null;
  if (mine.given && !done) return null;   // one review per visit: once it is given the card does not come back

  const send = async () => {
    if (sending.current || rating < 1) return; // one tap, one rating: a second tap while it is going does nothing
    sending.current = true;
    setBusy(true);
    try {
      setDone(await guestApi.feedback(token, { rating, ...(comment.trim() ? { comment: comment.trim() } : {}), tags }));
      try { sessionStorage.removeItem(`g-rate-${qr}`); } catch { /* ignore */ }
    } catch (e) { onError(e instanceof Error ? e.message : "Could not send"); } finally { setBusy(false); }
  };

  if (done) {
    return (
      <div className="g-panel" style={{ textAlign: "center" }}>
        <div style={{ fontSize: "2rem" }}>{done.rating >= 4 ? "🎉" : "🙏"}</div>
        <h3 className="g-h2" style={{ marginTop: 6 }}>{t("rateThanks")}</h3>
        {done.review_url && done.rating >= 4 && (
          <a className="g-btn" style={{ marginTop: 14, textDecoration: "none" }} href={done.review_url} target="_blank" rel="noopener noreferrer">{t("rateGoogle")}</a>
        )}
      </div>
    );
  }
  return (
    <div className="g-panel">
      <h3 className="g-h2" style={{ textAlign: "center" }}>{t("rate")}</h3>
      <div className="g-stars" role="radiogroup" aria-label={t("rate")}>
        {[1, 2, 3, 4, 5].map((n) => (
          <button type="button" key={n} role="radio" aria-checked={rating === n} aria-label={`${n}`} className={n <= rating ? "on" : ""} onClick={() => setRating(n)}>★</button>
        ))}
      </div>
      {rating > 0 && (
        <>
          <div className="g-row" style={{ flexWrap: "wrap", justifyContent: "center", gap: 8 }}>
            {TAGS.map((x) => (
              <button type="button" key={x.id} className="g-chip" aria-pressed={tags.includes(x.id)} onClick={() => setTags((p) => (p.includes(x.id) ? p.filter((y) => y !== x.id) : [...p, x.id]))}>{t(x.key)}</button>
            ))}
          </div>
          <textarea className="g-input" style={{ marginTop: 12 }} maxLength={500} value={comment} onChange={(e) => setComment(e.target.value)} placeholder={t("rateComment")} aria-label={t("rateComment")} />
          <button type="button" className="g-btn" style={{ marginTop: 12 }} disabled={busy} onClick={send}>{t("rateSend")}</button>
        </>
      )}
    </div>
  );
}
