"use client";

import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { ApiError } from "../../lib/apiClient";
import {
  GUEST_API_BASE_URL, guestApi, pictureUrl, type GuestOffer, type Bill, type Cart, type CartLineIn, type GuestOrder, type GuestRequest, type GuestSession, type Menu, type MenuItem, type Track,
} from "../../lib/api/guestApi";
import { DEFAULT_LOOK } from "../../lib/guestLook";
import { guestStore, rs, tr, type Lang } from "../../lib/guestText";
import { GuestBanners, GuestWelcome } from "./GuestExtras";
import { GuestFrame, GuestHeader, GuestMenuView, needsChoice } from "./GuestMenu";
import { CustomiseSheet, RatingCard, Sheet } from "./GuestSheets";

type Phase = "boot" | "fail" | "closed" | "ready";
type Tab = "menu" | "orders" | "bill" | "help";
const NAV: Array<[Tab, "tabMenu" | "tabOrders" | "tabBill" | "tabHelp", ReactNode]> = [
  ["menu", "tabMenu", <><path d="M4 4v7a3 3 0 0 0 3 3v6" /><path d="M7 4v6" /><path d="M10 4v7a3 3 0 0 1-3 3" /><path d="M17 20V4c-2 1-3 4-3 7h3" /></>],
  ["orders", "tabOrders", <><rect x="5" y="3" width="14" height="18" rx="2" /><path d="M9 8h6M9 12h6M9 16h3" /></>],
  ["bill", "tabBill", <><path d="M6 3h12v18l-3-2-3 2-3-2-3 2z" /><path d="M9 8h6M9 12h6" /></>],
  ["help", "tabHelp", <><path d="M6 17a6 6 0 1 1 12 0" /><path d="M4 17h16M12 7V5" /></>],
];
type Open = null | { kind: "item"; item: MenuItem } | { kind: "basket" } | { kind: "me" };

/** Every message the live stream can carry. The message only says "something changed", so any of them just reloads the page's data. */
const EVENTS = [
  "guest.order.auto", "guest.order.cancelled", "guest.order.pending", "guest.payment.claimed", "guest.payment.paid", "guest.payment.refund_due", "guest.request",
  "guest.request.done", "guest.table.state", "lane.updated", "order.changed", "order.updated", "qr.state", "request.updated", "session.closed", "guest.settings", "guest.look", "session.updated",
];

const QUICK: Array<{ kind: GuestRequest["kind"]; note?: string; icon: string; en: string; hi: string }> = [
  { kind: "waiter", icon: "🙋", en: "Call waiter", hi: "वेटर बुलाएँ" },
  { kind: "water", icon: "💧", en: "Water bottle", hi: "पानी की बोतल" },
  { kind: "bill", icon: "🧾", en: "Bring the bill", hi: "बिल लाएँ" },
  { kind: "other", note: "Cutlery / napkins", icon: "🍴", en: "Cutlery and napkins", hi: "चम्मच और नैपकिन" },
  { kind: "other", note: "Clean the table", icon: "🧽", en: "Clean the table", hi: "टेबल साफ़ करें" },
  { kind: "other", note: "Ice please", icon: "🧊", en: "Ice", hi: "बर्फ़" },
  { kind: "other", note: "Packing / takeaway box", icon: "📦", en: "Packing box", hi: "पैकिंग बॉक्स" },
  { kind: "other", note: "Manager please", icon: "⭐", en: "Talk to the manager", hi: "मैनेजर से बात" },
];

const errText = (e: unknown) => {
  if (e instanceof ApiError && e.status === 429) return "You just did that. Please wait a minute and try again.";
  return e instanceof Error ? e.message : "Something went wrong";
};

