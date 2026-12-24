"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { FaCamera, FaCheckCircle, FaDesktop, FaMobileAlt, FaShieldAlt } from "react-icons/fa";
import { useAuth } from "../../context/AuthContext";
import { useToast } from "../../context/ToastContext";
import { orgApi } from "../../lib/api/orgApi";
import { DeviceKindKey, Outlet, PairingCode, PairingLookup, PosDevice } from "../../lib/api/types";
import { ApiError } from "../../lib/apiClient";
import PasswordInput from "../PasswordInput";
import Button from "../ui/Button";
import Modal from "../ui/Modal";
import QrCodeSvg from "../ui/QrCodeSvg";
import Select from "../ui/Select";
import { KINDS, codeFromScan, kindLabel, prettyCode } from "./deviceText";
import QrScanner from "./QrScanner";

type Way = "show" | "scan";
type Step = "way" | "details" | "result";

function useCountdown(expiresAt?: string) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, []);
  if (!expiresAt) return 0;
  return Math.max(0, Math.floor((new Date(expiresAt).getTime() - now) / 1000));
}
const mmss = (s: number) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;

const platformName = (p?: string | null) => ({ windows: "Windows computer", android: "Android tablet", ios: "iPad / iPhone", macos: "Mac", linux: "Linux computer" } as Record<string, string>)[(p ?? "").toLowerCase()] ?? "A device";

