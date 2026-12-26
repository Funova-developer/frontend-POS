"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { FaImage, FaTrash, FaUpload } from "react-icons/fa";
import Button from "../ui/Button";
import ConfirmDialog from "../ui/ConfirmDialog";
import StatusChip from "../ui/StatusChip";
import { useAction } from "../../lib/useAction";
import { billApi, type LogoItem, type LogoScope, type LogoStatus } from "../../lib/api/billApi";
import { LOGO_SIZE_OPTIONS, LOGO_STYLE_OPTIONS, billErrorText, formatBytes } from "../../lib/billText";
import { prepareLogoUpload } from "../../lib/logoImage";
import { ApiError } from "../../lib/apiClient";
import Seg from "./Seg";

/** A picture from the server (needs the person's sign-in, so it is fetched, not linked). */
function useLogoPicture(outletId: string, scope: "effective" | LogoScope, style: "clean" | "crisp" | "shaded", width: number, version: string) {
  const [url, setUrl] = useState<string | null>(null);
  useEffect(() => {
    let live = true;
    let made: string | null = null;
    if (!version) return;
    billApi.logoPicture(outletId, { scope, style, width }).then((b) => {
      if (!live) return;
      made = URL.createObjectURL(b);
      setUrl(made);
    }).catch(() => { if (live) setUrl(null); });
    return () => { live = false; if (made) URL.revokeObjectURL(made); };
  }, [outletId, scope, style, width, version]);
  return version ? url : null;
}

export default function LogoCard({ outletId, branchName, status, onStatus, showLogo, onShowLogo, size, onSize, style, onStyle, canDesign, editable }: {
  outletId: string; branchName: string; status: LogoStatus; onStatus: (s: LogoStatus) => void;
  showLogo: boolean; onShowLogo: (v: boolean) => void;
  size: "small" | "medium" | "large"; onSize: (v: "small" | "medium" | "large") => void;
  style: "crisp" | "shaded"; onStyle: (v: "crisp" | "shaded") => void;
  canDesign: boolean; editable: boolean;
}) {
  const effectiveItem = status.effective === "outlet" ? status.outlet : status.effective === "business" ? status.business : null;
  const printed = useLogoPicture(outletId, "effective", style, 360, effectiveItem?.sha256 ?? "");

  return (
    <section id="bill-logo" className="pos-surface df-card" aria-labelledby="logo-h">
      <div className="d-flex flex-wrap align-items-start justify-content-between gap-2 mb-3">
        <div style={{ flex: "1 1 300px" }}>
          <h3 id="logo-h" className="df-card-h">Logo</h3>
          <div className="small text-secondary">Printed at the top of the bill. The owner&apos;s logo is used by every branch, unless a branch has its own.</div>
        </div>
        {canDesign && (
          <label className="form-check form-switch mb-0 d-flex align-items-center gap-2">
            <input type="checkbox" role="switch" className="form-check-input" checked={showLogo} onChange={(e) => onShowLogo(e.target.checked)} aria-label="Print the logo on the bill" />
            <span className="small fw-semibold">Print on bill</span>
          </label>
        )}
      </div>

      <div className="df-logo-stage" aria-live="polite">
        {printed ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={printed} alt="Your logo as it prints" className="df-logo-print" />
        ) : (
          <div className="df-logo-none"><FaImage size={22} aria-hidden="true" /><span>{status.effective === "none" ? "No logo yet. Upload one below." : "Loading…"}</span></div>
        )}
        {effectiveItem && <div className="df-logo-cap">As it prints on this branch&apos;s bill ({status.effective === "outlet" ? "this branch's own logo" : "the business logo"})</div>}
      </div>

      {canDesign && (
        <div className="row g-3 mt-1">
          <div className="col-12 col-md-6">
            <div className="small fw-semibold mb-1">Size on the bill</div>
            <Seg value={size} onChange={onSize} options={LOGO_SIZE_OPTIONS.map((o) => ({ id: o.id, name: o.name, hint: o.hint }))} label="Logo size" />
          </div>
          <div className="col-12 col-md-6">
            <div className="small fw-semibold mb-1">Print style</div>
            <Seg value={style} onChange={onStyle} options={LOGO_STYLE_OPTIONS.map((o) => ({ id: o.id, name: o.name, hint: o.hint }))} label="Logo print style" />
          </div>
        </div>
      )}

      <div className="df-logo-sources mt-3">
        <LogoSource
          outletId={outletId} scope="business" title="Business logo" subtitle="Used by every branch" item={status.business}
          canEdit={status.can_edit_business && editable} onStatus={onStatus} note={status.can_edit_business ? undefined : "Only the owner can change this."}
        />
        <LogoSource
          outletId={outletId} scope="outlet" title={`${branchName} own logo`} subtitle="Replaces the business logo here" item={status.outlet}
          canEdit={status.can_edit_outlet && editable} onStatus={onStatus} note={status.can_edit_outlet ? undefined : "The owner or the general manager can change this."}
        />
      </div>
      <div className="small text-secondary mt-2">Logo changes apply right away. Use a PNG with a clear or white background, at least 400 dots wide, under 1 MB.</div>
    </section>
  );
}

