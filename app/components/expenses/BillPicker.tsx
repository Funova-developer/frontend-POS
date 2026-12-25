"use client";

/* The pictures are bills held in memory as blob links, which next/image cannot optimise. */
/* eslint-disable @next/next/no-img-element */

import { useEffect, useMemo, useRef, useState } from "react";
import { FaCamera, FaFilePdf, FaFolderOpen, FaTimes } from "react-icons/fa";
import { ACCEPT, isAllowedType, isPdf, MAX_FILE_BYTES, MAX_FILES, sizeText } from "../../lib/expenseText";
import { fitsServer, prepareBill } from "../../lib/imagePrep";
import Button from "../ui/Button";

/** Picks bill photos and PDFs: the camera on a phone, or files on a computer. Big pictures are made smaller before they are sent. */
export default function BillPicker({ files, onChange, room = MAX_FILES, disabled, compact }: { files: File[]; onChange: (f: File[]) => void; room?: number; disabled?: boolean; compact?: boolean }) {
  const camera = useRef<HTMLInputElement>(null);
  const gallery = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const previews = useMemo(() => files.map((f) => ({ f, url: isPdf(f.type) ? null : URL.createObjectURL(f) })), [files]);
  useEffect(() => () => previews.forEach((p) => p.url && URL.revokeObjectURL(p.url)), [previews]);

  const add = async (list: FileList | null) => {
    if (!list || !list.length) return;
    setNotice(null); setBusy(true);
    const problems: string[] = [];
    const next = [...files];
    for (const raw of Array.from(list)) {
      if (next.length >= room) { problems.push(`Only ${room} file${room === 1 ? "" : "s"} can be added.`); break; }
      if (!isAllowedType(raw.type)) { problems.push(`${raw.name || "That file"} is not a photo or a PDF.`); continue; }
      const f = await prepareBill(raw);
      if (!fitsServer(f)) { problems.push(`${raw.name || "That file"} is bigger than ${Math.round(MAX_FILE_BYTES / 1048576)} MB.`); continue; }
      if (next.some((x) => x.name === f.name && x.size === f.size)) continue;
      next.push(f);
    }
    onChange(next); setBusy(false);
    if (problems.length) setNotice(problems.join(" "));
    if (camera.current) camera.current.value = "";
    if (gallery.current) gallery.current.value = "";
  };
  const full = files.length >= room;

  return (
    <div className="d-flex flex-column gap-2">
      <div className="d-flex flex-wrap gap-2 align-items-center rounded-3 p-3" style={{ border: "1.5px dashed var(--border-color)", background: "var(--surface-muted, transparent)" }}>
        <span className="d-inline-flex align-items-center justify-content-center rounded-circle" style={{ width: 40, height: 40, background: "var(--accent-soft)", color: "var(--accent)" }} aria-hidden="true"><FaCamera /></span>
        <div className="flex-grow-1" style={{ minWidth: 160 }}>
          <div className="fw-semibold" style={{ fontSize: "0.9rem" }}>{files.length ? `${files.length} file${files.length === 1 ? "" : "s"} ready` : "Photo or PDF of the bill"}</div>
          {!compact && <div className="text-secondary" style={{ fontSize: "0.78rem" }}>Make sure the seller, the date and the total can be read. Up to {room} files.</div>}
        </div>
        <Button size="sm" variant="soft" leftIcon={<FaCamera />} onClick={() => camera.current?.click()} disabled={disabled || busy || full} loading={busy}>Take a photo</Button>
        <Button size="sm" variant="secondary" leftIcon={<FaFolderOpen />} onClick={() => gallery.current?.click()} disabled={disabled || busy || full}>Choose a file</Button>
        <input ref={camera} type="file" accept="image/*" capture="environment" hidden onChange={(e) => void add(e.target.files)} aria-label="Take a photo of the bill" />
        <input ref={gallery} type="file" accept={ACCEPT} multiple hidden onChange={(e) => void add(e.target.files)} aria-label="Choose bill files" />
      </div>
      {notice && <div className="alert alert-warning py-2 px-3 mb-0" role="alert" style={{ fontSize: "0.82rem" }}>{notice}</div>}
      {previews.length > 0 && (
        <ul className="list-unstyled d-flex flex-wrap gap-2 mb-0">
          {previews.map(({ f, url }, i) => (
            <li key={`${f.name}-${f.size}-${i}`} className="position-relative rounded-3 overflow-hidden" style={{ width: 92, height: 92, border: "1px solid var(--border-color)", background: "var(--surface-muted, #f4f4f5)" }}>
              {url ? <img src={url} alt={`Bill ${i + 1}`} style={{ width: "100%", height: "100%", objectFit: "cover" }} />
                : <div className="h-100 d-flex flex-column align-items-center justify-content-center text-secondary" style={{ fontSize: "0.7rem" }}><FaFilePdf size={26} color="#b42318" aria-hidden="true" />PDF</div>}
              <span className="position-absolute bottom-0 start-0 end-0 text-center text-white" style={{ fontSize: "0.65rem", background: "rgba(0,0,0,0.55)" }}>{sizeText(f.size)}</span>
              <button type="button" className="position-absolute top-0 end-0 m-1 d-inline-flex align-items-center justify-content-center border-0 rounded-circle" style={{ width: 22, height: 22, background: "rgba(0,0,0,0.65)", color: "#fff" }}
                aria-label={`Remove bill ${i + 1}`} onClick={() => onChange(files.filter((_, j) => j !== i))} disabled={disabled}><FaTimes size={10} /></button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
