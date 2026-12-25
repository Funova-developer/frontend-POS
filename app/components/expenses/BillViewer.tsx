"use client";

/* The pictures are bills held in memory as blob links, which next/image cannot optimise. */
/* eslint-disable @next/next/no-img-element */

import { useEffect, useState } from "react";
import { FaDownload, FaFilePdf } from "react-icons/fa";
import type { BillFile, ExpenseApi } from "../../lib/api/expenseApi";
import { isPdf, sizeText } from "../../lib/expenseText";
import Button from "../ui/Button";
import Modal from "../ui/Modal";
import { ErrorState, LoadingState } from "../ui/StateBoxes";
import { errText, saveBlob } from "./shared";

/** Loads a bill file with the person's sign-in and gives a link the browser can show. The link is thrown away when the screen closes. */
function useBill(api: ExpenseApi, file: BillFile | null) {
  const [state, setState] = useState<{ id: string; url: string | null; blob: Blob | null; filename: string; error: string | null } | null>(null);
  useEffect(() => {
    if (!file) return;
    let live = true; let made: string | null = null;
    api.openFile(file.url).then(({ blob, filename }) => {
      if (!live) return;
      made = URL.createObjectURL(blob);
      setState({ id: file.id, url: made, blob, filename, error: null });
    }).catch((e) => { if (live) setState({ id: file.id, url: null, blob: null, filename: "bill", error: errText(e) }); });
    return () => { live = false; if (made) URL.revokeObjectURL(made); };
  }, [api, file]);
  return file && state?.id === file.id ? state : null;
}

/** A small picture (or a PDF tile) of one bill file. Opens bigger on a click. */
export function BillThumb({ api, file, index, onOpen }: { api: ExpenseApi; file: BillFile; index: number; onOpen: () => void }) {
  const pdf = isPdf(file.content_type);
  const bill = useBill(api, pdf ? null : file);
  return (
    <button type="button" onClick={onOpen} className="p-0 rounded-3 overflow-hidden position-relative border-0" style={{ width: 112, height: 112, border: "1px solid var(--border-color)", background: "var(--surface-muted, #f4f4f5)" }} aria-label={`Open bill ${index + 1}, ${pdf ? "PDF" : "photo"}, ${sizeText(file.size_bytes)}`}>
      {pdf ? <span className="h-100 d-flex flex-column align-items-center justify-content-center text-secondary" style={{ fontSize: "0.75rem" }}><FaFilePdf size={30} color="#b42318" aria-hidden="true" />PDF</span>
        : bill?.url ? <img src={bill.url} alt="" style={{ width: "100%", height: "100%", objectFit: "cover" }} />
        : <span className="h-100 d-flex align-items-center justify-content-center text-secondary" style={{ fontSize: "0.72rem" }}>{bill?.error ? "Could not load" : "Loading..."}</span>}
      <span className="position-absolute bottom-0 start-0 end-0 text-center text-white" style={{ fontSize: "0.66rem", background: "rgba(0,0,0,0.55)" }}>Bill {index + 1} · {sizeText(file.size_bytes)}</span>
    </button>
  );
}

/** One bill at full size, with a way to save it. A PDF shows inside the window. */
export default function BillViewer({ api, file, index, count, onClose, onStep }: { api: ExpenseApi; file: BillFile | null; index: number; count: number; onClose: () => void; onStep: (delta: -1 | 1) => void }) {
  const bill = useBill(api, file);
  const pdf = !!file && isPdf(file.content_type);
  return (
    <Modal open={!!file} onClose={onClose} size="xl" title={file ? `Bill ${index + 1} of ${count}` : "Bill"}
      footer={<>
        {count > 1 && <><Button variant="secondary" onClick={() => onStep(-1)} disabled={index === 0}>Previous</Button><Button variant="secondary" onClick={() => onStep(1)} disabled={index >= count - 1}>Next</Button></>}
        <Button variant="soft" leftIcon={<FaDownload />} disabled={!bill?.blob} onClick={() => bill?.blob && saveBlob(bill.blob, bill.filename)}>Save to this device</Button>
        <Button onClick={onClose}>Close</Button>
      </>}>
      {!file ? null : bill?.error ? <ErrorState message={bill.error} /> : !bill?.url ? <LoadingState label="Opening the bill..." />
        : pdf ? <iframe title={`Bill ${index + 1}`} src={bill.url} style={{ width: "100%", height: "68vh", border: "1px solid var(--border-color)", borderRadius: 12 }} />
        : <div className="text-center"><img src={bill.url} alt={`Bill ${index + 1}`} style={{ maxWidth: "100%", maxHeight: "68vh", objectFit: "contain", borderRadius: 12 }} /></div>}
    </Modal>
  );
}
