"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { FaCopy, FaCrosshairs, FaExternalLinkAlt, FaPlug } from "react-icons/fa";
import { type PaymentConnection, type QrSettings, type QrApi } from "../../lib/api/qrApi";
import { ApiError } from "../../lib/apiClient";
import { useToast } from "../../context/ToastContext";
import { paiseToInput, rupeesToPaise } from "../../lib/money";
import { parseCoordinates, POLICY_LABEL, qrErrorText, settingsDiff, settingsProblems, splitPastedPair } from "../../lib/qrText";
import { useAction } from "../../lib/useAction";
import Button from "../ui/Button";
import ConfirmDialog from "../ui/ConfirmDialog";
import FormField from "../ui/FormField";
import Modal from "../ui/Modal";
import StatusChip from "../ui/StatusChip";
import { ErrorState, LoadingState } from "../ui/StateBoxes";
import { Choice, Section, Toggle } from "./shared";

/** The rules of QR ordering for this outlet. Changes are saved together, with one Save button. */
export default function RulesTab({ api }: { api: QrApi }) {
  const [base, setBase] = useState<QrSettings | null>(null);
  const [draft, setDraft] = useState<QrSettings | null>(null);
  const [conn, setConn] = useState<PaymentConnection | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [touched, setTouched] = useState(false);
  const [connecting, setConnecting] = useState(false);
  const [disconnecting, setDisconnecting] = useState(false);
  const { run, busy } = useAction();
  const toast = useToast();

  const load = useCallback(async () => {
    try {
      const [s, c] = await Promise.all([api.settings(), api.connection().catch(() => null)]);
      setBase(s); setDraft(s); setConn(c); setError(null);
    } catch (e) { setError(e instanceof ApiError ? e.message : "Could not load the rules."); }
  }, [api]);
  useEffect(() => { const t = setTimeout(() => void load(), 0); return () => clearTimeout(t); }, [load]);

  const problems = useMemo(() => (draft ? settingsProblems(draft) : {}), [draft]);
  const patch = useMemo(() => (base && draft ? settingsDiff(base, draft) : {}), [base, draft]);
  const dirty = Object.keys(patch).length > 0;

  if (error && !draft) return <ErrorState message={error} onRetry={() => void load()} />;
  if (!draft || !base) return <LoadingState label="Loading the rules..." />;
  const set = <K extends keyof QrSettings>(k: K, v: QrSettings[K]) => setDraft((d) => (d ? { ...d, [k]: v } : d));

  const save = async () => {
    setTouched(true);
    if (Object.keys(problems).length) { toast.warning("Fix the red parts first.", "Not saved"); return; }
    const ok = await run(() => api.saveSettings(patch, base.version), {
      success: "The rules are saved. Guests see them on their next scan.", successTitle: "Saved", silent: true,
      onError: (m, e) => {
        const code = e instanceof ApiError ? e.code : undefined;
        toast.error(qrErrorText(code, m), code === "SETTINGS_VERSION_CONFLICT" ? "Changed by someone else" : "Not saved");
        if (code === "SETTINGS_VERSION_CONFLICT") void api.settings().then((s) => { setBase(s); });
      },
    });
    if (ok) { setBase(ok); setDraft(ok); setTouched(false); }
  };

  const here = () => {
    if (!("geolocation" in navigator)) { toast.warning("This browser cannot find your place. Type the numbers instead.", "Not available"); return; }
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        set("outlet_lat", Math.round(pos.coords.latitude * 1e6) / 1e6); set("outlet_lng", Math.round(pos.coords.longitude * 1e6) / 1e6);
        if (pos.coords.accuracy > 100) toast.warning(`Your device is only sure to within ${Math.round(pos.coords.accuracy)} m. Try again outside or near a window, or paste the place from Google Maps.`, "Place is vague");
        else toast.success("Place set from this device. Stand inside the restaurant when you do this.", "Got it");
      },
      (err) => toast.warning(err.code === 1 ? "Location is blocked for this site. Allow it in the browser, or paste the place from Google Maps." : "Could not find your place. Paste it from Google Maps instead.", "No place"),
      { enableHighAccuracy: true, timeout: 15000, maximumAge: 0 },
    );
  };

  const coords = draft.outlet_lat !== null && draft.outlet_lng !== null ? `${draft.outlet_lat}, ${draft.outlet_lng}` : "";
  const razorpayReady = !!conn?.connected;

  return (
    <div className="pb-5">
      <Section title="Phone ordering" subtitle="The main switches.">
        <Toggle label="Guests can order from their phone" help="Off: guests who scan see your closed message and cannot order." checked={draft.enabled} onChange={(v) => set("enabled", v)} />
        <div className="py-2">
          <div className="fw-semibold mb-2" style={{ fontSize: "0.9rem" }}>Who accepts guest orders</div>
          <Choice label="Mode" value={draft.mode} onChange={(v) => set("mode", v)} options={[
            { value: "approval", label: "A captain accepts", help: "Safest. The kitchen sees an order only after you accept." },
            { value: "auto", label: "Straight to the kitchen", help: "Fast, but anyone who scans can send food. Best with the table code." },
          ]} />
        </div>
        <div className="py-2">
          <div className="fw-semibold mb-2" style={{ fontSize: "0.9rem" }}>Prove they are at the table</div>
          <Choice label="Table code" value={draft.verification} onChange={(v) => set("verification", v)} options={[
            { value: "none", label: "No code", help: "Scan and order." },
            { value: "table_code", label: "4 digit table code", help: "Guests type the code you show for the table." },
          ]} />
        </div>
        <div className="py-2">
          <div className="fw-semibold mb-2" style={{ fontSize: "0.9rem" }}>Who starts phone ordering at a table</div>
          <Choice label="Start" value={draft.start_session} onChange={(v) => set("start_session", v)} options={[
            { value: "guest", label: "The guest", help: "A scan of a free table is enough." },
            { value: "staff", label: "Staff first", help: "You open the table (Tables in use tab), then guests can scan." },
          ]} />
        </div>
        <Toggle label="Takeaway (pickup) QR" help="A QR for the counter or a poster. Guests give name and phone. Pickup orders always need a captain." checked={draft.allow_pickup} onChange={(v) => set("allow_pickup", v)} />
      </Section>

      <Section title="What guests see" subtitle="Buttons and details on the guest page.">
        <Toggle label="Call waiter button" checked={draft.waiter_call_enabled} onChange={(v) => set("waiter_call_enabled", v)} />
        <Toggle label="Bring the bill button" checked={draft.bill_request_enabled} onChange={(v) => set("bill_request_enabled", v)} />
        <Toggle label="Show prices" checked={draft.show_prices} onChange={(v) => set("show_prices", v)} />
        <Toggle label="One shared basket for the table" help="Everyone at the table adds to the same basket." checked={draft.group_cart} onChange={(v) => set("group_cart", v)} />
        <Toggle label="Suggest dishes" help="Shows dishes other guests ordered together with the ones in the basket." checked={draft.suggestions_enabled} onChange={(v) => set("suggestions_enabled", v)} />
        <Toggle label="Ask for a phone number (optional)" checked={draft.ask_phone === "optional"} onChange={(v) => set("ask_phone", v ? "optional" : "off")} />
        <Toggle label="Coupon box in the basket" help="Guests can type a coupon code. The discount comes from your Offers page." checked={draft.coupons_enabled} onChange={(v) => set("coupons_enabled", v)} />
        <Toggle label="Ask for a rating" help="Stars and a comment after the meal. Good ratings get your Google review link." checked={draft.feedback_enabled} onChange={(v) => set("feedback_enabled", v)} />
        <Toggle label="Let guests tick 'remember me'" help="Needs a phone number. They are saved as a customer only if the guest agrees." checked={draft.remember_enabled} onChange={(v) => set("remember_enabled", v)} disabled={draft.ask_phone === "off"} />
        {draft.feedback_enabled && (
          <FormField label="Tell the manager about ratings of" hint="Ratings this low or lower raise an alert on the manager's screen.">
            {() => <Choice label="Low rating" value={String(draft.low_rating_at)} onChange={(v) => set("low_rating_at", Number(v))} options={[{ value: "0", label: "No alert" }, { value: "2", label: "2 stars or less" }, { value: "3", label: "3 stars or less" }]} />}
          </FormField>
        )}
        <FormField label="Message when ordering is closed" optional className="mt-2">
          {(p) => <input className="fv-input" {...p} maxLength={200} value={draft.closed_message ?? ""} placeholder="We are closed. See you tomorrow!" onChange={(e) => set("closed_message", e.target.value.trim() ? e.target.value : null)} />}
        </FormField>
      </Section>

      <Section title="Are they really here?" subtitle="Ask the guest's phone where it is. A guest far from the restaurant can only call a captain, not order. It is a helpful check, not proof: a phone can fake its place, so keep a captain accepting orders.">
        <Toggle label="Check the guest's place" checked={draft.location_check} onChange={(v) => set("location_check", v)} />
        {draft.location_check && (
          <div className="d-flex flex-column gap-3 mt-2">
            <FormField label="Where the restaurant is" required error={touched ? problems.location ?? null : null} hint="Stand inside the restaurant and press the button. Or paste the two numbers from Google Maps (press and hold on the spot).">
              {(p) => (
                <div className="d-flex flex-wrap gap-2">
                  <input className="fv-input" style={{ maxWidth: 300 }} {...p} inputMode="decimal" placeholder="30.086900, 78.267600" value={coords}
                    onChange={(e) => { const pair = splitPastedPair(e.target.value); if (pair) { const c = parseCoordinates(pair[0], pair[1]); if (c) { set("outlet_lat", c.lat); set("outlet_lng", c.lng); } } else if (e.target.value.trim() === "") { set("outlet_lat", null); set("outlet_lng", null); } }} />
                  <Button variant="secondary" leftIcon={<FaCrosshairs size={12} />} onClick={here}>Use my current place</Button>
                  {draft.outlet_lat !== null && draft.outlet_lng !== null ? <a className="btn btn-link text-decoration-none" href={`https://www.google.com/maps?q=${draft.outlet_lat},${draft.outlet_lng}`} target="_blank" rel="noopener noreferrer"><FaExternalLinkAlt size={11} className="me-1" />Check on map</a> : null}
                </div>
              )}
            </FormField>
            <FormField label="How far from the restaurant is still OK (metres)" required error={touched ? problems.range ?? null : null} hint="GPS drifts inside buildings. 30 to 100 metres works for most restaurants. A table can have its own range in the Tables tab.">
              {(p) => <input className="fv-input" style={{ maxWidth: 160 }} {...p} inputMode="numeric" value={String(draft.range_meters)} onChange={(e) => set("range_meters", Number(e.target.value.replace(/[^\d]/g, "")) || 0)} />}
            </FormField>
            <div>
              <div className="fw-semibold mb-2" style={{ fontSize: "0.9rem" }}>A guest who is far away or will not share the place</div>
              <Choice label="Far policy" value={draft.far_policy} onChange={(v) => set("far_policy", v)} options={[
                { value: "request_only", label: "May call a captain", help: "They cannot order, but can ask for help. Good for the front desk." },
                { value: "block", label: "Cannot do anything", help: "The page only says to come to the restaurant." },
              ]} />
            </div>
            <p className="text-secondary small mb-0">Guests who type the table code count as at the table, even if their GPS fails. Phones only share their place when the guest page is on https.</p>
          </div>
        )}
      </Section>

      <Section title="Paying from the phone" subtitle="Guests can pay for their order before it goes to the kitchen. Money goes straight to you, never through Funova.">
        <Choice label="How guests pay" value={draft.pay_provider} onChange={(v) => { set("pay_provider", v); if (v === "none") set("pay_policy", "off"); else if (draft.pay_policy === "off") set("pay_policy", "optional"); }} options={[
          { value: "none", label: "Not in the app", help: "Guests pay at the counter or table." },
          { value: "manual_upi", label: "Our own UPI id", help: "Guest pays in their UPI app. You check your bank app and confirm." },
          { value: "razorpay", label: "Razorpay", help: razorpayReady ? "Cards, UPI and wallets. Confirms by itself." : "Connect Razorpay below first.", disabled: !razorpayReady && draft.pay_provider !== "razorpay" },
        ]} />
        {draft.pay_provider === "manual_upi" && (
          <div className="row g-3 mt-1">
            <div className="col-12 col-md-6"><FormField label="Your UPI id" required error={touched ? problems.upi ?? null : null} hint="Where guests send money, like cafe@okbank.">
              {(p) => <input className="fv-input" {...p} autoCapitalize="none" autoCorrect="off" value={draft.pay_upi_id ?? ""} onChange={(e) => set("pay_upi_id", e.target.value.trim() || null)} />}
            </FormField></div>
            <div className="col-12 col-md-6"><FormField label="Name shown to guests" optional hint="The name on your bank account or your restaurant name.">
              {(p) => <input className="fv-input" {...p} maxLength={60} value={draft.pay_payee_name ?? ""} onChange={(e) => set("pay_payee_name", e.target.value.trim() ? e.target.value : null)} />}
            </FormField></div>
          </div>
        )}
        {draft.pay_provider !== "none" && (
          <div className="mt-3">
            <div className="fw-semibold mb-2" style={{ fontSize: "0.9rem" }}>When must guests pay</div>
            <Choice label="Payment rule" value={draft.pay_policy} onChange={(v) => set("pay_policy", v)} options={(["optional", "required_pickup", "required_all"] as const).map((v) => ({ value: v, label: POLICY_LABEL[v] }))} />
            {touched && problems.policy ? <div className="text-danger small mt-1">{problems.policy}</div> : null}
            {draft.pay_policy === "required_all" && <p className="text-secondary small mt-2 mb-0">Guests who cannot pay from the phone cannot order from it. Choose this only if most of your guests use UPI.</p>}
          </div>
        )}

        <div className="rounded-3 border p-3 mt-3">
          <div className="d-flex flex-wrap justify-content-between align-items-center gap-2">
            <div>
              <div className="fw-semibold d-flex align-items-center gap-2">Razorpay account {conn?.connected ? <StatusChip tone="success">Connected</StatusChip> : <StatusChip>Not connected</StatusChip>}{conn?.mode ? <StatusChip tone={conn.mode === "live" ? "info" : "warning"}>{conn.mode === "live" ? "Live money" : "Test mode: no real money"}</StatusChip> : null}</div>
              <div className="text-secondary small">{conn?.connected ? `Key ${conn.key_hint ?? ""}. The secret is stored encrypted and is never shown again.` : "Use your own Razorpay account so payments go straight to your bank."}</div>
            </div>
            <div className="d-flex gap-2">
              {conn?.connected && <Button variant="danger-soft" size="sm" onClick={() => setDisconnecting(true)}>Disconnect</Button>}
              <Button variant="secondary" size="sm" leftIcon={<FaPlug size={11} />} onClick={() => setConnecting(true)}>{conn?.connected ? "Change keys" : "Connect"}</Button>
            </div>
          </div>
        </div>
      </Section>

      <Section title="Limits" subtitle="Keeps one phone from sending a huge or endless order.">
        <div className="row g-3">
          {([
            ["pending_timeout_minutes", "Unanswered order expires after (minutes)"],
            ["max_pending_orders", "Orders waiting at once, per table"],
            ["max_items_per_order", "Most dishes in one order"],
            ["max_qty_per_item", "Most of one dish"],
            ["session_hours", "A table's phone ordering ends after (hours)"],
          ] as const).map(([k, label]) => (
            <div className="col-12 col-md-6" key={k}><FormField label={label}>
              {(p) => <input className="fv-input" {...p} inputMode="numeric" value={String(draft[k])} onChange={(e) => set(k, Number(e.target.value.replace(/[^\d]/g, "")) || 0)} />}
            </FormField></div>
          ))}
          <div className="col-12 col-md-6"><FormField label="Largest order (₹)" error={rupeesToPaise(paiseToInput(draft.max_order_paise)) === null ? "Type an amount." : null}>
            {(p) => <input className="fv-input" {...p} inputMode="decimal" defaultValue={paiseToInput(draft.max_order_paise)} key={base.version} onBlur={(e) => { const v = rupeesToPaise(e.target.value); if (v && v >= 100) set("max_order_paise", v); else e.target.value = paiseToInput(draft.max_order_paise); }} />}
          </FormField></div>
          <div className="col-12 col-md-6"><FormField label="No orders after (time)" optional error={touched ? problems.last ?? null : null} hint="Like 22:30. Empty means no limit.">
            {(p) => <input className="fv-input" {...p} type="time" value={draft.last_order_time ?? ""} onChange={(e) => set("last_order_time", e.target.value || null)} />}
          </FormField></div>
        </div>
      </Section>

      {dirty && (
        <div className="position-sticky bottom-0 pos-surface p-3 d-flex flex-wrap justify-content-between align-items-center gap-2" style={{ boxShadow: "0 -6px 20px rgba(0,0,0,0.08)", zIndex: 5 }} role="region" aria-label="Unsaved changes">
          <span className="fw-semibold">You changed {Object.keys(patch).length} thing{Object.keys(patch).length === 1 ? "" : "s"}.</span>
          <span className="d-flex gap-2"><Button variant="secondary" disabled={busy} onClick={() => { setDraft(base); setTouched(false); }}>Undo changes</Button><Button loading={busy} onClick={() => void save()}>Save rules</Button></span>
        </div>
      )}

      {connecting && <ConnectModal api={api} conn={conn} onClose={() => setConnecting(false)} onDone={async (c) => { setConn(c); setConnecting(false); await load(); }} />}
      <ConfirmDialog open={disconnecting} title="Disconnect Razorpay?" description="Guests can no longer pay by Razorpay. Orders waiting for payment are cancelled." confirmLabel="Disconnect" danger submitting={busy}
        onCancel={() => setDisconnecting(false)}
        onConfirm={async () => {
          const ok = await run(() => api.disconnect(), { success: "Razorpay is disconnected.", successTitle: "Done", silent: true, onError: (m, e) => toast.error(qrErrorText(e instanceof ApiError ? e.code : undefined, m), "Not disconnected") });
          if (ok) { setDisconnecting(false); await load(); }
        }} />
    </div>
  );
}

