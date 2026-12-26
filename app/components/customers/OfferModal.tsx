"use client";

import { useEffect, useState } from "react";
import { FaWhatsapp } from "react-icons/fa";
import { type CampaignBody, customerBookApi } from "../../lib/api/customerBookApi";
import { type Coupon, crmApi } from "../../lib/api/crmApi";
import { ApiError } from "../../lib/apiClient";
import { couponLook } from "../../lib/crmText";
import { couponWhat, offerText } from "../../lib/customerText";
import { useAction } from "../../lib/useAction";
import { useFeatures } from "../../lib/useFeatures";
import Button from "../ui/Button";
import FormField from "../ui/FormField";
import Modal from "../ui/Modal";

export interface Audience { label: string; segment: CampaignBody["segment"] }
type Channel = CampaignBody["channel"];
const CHANNELS: Array<[Channel, string]> = [["whatsapp", "WhatsApp"], ["sms", "SMS"], ["email", "Email"]];

/**
 * Send an offer, or a coupon code, to some guests. Only guests who agreed to marketing messages get it.
 * "Check who will get it" counts them first, without sending anything.
 */
export default function OfferModal({ audience, onClose }: { audience: Audience; onClose: () => void }) {
  const features = useFeatures();
  const { run, busy } = useAction();
  const [coupons, setCoupons] = useState<Coupon[] | null>(null);
  const [couponId, setCouponId] = useState<string>("");
  const [channel, setChannel] = useState<Channel>("whatsapp");
  const [language, setLanguage] = useState<"en" | "hi">("en");
  const [custom, setCustom] = useState<string | null>(null);
  const [counted, setCounted] = useState<{ key: string; matched: number; agreed: number } | null>(null);
  const [done, setDone] = useState<{ queued: number; agreed: number } | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const couponsOn = features.ready && features.on("coupons");

  useEffect(() => {
    if (!couponsOn) return;
    let live = true;
    void crmApi.coupons("active").then((r) => { if (live) setCoupons(r.data.filter((c) => !c.customer_id && couponLook(c).label === "Live")); }).catch(() => { if (live) setCoupons([]); });
    return () => { live = false; };
  }, [couponsOn]);

  const chosen = coupons?.find((c) => c.id === couponId) ?? null;
  const edited = custom !== null;
  const text = custom ?? (chosen ? offerText(chosen.code, couponWhat(chosen)) : "");
  const setText = (t: string) => setCustom(t);
  // The count belongs to the exact message and channel it was made for; change either and it is stale.
  const key = `${channel}|${text.trim()}`;
  const count = counted && counted.key === key ? counted : null;

  const textErr = text.trim().length < 5 ? "Write the message (at least 5 letters)." : text.length > 500 ? "Keep it under 500 letters." : null;
  const body = (dry: boolean): CampaignBody => ({ name: chosen ? `Coupon ${chosen.code}` : "Offer", channel, language, text: text.trim(), segment: audience.segment, dry_run: dry });

  const check = async () => {
    if (textErr) { setErr(textErr); return; }
    setErr(null);
    const r = await run(() => customerBookApi.campaign(body(true)), { silent: true, onError: (m) => setErr(m) });
    if (r) setCounted({ key, matched: r.matched, agreed: r.agreed });
  };
  const send = async () => {
    if (textErr) { setErr(textErr); return; }
    setErr(null);
    const r = await run(() => customerBookApi.campaign(body(false)), { silent: true, onError: (m, e) => setErr(e instanceof ApiError && e.status === 403 ? "You are not allowed to send offers." : m) });
    if (r) setDone({ queued: r.queued, agreed: r.agreed });
  };

  if (done) {
    return (
      <Modal open onClose={onClose} title="Offer sent" size="sm" footer={<Button onClick={onClose}>Done</Button>}>
        <p className="mb-2" style={{ fontSize: "0.95rem" }}><strong>{done.queued}</strong> {done.queued === 1 ? "message is" : "messages are"} on the way.</p>
        <p className="cu-muted mb-0">Guests who did not agree to offers were left out. You can follow every message in Messages.</p>
      </Modal>
    );
  }
  return (
    <Modal open onClose={onClose} title="Send an offer" description={`To: ${audience.label}`} size="md" dismissible={!busy} dirty={edited}
      footer={<><Button variant="secondary" onClick={onClose} disabled={busy}>Cancel</Button>
        <Button variant="soft" onClick={() => void check()} disabled={busy}>Check who will get it</Button>
        <Button leftIcon={<FaWhatsapp />} onClick={() => void send()} loading={busy} disabled={!count || count.agreed === 0}>{count ? `Send to ${count.agreed}` : "Send"}</Button></>}>
      <div className="d-flex flex-column gap-3">
        {couponsOn && (
          <FormField label="Coupon" optional hint="Pick one to put its code in the message.">
            {() => coupons === null ? <div className="cu-muted">Loading coupons...</div> : coupons.length === 0 ? <div className="cu-muted">No live coupon yet. Create one in Offers, or just write a message.</div> : (
              <div className="d-grid gap-2" style={{ gridTemplateColumns: "repeat(auto-fit, minmax(200px, 1fr))" }}>
                <button type="button" className={`cu-pick-card ${couponId === "" ? "active" : ""}`} onClick={() => { setCouponId(""); setCustom(null); }}><strong>No coupon</strong><span className="cu-sub">Only a message</span></button>
                {coupons.map((c) => <button key={c.id} type="button" className={`cu-pick-card ${couponId === c.id ? "active" : ""}`} onClick={() => { setCouponId(c.id); setCustom(null); }}><strong>{c.code}</strong><span className="cu-sub">{couponWhat(c)}</span></button>)}
              </div>
            )}
          </FormField>
        )}
        <div className="row g-3">
          <div className="col-12 col-sm-7"><FormField label="Send on">{() => <div className="cu-points-pills">{CHANNELS.map(([k, l]) => <button key={k} type="button" className={`pos-pill ${channel === k ? "active" : ""}`} onClick={() => setChannel(k)}>{l}</button>)}</div>}</FormField></div>
          <div className="col-12 col-sm-5"><FormField label="Language">{() => <div className="cu-points-pills">{([["en", "English"], ["hi", "हिन्दी"]] as const).map(([k, l]) => <button key={k} type="button" className={`pos-pill ${language === k ? "active" : ""}`} onClick={() => setLanguage(k)}>{l}</button>)}</div>}</FormField></div>
        </div>
        <FormField label="Message" required error={err && textErr ? textErr : null} hint={`${text.length}/500`}>
          {(p) => <textarea className="fv-input" {...p} rows={4} maxLength={500} value={text} placeholder="For example: Come this weekend and get 10% off your bill." onChange={(e) => setText(e.target.value)} style={{ fontSize: "1rem" }} />}
        </FormField>
        {text.trim() && <div><div className="cu-muted mb-1">How it will look</div><div className="cu-wa">{text.trim()}</div></div>}
        {count && <div className="fw-semibold" role="status" style={{ fontSize: "0.9rem" }}>{count.agreed === 0 ? "Nobody here agreed to offers yet, so nothing can be sent." : `${count.agreed} of ${count.matched} guests agreed to offers and will get this.`}</div>}
        {err && !textErr && <div className="text-danger small fw-semibold" role="alert">{err}</div>}
      </div>
    </Modal>
  );
}