export function GuestApp({ qr }: { qr: string }) {
  const [phase, setPhase] = useState<Phase>("boot");
  const [fail, setFail] = useState<{ title: string; text: string } | null>(null);
  const [attempt, setAttempt] = useState(0);
  const [session, setSession] = useState<GuestSession | null>(null);
  const [menu, setMenu] = useState<Menu | null>(null);
  const [cart, setCart] = useState<Cart | null>(null);
  const [orders, setOrders] = useState<GuestOrder[]>([]);
  const [track, setTrack] = useState<Track | null>(null);
  const [requests, setRequests] = useState<GuestRequest[]>([]);
  const [offers, setOffers] = useState<GuestOffer[]>([]);
  const [welcome, setWelcome] = useState(false);
  const [closedWhy, setClosedWhy] = useState<string | null>(null);
  const [bill, setBill] = useState<Bill | null>(null);
  const [ways, setWays] = useState(1);
  const [tab, setTab] = useState<Tab>("menu");
  const [open, setOpen] = useState<Open>(null);
  const [toast, setToast] = useState<string | null>(null);
  const [lang, setLangState] = useState<Lang>("en");
  const [sysDark, setSysDark] = useState(false);
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const tokenRef = useRef<string | null>(null);
  const [token, setToken] = useState<string | null>(null);
  const tickRef = useRef(0);
  const [callBusy, setCallBusy] = useState<string | null>(null);
  // The order being written lives here, not in the sheet: closing the basket, a refresh from the server or a bad network never wipes the note,
  // and the same client_ref is used again until the cart really changes, so a retry can never create two orders.
  const [orderNote, setOrderNote] = useState("");
  const sendRef = useRef<{ ref: string; sig: string; sending: boolean }>({ ref: "", sig: "", sending: false });
  const langSet = useRef(false);

  const t = tr(lang);
  const look = session?.look ?? DEFAULT_LOOK;
  const dark = look.mode === "dark" || (look.mode === "auto" && sysDark);

  useEffect(() => {
    const mq = window.matchMedia("(prefers-color-scheme: dark)");
    const first = window.setTimeout(() => setSysDark(mq.matches), 0);
    const on = (e: MediaQueryListEvent) => setSysDark(e.matches);
    mq.addEventListener("change", on);
    return () => { window.clearTimeout(first); mq.removeEventListener("change", on); };
  }, []);

  const say = useCallback((m: string) => { setToast(m); window.setTimeout(() => setToast((c) => (c === m ? null : c)), 3200); }, []);

  const whyOf = (e: ApiError, where: string) => `${e.code ?? "410"}${e.details && typeof e.details === "object" && "reason" in e.details ? `/${String((e.details as { reason: unknown }).reason)}` : ""} · ${where}`;
  const closeIt = useCallback((why?: string) => { if (why) { setClosedWhy(why); console.warn("[guest] the visit looks closed:", why); } setPhase("closed"); }, []);
  const authLost = useCallback(() => { guestStore.del(qr); tokenRef.current = null; setToken(null); setAttempt((n) => n + 1); }, [qr]);

  /** Reloads everything the page shows. `withMenu` also reloads the menu (it is the biggest call, so it is not done on every tick). Offers are small, so they come with every tick: an offer the owner switches off disappears within seconds. */
  const refresh = useCallback(async (withMenu: boolean) => {
    const tk = tokenRef.current;
    if (!tk) return;
    const res = await Promise.allSettled([
      guestApi.me(tk), guestApi.cart(tk), guestApi.orders(tk), guestApi.track(tk), guestApi.requests(tk), withMenu ? guestApi.menu(tk) : Promise.resolve(null), guestApi.offers(tk),
    ]);
    for (const r of res) {
      if (r.status === "rejected" && r.reason instanceof ApiError) {
        if (r.reason.status === 410) { closeIt(whyOf(r.reason, ["me", "cart", "orders", "order", "requests", "menu", "offers"][res.indexOf(r)] ?? "?")); return; }
        if (r.reason.status === 401) { authLost(); return; }
      }
    }
    if (res[0].status === "fulfilled") setSession(res[0].value);
    if (res[1].status === "fulfilled") setCart(res[1].value);
    if (res[2].status === "fulfilled") setOrders(res[2].value.data);
    if (res[3].status === "fulfilled") setTrack(res[3].value);
    if (res[4].status === "fulfilled") setRequests(res[4].value.data);
    if (res[5].status === "fulfilled" && res[5].value) setMenu(res[5].value);
    if (res[6].status === "fulfilled" && res[6].value) setOffers(res[6].value.data);
  }, [authLost, closeIt]);

  // ---- open the visit from the QR code
  useEffect(() => {
    let off = false;
    const boot = window.setTimeout(() => setPhase("boot"), 0);
    (async () => {
      try {
        const stored = guestStore.get(qr);
        let r;
        try { r = await guestApi.scan({ qr, ...(stored ? { access_token: stored } : {}) }); }
        catch (first) {
          // An old visit of this phone has ended: that is no reason to show "closed". Scan again as a new guest and start a fresh visit.
          if (stored && first instanceof ApiError && (first.status === 410 || first.status === 401)) { guestStore.del(qr); r = await guestApi.scan({ qr }); }
          else throw first;
        }
        if (off) return;
        guestStore.set(qr, r.access_token);
        tokenRef.current = r.access_token; setToken(r.access_token);
        setSession(r.session);
        if (!langSet.current) {
          langSet.current = true;
          setLangState(guestStore.lang() ?? r.session.customer_link.language ?? r.session.look.default_language);
        }
        setClosedWhy(null);
        if (r.session.status === "closed") closeIt("scan returned a closed visit");
        else setPhase("ready");
        if (r.session.status !== "closed" && r.session.look.welcome_style !== "off") {
          let seen = false;
          try { seen = sessionStorage.getItem(`g-welcome-${qr.slice(-24)}`) === "1"; } catch { /* private mode: it just plays again */ }
          if (!seen) setWelcome(true);
        }
      } catch (e) {
        if (off) return;
        if (e instanceof ApiError && e.status === 410) { setClosedWhy(e.code ?? "SESSION_CLOSED"); setPhase("closed"); return; }
        const msg = errText(e);
        setFail(e instanceof ApiError && e.status === 404 ? { title: "This QR code is not valid", text: "Ask the staff for a new QR code." } : { title: "We could not open the menu", text: msg });
        setPhase("fail");
      }
    })();
    return () => { off = true; window.clearTimeout(boot); };
  }, [qr, attempt, closeIt]);

  // ---- after the visit is open: the data, the live stream, and a slow poll as a safety net
  const ready = phase === "ready" && !!session && !session.needs_code;
  useEffect(() => {
    if (!ready) return;
    void refresh(true);
    const tk = tokenRef.current;
    let es: EventSource | null = null;
    let timer: number | undefined;
    const bump = () => { window.clearTimeout(timer); timer = window.setTimeout(() => void refresh(true), 250); };
    if (tk && typeof EventSource !== "undefined") {
      es = new EventSource(`${GUEST_API_BASE_URL}/stream?token=${encodeURIComponent(tk)}`);
      for (const ev of EVENTS) es.addEventListener(ev, bump);
      es.addEventListener("bye", () => { es?.close(); });
    }
    const poll = window.setInterval(() => {
      if (document.hidden) return;
      tickRef.current += 1;
      void refresh(tickRef.current % 6 === 0);
    }, 9000);
    const vis = () => { if (!document.hidden) void refresh(false); };
    document.addEventListener("visibilitychange", vis);
    return () => { es?.close(); window.clearInterval(poll); window.clearTimeout(timer); document.removeEventListener("visibilitychange", vis); };
  }, [ready, refresh]);

  useEffect(() => {
    const tk = tokenRef.current;
    if (!ready || !tk || tab !== "bill") return;
    guestApi.bill(tk, ways > 1 ? ways : undefined).then(setBill).catch((e) => { if (e instanceof ApiError && e.status === 410) closeIt(whyOf(e, "bill")); });
  }, [ready, tab, ways, track?.stage, cart?.total_paise, closeIt]);

  const setLang = (l: Lang) => {
    setLangState(l); guestStore.setLang(l);
    const tk = tokenRef.current;
    if (tk && session?.customer_link.remembered) guestApi.profile(tk, { language: l }).catch(() => undefined);
  };

  const act = async <T,>(fn: (tk: string) => Promise<T>, ok?: string): Promise<T | null> => {
    const tk = tokenRef.current;
    if (!tk) return null;
    try {
      const r = await fn(tk);
      if (ok) say(ok);
      return r;
    } catch (e) {
      if (e instanceof ApiError && e.status === 410) { closeIt(whyOf(e, "action")); return null; }
      say(errText(e));
      return null;
    }
  };

  const qtyOf = (productId: string) => (cart?.lines ?? []).filter((l) => l.is_mine && l.product_id === productId).reduce((s, l) => s + l.quantity, 0);
  const addLine = async (line: CartLineIn) => {
    const c = await act((tk) => guestApi.addLine(tk, line));
    if (c) { setCart(c); setOpen(null); say(t("added")); }
  };
  const quick = async (item: MenuItem, delta = 1) => {
    if (delta < 0) {
      const l = (cart?.lines ?? []).find((x) => x.is_mine && x.product_id === item.id);
      if (!l) return;
      const c = await act((tk) => (l.quantity <= 1 ? guestApi.removeLine(tk, l.id) : guestApi.setLine(tk, l.id, { quantity: l.quantity - 1 })));
      if (c) setCart(c);
      return;
    }
    await addLine({ product_id: item.id, quantity: 1 });
  };
  /** One place sends orders. The same cart keeps the same client_ref, so a retry after a bad network can never make a second order; a changed cart gets a new one. */
  const sendOrder = async (sig: string, body: Omit<Parameters<typeof guestApi.send>[1], "client_ref">, ok: string): Promise<boolean> => {
    const st = sendRef.current;
    if (st.sending) return false; // a second tap while the first is still going
    st.sending = true;
    if (!st.ref || st.sig !== sig) { st.ref = newRef(); st.sig = sig; }
    const ref = st.ref;
    try {
      const r = await act((tk) => guestApi.send(tk, { ...body, client_ref: ref }), ok);
      if (r) { st.ref = ""; st.sig = ""; return true; }
      return false;
    } finally { st.sending = false; }
  };
  const call = async (k: GuestRequest["kind"], note?: string) => {
    const key = note ?? k;
    if (callBusy) return; // double tap: the first one is still going
    if (requests.some((r) => r.status !== "done" && (r.note ?? r.kind) === key)) { say(t("called")); return; }
    setCallBusy(key);
    try {
      const r = await act((tk) => guestApi.call(tk, { kind: k, ...(note ? { note } : {}) }), t("called"));
      if (r) setRequests((p) => [r, ...p]);
    } finally { setCallBusy(null); }
  };

  // ---------------------------------------------------------------- screens
  const frame = (children: React.ReactNode) => <GuestFrame look={look} dark={dark} lang={lang}>{children}</GuestFrame>;

  if (phase === "boot") {
    return frame(<div className="g-center"><div className="g-skel" style={{ width: "100%", maxWidth: 420 }} /><div className="g-skel" style={{ width: "100%", maxWidth: 420 }} /><div className="g-muted">{t("loading")}</div></div>);
  }
  if (phase === "fail") {
    return frame(
      <div className="g-center">
        <div className="g-bigicon" aria-hidden>📵</div>
        <h1 className="g-h1">{fail?.title}</h1>
        <p className="g-muted" style={{ maxWidth: 320 }}>{fail?.text}</p>
        <button type="button" className="g-btn" style={{ maxWidth: 260 }} onClick={() => setAttempt((n) => n + 1)}>{t("retry")}</button>
      </div>,
    );
  }
  if (phase === "closed") {
    const tk = token;
    const replaced = closedWhy === "QR_RENEWED"; const gone = closedWhy === "QR_DISCONTINUED";
    return frame(
      <div className="g-center">
        <div className="g-bigicon" aria-hidden>{replaced || gone ? "🔄" : "👋"}</div>
        <h1 className="g-h1">{replaced ? t("qrReplacedTitle") : gone ? t("qrGoneTitle") : t("closedTitle")}</h1>
        <p className="g-muted" style={{ maxWidth: 320 }}>{replaced ? t("qrReplacedText") : gone ? t("qrGoneText") : t("scanAgain")}</p>
        {!replaced && !gone && <button type="button" className="g-btn" style={{ maxWidth: 260 }} onClick={() => { guestStore.del(qr); tokenRef.current = null; setToken(null); setSession(null); setClosedWhy(null); setAttempt((n) => n + 1); }}>{t("orderAgain")}</button>}
        {tk && !replaced && !gone && <div style={{ width: "100%", maxWidth: 420 }}><RatingCard token={tk} qr={qr} lang={lang} onError={say} /></div>}
        {toast && <div className="g-notice bad">{toast}</div>}
        {closedWhy && <div className="g-small g-muted" style={{ opacity: 0.6 }}>{closedWhy}</div>}
      </div>,
    );
  }
  const s = session!;
  const logoSrc = s.outlet.has_logo && token ? `${GUEST_API_BASE_URL}/brand-logo?token=${encodeURIComponent(token)}` : null;
  const bannerSrc = (b: { id: string; image_rev?: string | null }) => (b.image_rev && token ? pictureUrl("banner-image", b.id, token, b.image_rev) : null);
  const picOf = (i: MenuItem) => (i.image_rev && token ? pictureUrl("menu-image", i.id, token, i.image_rev) : null);
  const applyOffer = async (code: string) => {
    // a tap on an offer that is already on the basket takes it off again
    if (cart?.coupon?.applies !== false && (cart?.coupon?.code ?? s.coupon?.code) === code) {
      await act((tk) => guestApi.clearCoupon(tk));
      say(`${code} · ${t("remove")}`);
      void refresh(false);
      return;
    }
    const r = await act((tk) => guestApi.coupon(tk, code));
    if (!r) return;
    say(r.applies ? `${r.code} · ${t("couponGood")} ${rs(r.discount_paise)}` : r.reason || t("couponSoon"));
    void refresh(false);
  };
  const where = s.kind === "pickup" ? t("pickup") : s.table ? `${t("tableLabel")} ${s.table.name}${s.table.floor_name ? ` · ${s.table.floor_name}` : ""}` : null;

  if (s.needs_code) {
    return frame(
      <>
        <GuestHeader look={look} lang={lang} setLang={setLang} outletName={s.outlet.name} where={where} logoSrc={logoSrc} />
        <div className="g-card" style={{ padding: 22, marginTop: 24 }}>
          <h2 className="g-h2">{t("codeTitle")}</h2>
          <p className="g-muted g-small">{t("codeHelp")}</p>
          <input className="g-input g-code" inputMode="numeric" autoFocus maxLength={4} value={code} aria-label={t("codeTitle")} onChange={(e) => setCode(e.target.value.replace(/\D/g, ""))} />
          {s.code_locked_until && <div className="g-notice warn">{new Date(s.code_locked_until).toLocaleTimeString()}</div>}
          <button type="button" className="g-btn" style={{ marginTop: 14 }} disabled={code.length < 4 || busy} onClick={async () => {
            setBusy(true);
            const r = await act((tk) => guestApi.verify(tk, code));
            setBusy(false);
            if (r) { setSession(r); setCode(""); }
          }}>{t("codeGo")}</button>
          {toast && <div className="g-notice bad">{toast}</div>}
        </div>
      </>,
    );
  }

  const lane = s.lane;
  const canOrder = s.ordering.open && lane.can_order && s.qr.state === "on" && !!menu;
  const notice: { tone: "warn" | "bad" | "good" | "info"; text: string } | null =
    s.qr.state === "off" || s.qr.state === "discontinued" ? { tone: "bad", text: s.qr.note || t("off") }
    : s.qr.state === "paused" ? { tone: "warn", text: s.qr.note || t("paused") }
    : !s.ordering.open ? { tone: "warn", text: s.ordering.message || s.ordering.reason || t("paused") }
    : lane.message && !lane.can_order ? { tone: "warn", text: lane.message } : null;
  const kitchen = menu?.kitchen;
  const kitchenNote = kitchen?.expected_wait_minutes ? `${kitchen.level === "normal" ? t("kitchenNormal") : t("kitchenBusy")} ${kitchen.expected_wait_minutes} ${t("minutes")}${kitchen.message ? ` · ${kitchen.message}` : ""}` : kitchen?.message ?? null;
  const count = (cart?.lines ?? []).reduce((n, l) => n + l.quantity, 0);
  const pendingCalls = requests.filter((r) => r.status !== "done").length;
  const awaiting = orders.filter((o) => o.status === "pending" || o.status === "awaiting_payment").length;

  const askLocation = () => {
    if (!navigator.geolocation) { say(t("needLocation")); return; }
    navigator.geolocation.getCurrentPosition(
      async (p) => { await act((tk) => guestApi.location(tk, { lat: p.coords.latitude, lng: p.coords.longitude, accuracy_m: Math.round(p.coords.accuracy) })); void refresh(false); },
      () => say(t("needLocation")), { enableHighAccuracy: true, timeout: 12000 },
    );
  };

  return (
    <GuestFrame look={look} dark={dark} lang={lang}>
      {welcome && (
        <GuestWelcome look={look} name={s.outlet.name} logoSrc={logoSrc} where={where} lang={lang}
          onDone={() => { setWelcome(false); try { sessionStorage.setItem(`g-welcome-${qr.slice(-24)}`, "1"); } catch { /* ignore */ } }} />
      )}
      <GuestHeader look={look} lang={lang} setLang={setLang} outletName={s.outlet.name} where={where} notice={notice} logoSrc={logoSrc} />
      {lane.needs_location && <button type="button" className="g-btn ghost" style={{ marginTop: 10 }} onClick={askLocation}>📍 {t("shareLocation")}</button>}

      {tab === "menu" && (menu
        ? <GuestMenuView picOf={picOf} top={<>
            <GuestBanners banners={look.banners} srcOf={bannerSrc} lang={lang} offers={look.show_offers ? offers : []} onApply={(c) => void applyOffer(c)} applied={cart?.coupon && cart.coupon.applies === false ? null : cart?.coupon?.code ?? s.coupon?.code ?? null} />
          </>} raised={count > 0} look={look} lang={lang} menu={menu} qtyOf={qtyOf} canOrder={canOrder} kitchenNote={kitchenNote}
            onPick={(i) => setOpen({ kind: "item", item: i })} onQuick={(i, d) => (needsChoice(i) && (d ?? 1) > 0 ? setOpen({ kind: "item", item: i }) : void quick(i, d))} />
        : <div className="g-stack"><div className="g-skel" /><div className="g-skel" /><div className="g-skel" /></div>)}

      {tab === "orders" && <OrdersTab lang={lang} orders={orders} track={track} show={menu?.show_prices ?? true}
        onCancel={async (id) => { const r = await act((tk) => guestApi.cancelOrder(tk, id), t("orderCancelled")); if (r) void refresh(false); }} />}

      {tab === "bill" && (
        <div className="g-stack" style={{ marginTop: 16 }}>
          {bill && (bill.items?.length ?? 0) > 0 ? (
            <div className="g-panel g-receipt">
              <div className="g-receipt-head"><h2 className="g-h2">{t("bill")}{bill.order?.order_no ? ` #${bill.order.order_no}` : ""}</h2>{where && <span className="g-tag">{where.split(" · ")[0]}</span>}</div>
              <div style={{ marginTop: 6 }}>
                {(bill.items ?? []).map((it, i) => (
                  <div className="g-line" key={i}><span>{it.quantity} × {it.name}{it.variant_name ? ` (${it.variant_name})` : ""}{it.by ? <span className="g-muted g-small"> · {it.by}</span> : null}</span><b>{rs(it.line_total_paise)}</b></div>
                ))}
              </div>
              <div className="g-line" style={{ borderTop: "1px dashed var(--g-line)", marginTop: 6 }}><span className="g-muted">{t("subtotal")}</span><span>{rs(bill.subtotal_paise)}</span></div>
              {bill.discount_paise > 0 && <div className="g-line"><span className="g-muted">{t("discount")}</span><span style={{ color: "var(--g-green)" }}>−{rs(bill.discount_paise)}</span></div>}
              <div className="g-line"><span className="g-muted">{t("tax")}</span><span>{rs(bill.tax_paise)}</span></div>
              {bill.other_charges_paise !== 0 && <div className="g-line"><span className="g-muted">{t("charges")}</span><span>{rs(bill.other_charges_paise)}</span></div>}
              <div className="g-line total"><span>{bill.final ? t("youPay") : t("total")}</span><span>{rs(bill.total_paise)}</span></div>
              {bill.discount_paise > 0 && <div className="g-saved">🎉 {t("youSaved")} {rs(bill.discount_paise)}</div>}
              <p className="g-muted g-small" style={{ margin: "6px 0 0" }}>{bill.note || t("payAtCounter")}</p>
            </div>
          ) : null}
          {bill && (bill.items?.length ?? 0) > 0 && (
            <div className="g-panel">
              <div className="g-row g-between"><b>{t("split")}</b>
                <span className="g-qty"><button type="button" aria-label="−" onClick={() => setWays((w) => Math.max(1, w - 1))}>−</button><span>{ways}</span><button type="button" aria-label="+" onClick={() => setWays((w) => Math.min(20, w + 1))}>+</button></span>
              </div>
              {bill.equal_split && <div className="g-line" style={{ marginTop: 6 }}><span className="g-muted">{t("eachPays")}</span><b>{rs(bill.equal_split.shares_paise[0])}</b></div>}
              {(bill.by_guest?.length ?? 0) > 1 && bill.by_guest.map((g, i) => <div key={i} className="g-line"><span>{g.is_me ? t("you") : g.nickname ?? "—"}</span><span>{rs(g.items_total_paise)}</span></div>)}
            </div>
          )}
          {!(bill && (bill.items?.length ?? 0) > 0) && (
            <div className="g-panel g-empty">
              <div className="g-bigicon" aria-hidden>🧾</div>
              <b>{lang === "hi" ? "अभी कुछ ऑर्डर नहीं हुआ" : "Nothing ordered yet"}</b>
              <p className="g-muted g-small" style={{ margin: "4px 0 0" }}>{lang === "hi" ? "ऑर्डर करते ही आपका बिल यहाँ दिखेगा।" : "Your bill appears here as soon as you order."}</p>
              <button type="button" className="g-btn" style={{ marginTop: 12 }} onClick={() => setTab("menu")}>{t("seeMenu")}</button>
            </div>
          )}
          {bill && (bill.items?.length ?? 0) > 0 && s.settings.bill_request_enabled && <button type="button" className="g-btn" disabled={callBusy === "bill"} onClick={() => void call("bill")}>🧾 {t("askBill")}</button>}
          {token && bill?.final && <RatingCard token={token} qr={qr} lang={lang} onError={say} />}
        </div>
      )}

      {tab === "help" && (
        <div className="g-stack" style={{ marginTop: 16 }}>
          <div className="g-panel" style={{ paddingTop: 8, paddingBottom: 8 }}>
            {QUICK.filter((q) => (q.kind === "waiter" ? s.settings.waiter_call_enabled : q.kind === "bill" ? s.settings.bill_request_enabled : s.settings.waiter_call_enabled)).map((q) => {
              const key = q.note ?? q.kind;
              const waiting = requests.some((r) => r.status !== "done" && (r.note ?? r.kind) === key);
              return (
                <button type="button" key={q.en} className="g-helprow" disabled={callBusy === key || waiting} aria-busy={callBusy === key} onClick={() => void call(q.kind, q.note)}>
                  <span className="ic" aria-hidden>{q.icon}</span>
                  <span><b>{lang === "hi" ? q.hi : q.en}</b><small>{waiting ? (lang === "hi" ? "स्टाफ को बता दिया गया" : "Staff has been told") : (lang === "hi" ? "एक टैप में बुलाएँ" : "One tap, staff comes to you")}</small></span>
                  <span className="go" aria-hidden>{waiting ? "✓" : "›"}</span>
                </button>
              );
            })}
          </div>
          {requests.filter((r) => r.status !== "done").map((r) => (
            <div className="g-panel g-row g-between" style={{ padding: 14 }} key={r.id}>
              <span>{r.note ?? r.kind} · <span className="g-muted g-small">{r.status === "seen" ? "👀" : "⏳"}</span></span>
              <button type="button" className="g-btn ghost small" onClick={async () => { await act((tk) => guestApi.withdraw(tk, r.id)); void refresh(false); }}>{t("withdraw")}</button>
            </div>
          ))}
          {(s.outlet.phone || s.outlet.address) && (
            <div className="g-panel">
              {s.outlet.address && <div className="g-line" style={{ justifyContent: "flex-start", gap: 10 }}><span aria-hidden>📍</span><span>{s.outlet.address}</span></div>}
              {s.outlet.phone && <a className="g-line" style={{ justifyContent: "flex-start", gap: 10, color: "inherit", textDecoration: "none" }} href={`tel:${s.outlet.phone}`}><span aria-hidden>📞</span><b>{s.outlet.phone}</b></a>}
            </div>
          )}
          <button type="button" className="g-btn ghost" onClick={() => setOpen({ kind: "me" })}>👤 {t("name")} · {t("phone")}</button>
          <div className="g-row" style={{ justifyContent: "center", gap: 14 }}>
            {look.instagram_url && <a className="g-muted g-small" href={look.instagram_url} target="_blank" rel="noopener noreferrer">{t("follow")}</a>}
            {look.website_url && <a className="g-muted g-small" href={look.website_url} target="_blank" rel="noopener noreferrer">{t("visitSite")}</a>}
          </div>
        </div>
      )}

      <div className="g-foot">{s.outlet.name}</div>

      <div className="g-bar">
        {toast && <div className="g-toast" role="status" style={{ position: "static", transform: "none", margin: "0 auto 10px", width: "fit-content" }}>{toast}</div>}
        {tab === "menu" && count > 0 && (
          <button type="button" className="g-basketbtn" onClick={() => setOpen({ kind: "basket" })}>
            <span className="g-bk-count" aria-hidden>{count}</span>
            <span className="g-grow" style={{ textAlign: "left" }}>{count} {count === 1 ? t("item") : t("items")}{menu?.show_prices !== false && <small>{rs(cart?.total_paise ?? 0)}</small>}</span>
            <span className="g-bk-go">{t("viewBasket")} ›</span>
          </button>
        )}
        <nav className="g-nav" role="tablist" aria-label="Menu">
          {NAV.map(([id, key, icon]) => (
            <button key={id} type="button" role="tab" aria-selected={tab === id} onClick={() => setTab(id)}>
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden>{icon}</svg>
              {t(key)}
              {id === "orders" && awaiting > 0 && <i className="dot" />}{id === "help" && pendingCalls > 0 && <i className="dot" />}
            </button>
          ))}
        </nav>
      </div>

      {open?.kind === "item" && <CustomiseSheet item={open.item} lang={lang} showPrice={menu?.show_prices !== false} maxQty={s.settings.max_qty_per_item} onAdd={addLine} onClose={() => setOpen(null)} />}
      {open?.kind === "basket" && cart && (
        <BasketSheet lang={lang} session={s} cart={cart} note={orderNote} setNote={setOrderNote} onSend={sendOrder} onClose={() => setOpen(null)} act={act} setCart={setCart} onSent={() => { setOpen(null); setOrderNote(""); setTab("orders"); void refresh(false); }} say={say} showPrice={menu?.show_prices !== false} />
      )}
      {open?.kind === "me" && <ProfileSheet lang={lang} session={s} onClose={() => setOpen(null)} act={act} onSaved={(x) => { setSession(x); say(t("saved")); setOpen(null); }} />}
    </GuestFrame>
  );
}