function ConnectModal({ api, conn, onClose, onDone }: { api: QrApi; conn: PaymentConnection | null; onClose: () => void; onDone: (c: PaymentConnection) => void | Promise<void> }) {
  const [keyId, setKeyId] = useState("");
  const [secret, setSecret] = useState("");
  const [hook, setHook] = useState("");
  const [touched, setTouched] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const { run, busy } = useAction();
  const toast = useToast();
  const bad = { id: !/^rzp_(test|live)_[A-Za-z0-9]{6,}$/.test(keyId.trim()), secret: secret.trim().length < 10, hook: hook.trim().length < 6 };
  const copy = async () => { try { await navigator.clipboard.writeText(conn?.webhook_url ?? ""); toast.success("Webhook address copied.", "Copied"); } catch { toast.warning("Could not copy. Select it and copy by hand.", "Copy failed"); } };
  const ready = conn?.key_storage_ready !== false;
  return (
    <Modal open onClose={onClose} title="Connect Razorpay" size="lg" dismissible={!busy} dirty={!!(keyId || secret || hook)}
      description="Use the keys of your own Razorpay account. We keep them encrypted and never show the secret again."
      footer={<><Button variant="secondary" onClick={onClose} disabled={busy}>Cancel</Button>
        <Button loading={busy} disabled={!ready} onClick={async () => {
          setTouched(true); if (bad.id || bad.secret || bad.hook) return;
          const ok = await run(() => api.connect({ key_id: keyId.trim(), key_secret: secret.trim(), webhook_secret: hook.trim() }), {
            success: "Razorpay is connected. Now choose it under Paying from the phone.", successTitle: "Connected", silent: true,
            onError: (m, e) => setFormError(qrErrorText(e instanceof ApiError ? e.code : undefined, m)),
          });
          if (ok) await onDone(ok);
        }}>Save and connect</Button></>}>
      <div className="d-flex flex-column gap-3">
        {!ready && <div className="alert alert-warning mb-0" role="alert">This server cannot store payment keys yet. Ask Funova to finish the payment setup, then come back.</div>}
        <ol className="small ps-3 mb-0" style={{ listStyle: "decimal" }}>
          <li>In Razorpay, open Settings, then API Keys, and make a key. Copy the Key Id and the Key Secret.</li>
          <li>Open Settings, then Webhooks, and add this address. Pick the events <strong>payment.captured</strong> and <strong>order.paid</strong>. Type a secret of your own there.</li>
          <li>Come back here and put the three values in.</li>
        </ol>
        {conn?.webhook_url ? (
          <div className="d-flex align-items-center gap-2">
            <input className="fv-input" readOnly value={conn.webhook_url} aria-label="Webhook address" onFocus={(e) => e.currentTarget.select()} />
            <Button variant="secondary" iconOnly aria-label="Copy webhook address" onClick={() => void copy()}><FaCopy size={12} /></Button>
          </div>
        ) : <div className="alert alert-warning mb-0" role="alert">The public address of the server is not set, so Razorpay cannot reach us. Ask Funova to set it, then try again.</div>}
        <FormField label="Key Id" required error={touched && bad.id ? "It starts with rzp_test_ or rzp_live_." : null}>{(p) => <input className="fv-input" {...p} autoComplete="off" autoCapitalize="none" value={keyId} onChange={(e) => setKeyId(e.target.value)} />}</FormField>
        <FormField label="Key Secret" required error={touched && bad.secret ? "Paste the Key Secret." : null}>{(p) => <input className="fv-input" {...p} type="password" autoComplete="off" value={secret} onChange={(e) => setSecret(e.target.value)} />}</FormField>
        <FormField label="Webhook secret" required error={touched && bad.hook ? "Type the secret you set for the webhook." : null}>{(p) => <input className="fv-input" {...p} type="password" autoComplete="off" value={hook} onChange={(e) => setHook(e.target.value)} />}</FormField>
        {formError && <div className="alert alert-danger mb-0" role="alert">{formError}</div>}
      </div>
    </Modal>
  );
}