function LogoSource({ outletId, scope, title, subtitle, item, canEdit, note, onStatus }: {
  outletId: string; scope: LogoScope; title: string; subtitle: string; item: LogoItem | null; canEdit: boolean; note?: string; onStatus: (s: LogoStatus) => void;
}) {
  const input = useRef<HTMLInputElement>(null);
  const { busy, run } = useAction();
  const [confirm, setConfirm] = useState(false);
  const [drag, setDrag] = useState(false);
  const thumb = useLogoPicture(outletId, scope, "clean", 120, item?.sha256 ?? "");

  const upload = useCallback(async (file: File | undefined) => {
    if (!file) return;
    await run(async () => {
      const { blob } = await prepareLogoUpload(file);
      try {
        onStatus(await billApi.setLogo(outletId, scope, blob));
      } catch (e) {
        if (e instanceof ApiError) throw new Error(billErrorText(e.code, e.message));
        throw e;
      }
    }, { success: scope === "business" ? "Business logo updated." : "Branch logo updated." });
    if (input.current) input.current.value = "";
  }, [onStatus, outletId, run, scope]);

  return (
    <div
      className={`df-logo-src ${drag ? "is-drag" : ""}`}
      onDragOver={(e) => { if (canEdit) { e.preventDefault(); setDrag(true); } }}
      onDragLeave={() => setDrag(false)}
      onDrop={(e) => { if (!canEdit) return; e.preventDefault(); setDrag(false); void upload(e.dataTransfer.files?.[0]); }}
    >
      <div className="df-logo-thumb">
        {thumb ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={thumb} alt="" />
        ) : <FaImage size={16} aria-hidden="true" />}
      </div>
      <div className="min-w-0 flex-grow-1">
        <div className="d-flex flex-wrap align-items-center gap-2">
          <span className="fw-semibold" style={{ fontSize: "0.88rem" }}>{title}</span>
          <StatusChip tone={item ? "success" : "neutral"}>{item ? "Set" : "Not set"}</StatusChip>
        </div>
        <div className="small text-secondary">
          {item ? `${item.width_px} × ${item.height_px}, ${formatBytes(item.size_bytes)}` : subtitle}
          {note && <span> · {note}</span>}
        </div>
      </div>
      {canEdit && (
        <div className="d-flex gap-2 flex-shrink-0">
          <input ref={input} type="file" hidden accept="image/png,image/jpeg,image/webp" onChange={(e) => void upload(e.target.files?.[0])} />
          <Button size="sm" variant="secondary" leftIcon={<FaUpload size={11} />} loading={busy} onClick={() => input.current?.click()}>{item ? "Replace" : "Upload"}</Button>
          {item && <Button size="sm" variant="danger-soft" iconOnly aria-label={`Remove ${title}`} disabled={busy} onClick={() => setConfirm(true)}><FaTrash size={11} /></Button>}
        </div>
      )}
      <ConfirmDialog
        open={confirm}
        title={`Remove the ${title.toLowerCase()}?`}
        description={scope === "business" ? "Branches without their own logo will print no logo." : "This branch will use the business logo again (if there is one)."}
        confirmLabel="Remove logo"
        danger
        submitting={busy}
        onCancel={() => setConfirm(false)}
        onConfirm={() => { void run(async () => { onStatus(await billApi.removeLogo(outletId, scope)); setConfirm(false); }, { success: "Logo removed." }); }}
      />
    </div>
  );
}