const newRef = () => (typeof crypto !== "undefined" && "randomUUID" in crypto ? crypto.randomUUID() : `r${Date.now()}${Math.random().toString(36).slice(2)}`);

type Act = <T,>(fn: (tk: string) => Promise<T>, ok?: string) => Promise<T | null>;

function OrdersTab({ lang, orders, track, show, onCancel }: { lang: Lang; orders: GuestOrder[]; track: Track | null; show: boolean; onCancel: (id: string) => void }) {
  const t = tr(lang);
  const stages: Array<[Track["stage"][], string]> = [[["waiting_for_staff"], t("waiting")], [["sent", "cooking"], t("cooking")], [["ready", "all_served", "billed", "paid"], t("ready")]];
  const at = track ? stages.findIndex(([ids]) => ids.includes(track.stage)) : -1;
  const stageName = { queued: t("queued"), cooking: t("cooking"), ready: t("ready"), served: t("served"), cancelled: t("orderCancelled") } as const;
  return (
    <div className="g-stack" style={{ marginTop: 16 }}>
      {track?.pickup_ready && <div className="g-notice good">{t("pickupReady")}</div>}
      {track && track.stage !== "nothing_ordered" && (
        <div className="g-panel">
          <div className="g-row g-between"><h2 className="g-h2">{t("yourOrder")}{track.order?.order_no ? ` #${track.order.order_no}` : ""}</h2>{track.eta && <span className="g-tag">~{track.eta.minutes} {t("minutes")}</span>}</div>
          <ol className="g-timeline">{stages.map(([, label], i) => <li key={i} className={i < at ? "done" : i === at ? "now" : ""}>{label}</li>)}</ol>
          <div style={{ marginTop: 8 }}>
            {track.items.map((it) => (
              <div className="g-line" key={it.id}>
                <span>{it.quantity} × {it.name}{it.variant_name ? ` (${it.variant_name})` : ""}<div className="g-muted g-small">{stageName[it.stage]}</div></span>
                {show && it.total_paise != null && <span>{rs(it.total_paise)}</span>}
              </div>
            ))}
          </div>
        </div>
      )}
      {orders.length === 0 && (!track || track.stage === "nothing_ordered") && <div className="g-panel" style={{ textAlign: "center", padding: 28 }}><div className="g-muted">{t("noOrders")}</div></div>}
      {orders.map((o) => (
        <div className="g-panel" key={o.id}>
          <div className="g-row g-between">
            <b>{new Date(o.submitted_at).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}</b>
            <span className="g-tag">{o.status === "pending" ? t("waiting") : o.status === "accepted" ? t("orderSent") : o.status === "rejected" ? t("orderRejected") : o.status === "cancelled" ? t("orderCancelled") : o.status}</span>
          </div>
          {o.lines.filter((l) => !l.removed).map((l) => <div className="g-line" key={l.line}><span>{l.quantity} × {l.name}{l.nickname ? <span className="g-muted g-small"> · {l.nickname}</span> : null}</span>{show && <span>{rs(l.total_paise)}</span>}</div>)}
          {o.reject_reason && <div className="g-notice bad">{o.reject_reason}</div>}
          {o.status === "pending" && o.is_mine !== false && <button type="button" className="g-btn ghost small" style={{ marginTop: 8 }} onClick={() => onCancel(o.id)}>{t("cancel")}</button>}
        </div>
      ))}
    </div>
  );
}