export default function PairWizard({
  outlets,
  devices,
  onClose,
  onDone,
  initialOutletId,
}: {
  outlets: Outlet[];
  devices: PosDevice[];
  onClose: () => void;
  onDone: () => Promise<void>;
  initialOutletId?: string;
}) {
  const { can } = useAuth();
  const toast = useToast();
  const allowed = useMemo(() => outlets.filter((o) => o.is_active !== false && can("device.manage", o.id)), [outlets, can]);

  const [step, setStep] = useState<Step>("way");
  const [way, setWay] = useState<Way>("show");
  const [name, setName] = useState("");
  const [kind, setKind] = useState<DeviceKindKey>("pos");
  const [outletId, setOutletId] = useState(() => (allowed.find((o) => o.id === initialOutletId) ?? allowed[0])?.id ?? "");
  const [station, setStation] = useState("");
  const [password, setPassword] = useState("");
  const [code, setCode] = useState("");
  const [lookup, setLookup] = useState<PairingLookup | null>(null);
  const [match, setMatch] = useState("");
  const [replaces, setReplaces] = useState("");
  const [scanning, setScanning] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [created, setCreated] = useState<PairingCode | null>(null);
  const [paired, setPaired] = useState<PosDevice | null>(null);
  /** Set when the device has used the code we showed: the wizard then switches to "connected" by itself. */
  const [connected, setConnected] = useState<PosDevice | null>(null);
  const [connectedNoInfo, setConnectedNoInfo] = useState(false);
  const left = useCountdown(created?.expires_at ?? lookup?.expires_at);

  // While the code is on screen, ask every 3 seconds whether it is still waiting.
  // A code that is no longer waiting (and has not expired or been cancelled by us) was used by the device.
  const codeId = created?.id;
  const codeName = created?.name;
  const codeOutlet = created?.outlet_id;
  const codeCreatedAt = useRef(0);
  useEffect(() => {
    if (step !== "result" || !codeId || connected || connectedNoInfo) return;
    let stopped = false;
    let busyNow = false;
    const check = async () => {
      if (busyNow || stopped) return;
      busyNow = true;
      try {
        const waiting = await orgApi.listPairingCodes();
        if (stopped || waiting.some((c) => c.id === codeId)) return;
        // The code is gone. Find the device that was just paired with it.
        const list = await orgApi.listDevices({ limit: 200 });
        if (stopped) return;
        const since = (codeCreatedAt.current || Date.now()) - 60_000;
        const mine = list
          .filter((d) => d.status !== "revoked" && d.outlet_id === codeOutlet && d.name === codeName && d.paired_at && new Date(d.paired_at).getTime() >= since)
          .sort((a, b) => new Date(b.paired_at ?? 0).getTime() - new Date(a.paired_at ?? 0).getTime())[0];
        if (mine) {
          setConnected(mine);
          toast.success(`${mine.name} is connected.`, "Device paired");
        } else if (Date.now() < new Date(created?.expires_at ?? 0).getTime()) {
          // Gone before it expired, but no matching device: the code was cancelled somewhere else or used just now.
          setConnectedNoInfo(true);
        }
        void onDone();
      } catch { /* a missed check is fine, the next one runs in 3 seconds */ } finally {
        busyNow = false;
      }
    };
    const t = setInterval(() => void check(), 3000);
    return () => { stopped = true; clearInterval(t); };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [step, codeId, connected, connectedNoInfo]);

  const sameOutlet = devices.filter((d) => d.outlet_id === outletId && d.status !== "revoked" && d.kind === kind);

  const onScan = useCallback((text: string) => {
    setScanning(false);
    const c = codeFromScan(text);
    if (!c) { setError("That QR code is not a Funova pairing code. Do not scan codes from other places."); return; }
    setCode(c);
    setError(null);
  }, []);

  const doLookup = async () => {
    setBusy(true);
    setError(null);
    try {
      setLookup(await orgApi.lookupPairing(code));
    } catch (e) {
      setLookup(null);
      setError(e instanceof ApiError ? e.message : "Could not find that code.");
    } finally {
      setBusy(false);
    }
  };

  const baseOk = name.trim().length >= 2 && outletId && password.length > 0;

  const submit = async () => {
    setBusy(true);
    setError(null);
    try {
      const common = { name: name.trim(), kind, outlet_id: outletId, station: kind === "kds" && station.trim() ? station.trim() : undefined, password };
      if (way === "show") {
        codeCreatedAt.current = Date.now();
        setCreated(await orgApi.createPairingCode(common));
        setStep("result");
      } else {
        const dev = await orgApi.approvePairingRequest({ ...common, code, match_number: match });
        if (replaces) {
          try {
            await orgApi.revokeDevice(replaces, `Replaced by ${dev.name}`);
          } catch {
            toast.warning("The new device is paired, but the old one could not be removed. Remove it from the list.", "Old device still there");
          }
        }
        setPaired(dev);
        setStep("result");
        toast.success(`${dev.name} is paired.`, "Device paired");
      }
      setPassword("");
      await onDone();
    } catch (e) {
      setError(e instanceof ApiError ? e.message : "Could not pair the device.");
    } finally {
      setBusy(false);
    }
  };

  const cancelCode = async () => {
    if (!created) return onClose();
    try { await orgApi.deletePairingCode(created.id); toast.success("The code no longer works.", "Code cancelled"); await onDone(); } catch { /* already used or expired */ }
    onClose();
  };

  if (allowed.length === 0) {
    return (
      <Modal open onClose={onClose} title="Pair a device" size="md">
        <div className="small">You can pair devices only at outlets you manage, and there is none you can use right now.</div>
      </Modal>
    );
  }

  const lookedUp = way === "scan" && lookup;
  const detailsReady = baseOk && (way === "show" || (lookedUp && /^\d{4}$/.test(match)));

  return (
    <Modal open onClose={step === "result" && created && !connected && !connectedNoInfo ? cancelCode : onClose} title={step === "result" ? (created && !connected && !connectedNoInfo ? "Pair the device now" : "Device paired") : "Pair a new device"}
      description={step === "way" ? "Counters, captain handhelds, kitchen screens and more." : undefined} size="lg" dirty={step === "details" && name !== ""}>
      {step === "way" && (
        <div className="d-flex flex-column gap-3">
          <div className="row g-3" role="radiogroup" aria-label="How to pair">
            <div className="col-12 col-md-6">
              <button type="button" role="radio" aria-checked={way === "show"} className="fv-choice h-100" onClick={() => setWay("show")}>
                <span className="fv-choice-text">
                  <span className="fv-choice-title"><FaMobileAlt size={13} /> Show a code here</span>
                  <span className="small text-secondary">You get a code and a QR. The device scans the QR or you type the code on it. Good for handing a handheld to a captain.</span>
                </span>
              </button>
            </div>
            <div className="col-12 col-md-6">
              <button type="button" role="radio" aria-checked={way === "scan"} className="fv-choice h-100" onClick={() => setWay("scan")}>
                <span className="fv-choice-text">
                  <span className="fv-choice-title"><FaDesktop size={13} /> The device shows a code</span>
                  <span className="small text-secondary">Open the Funova app on the new device, choose Pair, then enter its code and 4-digit number here (or scan its QR). The safest way: it proves you are looking at that device.</span>
                </span>
              </button>
            </div>
          </div>
          <div className="pos-surface-muted p-3 small d-flex gap-2"><FaShieldAlt className="mt-1" size={13} /><span>Pairing gives a device access to your business, so we ask for your password every time, codes last 15 minutes and work once, and every pairing is recorded in the audit log.</span></div>
          <div className="d-flex justify-content-end"><Button onClick={() => setStep("details")}>Continue</Button></div>
        </div>
      )}

      {step === "details" && (
        <div className="d-flex flex-column gap-3">
          {way === "scan" && (
            <div className="pos-surface-muted p-3 d-flex flex-column gap-2">
              <div className="fw-semibold">1. The code on the device</div>
              {scanning ? <QrScanner onText={onScan} onCancel={() => setScanning(false)} /> : (
                <div className="d-flex flex-wrap gap-2 align-items-start">
                  <input aria-label="Code shown on the device" className="fv-input" style={{ maxWidth: 220, letterSpacing: ".15em", fontWeight: 700 }} placeholder="K7QM-4TXD" value={prettyCode(code)} maxLength={9}
                    onChange={(e) => { setCode(e.target.value.replace(/[^A-Za-z0-9]/g, "").toUpperCase().slice(0, 8)); setLookup(null); setError(null); }} />
                  <Button variant="secondary" leftIcon={<FaCamera size={12} />} onClick={() => setScanning(true)}>Scan QR</Button>
                  <Button onClick={() => void doLookup()} loading={busy && !lookup} disabled={code.length < 8}>Find device</Button>
                </div>
              )}
              {lookup && (
                <div className="small d-flex flex-wrap align-items-center gap-2" aria-live="polite">
                  <FaCheckCircle color="#16a34a" /> Found: {platformName(lookup.platform)}{lookup.app_version ? `, Funova ${lookup.app_version}` : ""}. Now check the 4-digit number below. Expires in {mmss(left)}.
                </div>
              )}
              {lookup && (
                <div>
                  <label className="fv-label d-block" htmlFor="pw-match">2. The 4-digit number on the device screen</label>
                  <input id="pw-match" className="fv-input" style={{ maxWidth: 140, fontSize: "1.3rem", letterSpacing: ".3em", fontWeight: 700 }} inputMode="numeric" maxLength={4} value={match}
                    onChange={(e) => setMatch(e.target.value.replace(/\D/g, ""))} />
                  <div className="fv-hint">Read it from the device itself. Five wrong numbers cancel the request.</div>
                </div>
              )}
            </div>
          )}

          {(way === "show" || lookup) && (
            <>
              <div className="row g-3">
                <div className="col-12 col-md-6">
                  <label className="fv-label" htmlFor="pw-name">Name of the device</label>
                  <input id="pw-name" className="fv-input" value={name} maxLength={60} placeholder={kind === "waiter" ? "e.g. Captain phone 1" : "e.g. Counter 1"} onChange={(e) => setName(e.target.value)} />
                  <div className="fv-hint">Staff and bills show this name.</div>
                </div>
                <div className="col-12 col-md-6">
                  <label className="fv-label">Outlet</label>
                  <Select value={outletId} onValueChange={setOutletId} options={allowed.map((o) => ({ value: o.id, label: o.name, description: o.property_name }))} />
                  <div className="fv-hint">It cannot be moved by the device itself.</div>
                </div>
                <div className="col-12">
                  <label className="fv-label">What is it?</label>
                  <Select value={kind} onValueChange={(v) => setKind(v as DeviceKindKey)} options={KINDS.map((k) => ({ value: k.key, label: k.label, description: k.description }))} />
                </div>
                {kind === "kds" && (
                  <div className="col-12 col-md-6">
                    <label className="fv-label" htmlFor="pw-station">Kitchen station <span className="fv-opt">optional</span></label>
                    <input id="pw-station" className="fv-input" value={station} maxLength={40} placeholder="e.g. Grill, Bar" onChange={(e) => setStation(e.target.value)} />
                  </div>
                )}
                {way === "scan" && sameOutlet.length > 0 && (
                  <div className="col-12">
                    <label className="fv-label">Does it replace an old device? <span className="fv-opt">optional</span></label>
                    <Select value={replaces} onValueChange={setReplaces} options={[{ value: "", label: "No, this is an extra device" }, ...sameOutlet.map((d) => ({ value: d.id, label: d.name, description: `${kindLabel(d.kind)}${d.last_seen_at ? "" : " · never connected"}` }))]} />
                    <div className="fv-hint">The old device is removed and wiped as soon as this one is paired.</div>
                  </div>
                )}
              </div>
              <div>
                <label className="fv-label" htmlFor="pw-pass">Your password</label>
                <PasswordInput id="pw-pass" value={password} onChange={(e) => setPassword(e.target.value)} autoComplete="current-password" />
                <div className="fv-hint">Asked every time, so nobody can pair a device from your open screen.</div>
              </div>
            </>
          )}
          {error && <div className="fv-error" role="alert">{error}</div>}
          <div className="d-flex justify-content-between gap-2">
            <Button variant="ghost" onClick={() => { setStep("way"); setError(null); }}>Back</Button>
            <Button onClick={() => void submit()} loading={busy && (way === "show" || Boolean(lookup))} disabled={!detailsReady}>{way === "show" ? "Make the code" : "Pair this device"}</Button>
          </div>
        </div>
      )}

      {step === "result" && created && (connected || connectedNoInfo) && (
        <div className="d-flex flex-column gap-3 align-items-center text-center" aria-live="polite">
          <FaCheckCircle size={44} color="#16a34a" />
          <div className="fw-bold fs-5">{connected ? `${connected.name} is connected` : `${created.name} is connected`}</div>
          <div className="small text-secondary">
            {connected ? `${platformName(connected.platform)}${connected.app_version ? `, Funova ${connected.app_version}` : ""}. ` : ""}
            The code is used up and no longer works.
          </div>
          <div className="pos-surface-muted p-3 small text-start w-100">Next: create PINs for the people who will work on it (Counter PINs tab). They will see their names on the device and sign in with the PIN.</div>
          <Button onClick={onClose}>Done</Button>
        </div>
      )}

      {step === "result" && created && !connected && !connectedNoInfo && (
        <div className="d-flex flex-column gap-3 align-items-center text-center">
          <div className="small text-secondary">For {created.name} ({kindLabel(created.kind)})</div>
          <div className="fv-code-big" aria-label="Pairing code">{prettyCode(created.code ?? "")}</div>
          {created.qr_link && <QrCodeSvg value={created.qr_link} size={200} label="Pairing QR code" />}
          <div className={`fw-semibold ${left === 0 ? "text-danger" : ""}`} aria-live="off">{left > 0 ? `Works for ${mmss(left)}, once` : "Expired. Make a new code."}</div>
          {left > 0 && <div className="small text-secondary">Waiting for the device. This window changes by itself when it connects.</div>}
          <ol className="fv-steps text-start">
            <li>Open the Funova app on the device and choose <strong>Pair</strong>.</li>
            <li>Scan this QR, or type the code.</li>
            <li>The device appears in the list and you can give people their PINs.</li>
          </ol>
          <div className="pos-surface-muted p-3 small text-start w-100">Anyone who has this code can add a device to your business until it expires or you cancel it. Do not send it as a photo or in a chat. If you are not pairing right now, cancel it.</div>
          <div className="d-flex gap-2"><Button variant="danger-soft" onClick={() => void cancelCode()}>Cancel the code</Button><Button onClick={onClose}>Done</Button></div>
        </div>
      )}

      {step === "result" && paired && (
        <div className="d-flex flex-column gap-3 align-items-center text-center">
          <FaCheckCircle size={40} color="#16a34a" />
          <div className="fw-bold">{paired.name} is ready</div>
          <div className="small text-secondary">It will sign in staff with a PIN. Create PINs under the Counter PINs tab.</div>
          <Button onClick={onClose}>Done</Button>
        </div>
      )}
    </Modal>
  );
}
