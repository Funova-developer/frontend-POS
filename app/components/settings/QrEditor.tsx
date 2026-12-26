"use client";

import { useMemo, useState } from "react";
import { FaExternalLinkAlt, FaEye, FaEyeSlash } from "react-icons/fa";
import Button from "../ui/Button";
import FormField from "../ui/FormField";
import Modal from "../ui/Modal";
import QrCodeSvg from "../ui/QrCodeSvg";
import Select from "../ui/Select";
import {
  DESCRIPTION_MAX, LABEL_MAX, cleanEntry, entryLabel, entryProblem, kindInfo, qrPayload, sameConfig, type QrEntry, type WifiSecurity,
} from "../../lib/billText";

/**
 * Adds or changes one QR code. The code is drawn live while typing, so the person can point a phone camera at the screen
 * and check it before anything is saved. It is the same code that prints.
 */
export default function QrEditor({ open, initial, isNew, onCancel, onSave }: {
  open: boolean; initial: QrEntry; isNew: boolean; onCancel: () => void; onSave: (entry: QrEntry) => void;
}) {
  const [draft, setDraft] = useState<QrEntry>(initial);
  const [showPw, setShowPw] = useState(false);
  const [touched, setTouched] = useState(false);
  const info = kindInfo(draft.type);
  const problem = useMemo(() => entryProblem(draft), [draft]);
  const payload = useMemo(() => qrPayload(draft), [draft]);
  const set = (patch: Partial<QrEntry>) => setDraft((d) => ({ ...d, ...patch }));
  const show = (field: string) => (touched && problem?.field === field ? problem.message : null);
  const isLink = payload.ok && /^https:\/\//i.test(payload.payload);
  const dirty = !sameConfig(cleanEntry(draft), cleanEntry(initial));

  const save = () => {
    setTouched(true);
    if (problem) return;
    onSave(cleanEntry(draft));
  };

  return (
    <Modal
      open={open}
      onClose={onCancel}
      title={isNew ? `Add a ${info.name} QR code` : `Change the ${info.name} QR code`}
      description={info.blurb}
      size="lg"
      dirty={dirty}
      footer={
        <>
          <Button variant="secondary" onClick={onCancel}>Cancel</Button>
          <Button onClick={save} disabled={touched && Boolean(problem)}>{isNew ? "Add code" : "Update code"}</Button>
        </>
      }
    >
      <div className="row g-4">
        <div className="col-12 col-md-7 d-flex flex-column gap-3">
          <FormField label={info.fieldLabel} required error={show("value")} hint={info.help}>
            {(p) => (
              <input {...p} className="fv-input" value={draft.value} placeholder={info.placeholder} autoComplete="off" spellCheck={false}
                onChange={(e) => set({ value: e.target.value })} onBlur={() => setTouched(true)} autoFocus />
            )}
          </FormField>

          {draft.type === "wifi" && (
            <>
              <FormField label="Security">
                {(p) => (
                  <Select id={p.id} value={draft.security ?? "WPA"} onValueChange={(v) => set({ security: v as WifiSecurity })} options={[
                    { value: "WPA", label: "Password (WPA/WPA2/WPA3)", description: "What almost every router uses" },
                    { value: "WEP", label: "Old password type (WEP)", description: "Only for very old routers" },
                    { value: "nopass", label: "Open network, no password" },
                  ]} />
                )}
              </FormField>
              {(draft.security ?? "WPA") !== "nopass" && (
                <FormField label="Wi-Fi password" required error={show("password")} hint="It is printed on every bill as a code, so use your guest network.">
                  {(p) => (
                    <div className="position-relative">
                      <input {...p} className="fv-input pe-5" type={showPw ? "text" : "password"} value={draft.password ?? ""} autoComplete="off"
                        onChange={(e) => set({ password: e.target.value })} onBlur={() => setTouched(true)} />
                      <button type="button" className="df-eye" onClick={() => setShowPw((v) => !v)} aria-label={showPw ? "Hide password" : "Show password"}>
                        {showPw ? <FaEyeSlash size={14} /> : <FaEye size={14} />}
                      </button>
                    </div>
                  )}
                </FormField>
              )}
              <label className="form-check d-flex align-items-center gap-2 mb-0">
                <input type="checkbox" className="form-check-input mt-0" checked={Boolean(draft.hidden)} onChange={(e) => set({ hidden: e.target.checked })} />
                <span style={{ fontSize: "0.85rem" }}>This network is hidden (its name is not shown in the list)</span>
              </label>
            </>
          )}

          <FormField label="Text under the code" optional error={show("label")} hint={`${(draft.label ?? "").length}/${LABEL_MAX}`}>
            {(p) => <input {...p} className="fv-input" maxLength={LABEL_MAX + 10} value={draft.label ?? ""} placeholder={info.defaultLabel} onChange={(e) => set({ label: e.target.value })} />}
          </FormField>
          <FormField label="Second line, smaller" optional error={show("description")} hint={`${(draft.description ?? "").length}/${DESCRIPTION_MAX}. For example: Show this next visit for a free dessert.`}>
            {(p) => <input {...p} className="fv-input" maxLength={DESCRIPTION_MAX + 10} value={draft.description ?? ""} placeholder="Optional" onChange={(e) => set({ description: e.target.value })} />}
          </FormField>
        </div>

        <div className="col-12 col-md-5">
          <div className="df-qr-live">
            {payload.ok ? (
              <>
                <QrCodeSvg value={payload.payload} size={190} label={`QR code: ${entryLabel(draft)}`} />
                <div className="df-qr-live-label">{entryLabel(draft)}</div>
                {(draft.description ?? "").trim() && <div className="df-qr-live-desc">{draft.description!.trim()}</div>}
                <div className="df-qr-live-hint">Point your phone camera at this code to test it. The bill prints the same code.</div>
                {isLink && (
                  <a className="df-qr-live-link" href={payload.payload} target="_blank" rel="noopener noreferrer">
                    <span className="text-truncate">{payload.payload.replace(/^https:\/\//, "")}</span><FaExternalLinkAlt size={10} />
                  </a>
                )}
              </>
            ) : (
              <div className="df-qr-live-empty">
                <div className="df-qr-ghost" aria-hidden="true" />
                <div>{touched ? payload.error : "Your code appears here as you type."}</div>
              </div>
            )}
          </div>
        </div>
      </div>
    </Modal>
  );
}