function BasketSheet({ lang, session, cart, note, setNote, onSend, onClose, act, setCart, onSent, say, showPrice }: {
  lang: Lang; session: GuestSession; cart: Cart; note: string; setNote: (v: string) => void; onSend: (sig: string, body: Omit<Parameters<typeof guestApi.send>[1], "client_ref">, ok: string) => Promise<boolean>; onClose: () => void; act: Act; setCart: (c: Cart) => void; onSent: () => void; say: (m: string) => void; showPrice: boolean;
}) {
  const t = tr(lang);
  const [name, setName] = useState(session.me.nickname ?? "");
  const [phone, setPhone] = useState(session.me.phone ?? "");
  const [codeIn, setCodeIn] = useState(session.coupon?.code ?? "");
  const [scope, setScope] = useState<"all" | "mine">("all");
  const [busy, setBusy] = useState(false);
  const mine = cart.lines.filter((l) => l.is_mine);
  const others = cart.lines.filter((l) => !l.is_mine);
  const pickup = session.kind === "pickup";
  const needId = pickup && (name.trim().length < 2 || !/^\d{10}$/.test(phone.replace(/\D/g, "").slice(-10)));
  const wait = session.settings.mode === "approval";

  const bump = async (id: string, q: number) => { const c = await act((tk) => (q <= 0 ? guestApi.removeLine(tk, id) : guestApi.setLine(tk, id, { quantity: q }))); if (c) setCart(c); };
  const lineRow = (l: Cart["lines"][number], editable: boolean) => (
    <div key={l.id} style={{ padding: "8px 0" }}>
      <div className="g-row">
        <div className="g-grow"><div style={{ fontWeight: 700 }}>{l.name}{l.variant_name ? ` (${l.variant_name})` : ""}</div>
          {l.modifiers.length > 0 && <div className="g-muted g-small">{l.modifiers.map((m) => m.name).join(", ")}</div>}
          {l.note && <div className="g-muted g-small">“{l.note}”</div>}
          {l.problem && <div className="g-small" style={{ color: "var(--g-red)", fontWeight: 700 }}>{l.problem.message}</div>}
          {!editable && l.nickname && <div className="g-muted g-small">{t("by")} {l.nickname}</div>}</div>
        {editable
          ? <span className="g-qty"><button type="button" aria-label="−" onClick={() => void bump(l.id, l.quantity - 1)}>−</button><span>{l.quantity}</span><button type="button" aria-label="+" onClick={() => void bump(l.id, l.quantity + 1)}>+</button></span>
          : <span className="g-muted">× {l.quantity}</span>}
        {showPrice && l.total_paise != null && <b style={{ minWidth: 56, textAlign: "right" }}>{rs(l.total_paise)}</b>}
      </div>
    </div>
  );

  const send = async () => {
    setBusy(true);
    const sig = `${scope}|${cart.total_paise}|${cart.lines.map((l) => `${l.id}:${l.quantity}`).join(",")}`;
    const ok = await onSend(sig, {
      expected_total_paise: cart.total_paise, scope: others.length ? scope : "all", ...(note.trim() ? { note: note.trim() } : {}),
      ...(pickup ? { name: name.trim(), phone: phone.replace(/\D/g, "").slice(-10) } : {}),
    }, wait ? t("orderSentWait") : t("orderSent"));
    setBusy(false);
    if (ok) onSent();
  };

  return (
    <Sheet title={t("basket")} onClose={onClose} lang={lang}
      foot={<button type="button" className="g-btn" disabled={busy || !cart.valid || cart.line_count === 0 || needId} onClick={send}>{busy ? t("sending") : wait ? t("sendOrderWait") : t("sendOrder")}{showPrice ? ` · ${rs(cart.total_paise)}` : ""}</button>}>
      {cart.lines.length === 0 && <p className="g-muted">{t("emptyBasket")}</p>}
      {mine.map((l) => lineRow(l, true))}
      {others.length > 0 && (
        <>
          <label className="g-label">{t("fromOthers")}</label>
          {others.map((l) => lineRow(l, false))}
          <div className="g-row" style={{ marginTop: 6 }}>
            <button type="button" className="g-chip" aria-pressed={scope === "all"} onClick={() => setScope("all")}>{lang === "hi" ? "सबका भेजें" : "Send everyone's"}</button>
            <button type="button" className="g-chip" aria-pressed={scope === "mine"} onClick={() => setScope("mine")}>{lang === "hi" ? "सिर्फ़ मेरा" : "Only mine"}</button>
          </div>
        </>
      )}
      {session.settings.coupons_enabled && cart.lines.length > 0 && (
        <div>
          <label className="g-label">{t("coupon")}</label>
          {cart.coupon && cart.coupon.applies ? (
            <div className="g-notice good g-row g-between"><span>🎟 {cart.coupon.code} · {rs(cart.coupon.discount_paise)} {t("couponGood")}</span>
              <button type="button" className="g-btn ghost small" onClick={async () => { await act((tk) => guestApi.clearCoupon(tk)); setCodeIn(""); const c = await act((tk) => guestApi.cart(tk)); if (c) setCart(c); }}>{t("remove")}</button></div>
          ) : (
            <div className="g-row">
              <input className="g-input" value={codeIn} onChange={(e) => setCodeIn(e.target.value.toUpperCase())} placeholder={t("couponPh")} aria-label={t("coupon")} />
              <button type="button" className="g-btn small" disabled={!codeIn.trim()} onClick={async () => {
                const r = await act((tk) => guestApi.coupon(tk, codeIn.trim()));
                if (r) { if (!r.applies) say(r.reason || t("couponOff")); const c = await act((tk) => guestApi.cart(tk)); if (c) setCart(c); }
              }}>{t("apply")}</button>
            </div>
          )}
          {cart.coupon && !cart.coupon.applies && <div className="g-small" style={{ color: "var(--g-amber)", marginTop: 6 }}>{cart.coupon.error?.message || cart.coupon.reason || t("couponOff")}</div>}
        </div>
      )}
      {pickup && (
        <>
          <label className="g-label" htmlFor="g-pn">{t("pickupName")}</label>
          <input id="g-pn" className="g-input" value={name} onChange={(e) => setName(e.target.value)} autoComplete="name" />
          <label className="g-label" htmlFor="g-pp">{t("pickupPhone")}</label>
          <input id="g-pp" className="g-input" inputMode="tel" value={phone} onChange={(e) => setPhone(e.target.value)} autoComplete="tel" />
        </>
      )}
      <label className="g-label" htmlFor="g-on">{t("note")}</label>
      <textarea id="g-on" className="g-input" maxLength={200} value={note} onChange={(e) => setNote(e.target.value)} placeholder={t("notePh")} />
      {showPrice && cart.lines.length > 0 && (
        <div style={{ marginTop: 12 }}>
          <div className="g-line"><span className="g-muted">{t("subtotal")}</span><span>{rs(cart.subtotal_paise)}</span></div>
          {cart.coupon?.applies && <div className="g-line"><span className="g-muted">{t("discount")}</span><span>−{rs(cart.coupon.discount_paise)}</span></div>}
          <div className="g-line"><span className="g-muted">{t("tax")}</span><span>{rs(cart.tax_paise)}</span></div>
          <div className="g-line total"><span>{t("total")}</span><span>{rs(cart.total_paise)}</span></div>
          {cart.tax_note && <p className="g-muted g-small" style={{ margin: 0 }}>{cart.tax_note}</p>}
        </div>
      )}
    </Sheet>
  );
}

