"use client";

import { useRef, useState } from "react";
import { FaCamera, FaCheckCircle, FaMapMarkerAlt } from "react-icons/fa";
import { prepareSelfie, whereAmI, type Where } from "../../lib/selfiePrep";
import Button from "../ui/Button";

export interface Extras { selfie: string | null; where: Where | null }

/**
 * The photo and the location a phone punch may need. The photo comes from the front camera (or a gallery pick on a computer), the location from the phone.
 * `onChange` always gives the latest photo (as text) and place; `ready` tells the punch button whether what the outlet asks for is there.
 */
export default function PunchExtras({ selfieMode, needLocation, value, onChange }: { selfieMode: "off" | "optional" | "required"; needLocation: boolean; value: Extras; onChange: (e: Extras) => void }) {
  const input = useRef<HTMLInputElement>(null);
  const [preview, setPreview] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  const pick = async (f: File | undefined) => {
    if (!f) return;
    setBusy(true); setErr(null);
    try { const r = await prepareSelfie(f); setPreview(r.preview); onChange({ ...value, selfie: r.base64 }); } catch (e) { setErr(e instanceof Error ? e.message : "The photo could not be used."); }
    finally { setBusy(false); if (input.current) input.current.value = ""; }
  };
  const locate = async () => {
    setBusy(true); setErr(null);
    try { onChange({ ...value, where: await whereAmI() }); } catch (e) { setErr(e instanceof Error ? e.message : "Could not find your location."); }
    finally { setBusy(false); }
  };

  if (selfieMode === "off" && !needLocation) return null;
  return (
    <div className="d-flex flex-column gap-3">
      {selfieMode !== "off" && (
        <div className="d-flex align-items-center gap-3">
          <input ref={input} type="file" accept="image/*" capture="user" className="visually-hidden" aria-label="Take a photo" onChange={(e) => void pick(e.target.files?.[0])} />
          {preview ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={preview} alt="Your photo" width={64} height={64} className="rounded-circle" style={{ objectFit: "cover" }} />
          ) : <span className="d-inline-flex align-items-center justify-content-center rounded-circle" style={{ width: 64, height: 64, background: "var(--bg-surface-muted)", color: "var(--text-secondary)" }} aria-hidden="true"><FaCamera size={22} /></span>}
          <div className="flex-grow-1">
            <Button variant={preview ? "secondary" : "soft"} leftIcon={<FaCamera />} loading={busy} onClick={() => input.current?.click()}>{preview ? "Take it again" : selfieMode === "required" ? "Take your photo" : "Take a photo"}</Button>
            <div className="text-secondary" style={{ fontSize: "0.76rem" }}>{selfieMode === "required" ? "A photo is needed to punch here." : "A photo is optional."}</div>
          </div>
        </div>
      )}
      {needLocation && (
        <div className="d-flex align-items-center gap-3">
          <span className="d-inline-flex align-items-center justify-content-center rounded-circle flex-shrink-0" style={{ width: 64, height: 64, background: value.where ? "var(--fv-green-100)" : "var(--bg-surface-muted)", color: value.where ? "var(--fv-green-800)" : "var(--text-secondary)" }} aria-hidden="true">{value.where ? <FaCheckCircle size={24} /> : <FaMapMarkerAlt size={22} />}</span>
          <div className="flex-grow-1">
            <Button variant={value.where ? "secondary" : "soft"} leftIcon={<FaMapMarkerAlt />} loading={busy} onClick={() => void locate()}>{value.where ? "Find my place again" : "Share my location"}</Button>
            <div className="text-secondary" style={{ fontSize: "0.76rem" }}>{value.where ? "Your place is known." : "This outlet checks that you are here."}</div>
          </div>
        </div>
      )}
      {err && <div className="alert alert-warning py-2 px-3 mb-0" role="alert" style={{ fontSize: "0.85rem" }}>{err}</div>}
    </div>
  );
}

/** Is everything the outlet asks for in place? */
export const extrasReady = (e: Extras, selfieMode: "off" | "optional" | "required", needLocation: boolean): boolean => (selfieMode !== "required" || !!e.selfie) && (!needLocation || !!e.where);
