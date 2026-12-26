"use client";

import { useEffect, useMemo, useState } from "react";
import { FaCopy, FaPrint } from "react-icons/fa";
import { useToast } from "../../context/ToastContext";
import { QrTable, makeQrApi } from "../../lib/api/qrApi";
import { ApiError } from "../../lib/apiClient";
import { PrintItem, printSheet } from "../../lib/qrPrint";
import { STATE_LOOK } from "../../lib/qrText";
import Button from "../ui/Button";
import Modal from "../ui/Modal";
import QrCodeSvg from "../ui/QrCodeSvg";
import { ErrorState, LoadingState } from "../ui/StateBoxes";

/** The table's QR code, shown right here so nobody has to leave the Tables page. Changing the QR rules stays in QR ordering. */
export default function TableQrModal({ outletId, tableId, tableName, floorName, onClose }: { outletId: string; tableId: string; tableName: string; floorName: string; onClose: () => void }) {
  const toast = useToast();
  const api = useMemo(() => makeQrApi(outletId), [outletId]);
  const [row, setRow] = useState<QrTable | null | undefined>(undefined);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    let live = true;
    api.tables().then((r) => { if (live) setRow(r.data.find((x) => x.table_id === tableId) ?? null); })
      .catch((e) => { if (live) setError(e instanceof ApiError ? e.message : "Could not load the QR code."); });
    return () => { live = false; };
  }, [api, tableId]);
  const copy = async () => { try { await navigator.clipboard.writeText(row?.url ?? ""); toast.success("Link copied.", "Copied"); } catch { toast.warning("Could not copy. Select the link and copy it by hand.", "Copy failed"); } };
  const item: PrintItem | null = row?.url ? { title: tableName, subtitle: floorName, url: row.url } : null;
  const print = () => { if (item && !printSheet([item], "Table QR codes")) toast.warning("Your browser blocked the print window. Allow pop-ups for this site and try again.", "Could not open"); };
  return (
    <Modal open onClose={onClose} title={`${tableName} QR`} description={floorName} size="sm"
      footer={<><Button variant="secondary" onClick={onClose}>Close</Button><Button leftIcon={<FaPrint size={12} />} disabled={!item} onClick={print}>Print</Button></>}>
      {error ? <ErrorState message={error} /> : row === undefined ? <LoadingState label="Loading the QR code..." /> : row === null || !row.url ? <div className="fv-notice">This table has no QR code yet. Open QR ordering to make one.</div> : (
        <div className="text-center">
          <div className="d-flex justify-content-center"><QrCodeSvg value={row.url} size={220} label={`QR code of ${tableName}`} /></div>
          {row.state !== "on" && <p className="text-warning-emphasis small mt-2 mb-0">This QR is {STATE_LOOK[row.state].label.toLowerCase()}. Guests who scan it see a message instead of the menu.</p>}
          <div className="d-flex align-items-center gap-2 mt-3">
            <input className="fv-input" readOnly value={row.url} aria-label="QR link" onFocus={(e) => e.currentTarget.select()} />
            <Button variant="secondary" iconOnly aria-label="Copy link" onClick={() => void copy()}><FaCopy size={12} /></Button>
          </div>
        </div>
      )}
    </Modal>
  );
}