function ProfileSheet({ lang, session, onClose, act, onSaved }: { lang: Lang; session: GuestSession; onClose: () => void; act: Act; onSaved: (s: GuestSession) => void }) {
  const t = tr(lang);
  const [name, setName] = useState(session.me.nickname ?? "");
  const [phone, setPhone] = useState(session.me.phone ?? "");
  const [covers, setCovers] = useState(session.covers ?? 1);
  const [remember, setRemember] = useState(session.customer_link.remembered);
  const [offers, setOffers] = useState(session.customer_link.offers_ok);
  const [busy, setBusy] = useState(false);
  const can = session.settings.remember_enabled;
  const ph = phone.replace(/\D/g, "").slice(-10);
  const save = async () => {
    setBusy(true);
    const r = await act((tk) => guestApi.profile(tk, {
      nickname: name.trim() || undefined, phone: ph.length === 10 ? ph : null, covers, language: lang,
      ...(can ? { remember_me: remember && ph.length === 10, offers_ok: remember && offers } : {}),
    }));
    setBusy(false);
    if (r) onSaved(r);
  };
  return (
    <Sheet title={t("name")} onClose={onClose} lang={lang} foot={<button type="button" className="g-btn" disabled={busy} onClick={save}>{t("save")}</button>}>
      <label className="g-label" htmlFor="g-nm">{t("name")}</label>
      <input id="g-nm" className="g-input" value={name} maxLength={40} onChange={(e) => setName(e.target.value)} autoComplete="given-name" />
      {session.settings.ask_phone !== "off" && (
        <>
          <label className="g-label" htmlFor="g-ph">{t("phone")}</label>
          <input id="g-ph" className="g-input" inputMode="tel" value={phone} onChange={(e) => setPhone(e.target.value)} autoComplete="tel" />
          <p className="g-muted g-small" style={{ margin: "4px 0 0" }}>{t("phoneHelp")}</p>
        </>
      )}
      {session.kind === "table" && (
        <>
          <label className="g-label">{t("tableCovers")}</label>
          <span className="g-qty"><button type="button" aria-label="−" onClick={() => setCovers((c) => Math.max(1, c - 1))}>−</button><span>{covers}</span><button type="button" aria-label="+" onClick={() => setCovers((c) => Math.min(30, c + 1))}>+</button></span>
        </>
      )}
      {can && session.settings.ask_phone !== "off" && (
        <div style={{ marginTop: 10 }}>
          <label className="g-check"><input type="checkbox" checked={remember} onChange={(e) => setRemember(e.target.checked)} /><span>{t("rememberMe")}<div className="g-muted g-small">{t("rememberHelp")}</div></span></label>
          {remember && <label className="g-check"><input type="checkbox" checked={offers} onChange={(e) => setOffers(e.target.checked)} /><span>{t("offersOk")}</span></label>}
        </div>
      )}
    </Sheet>
  );
}
