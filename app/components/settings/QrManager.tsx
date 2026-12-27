"use client";

import { useState } from "react";
import { FaArrowDown, FaArrowUp, FaPen, FaPlus, FaTrash } from "react-icons/fa";
import Button from "../ui/Button";
import ConfirmDialog from "../ui/ConfirmDialog";
import Modal from "../ui/Modal";
import { EmptyState } from "../ui/StateBoxes";
import StatusChip from "../ui/StatusChip";
import QrCodeSvg from "../ui/QrCodeSvg";
import QrEditor from "./QrEditor";
import { MAX_QR, QR_KINDS, emptyEntry, entryLabel, entrySummary, kindInfo, moveEntry, qrPayload, type QrEntry, type QrKind } from "../../lib/billText";

/**
 * The QR codes on the bill. People who may change the design add, change, move and delete codes (then press Save).
 * An outlet manager only sees the on/off switches, which work at once.
 */
export default function QrManager({ entries, onChange, canEdit, canSwitch, switching, onSwitch }: {
  entries: QrEntry[];
  onChange: (next: QrEntry[]) => void;
  canEdit: boolean;
  canSwitch: boolean;
  /** Index being switched right now (manager mode), to show it is working. */
  switching: number | null;
  onSwitch: (index: number, enabled: boolean) => void;
}) {
  const [picking, setPicking] = useState(false);
  const [editing, setEditing] = useState<{ index: number | null; entry: QrEntry } | null>(null);
  const [removing, setRemoving] = useState<number | null>(null);
  const full = entries.length >= MAX_QR;

  const flip = (i: number, enabled: boolean) => {
    if (canEdit) onChange(entries.map((e, j) => (j === i ? { ...e, enabled } : e)));
    else onSwitch(i, enabled);
  };

  return (
    <section id="bill-qr" className="pos-surface df-card" aria-labelledby="qr-h">
      <div className="d-flex flex-wrap align-items-start justify-content-between gap-2 mb-3">
        <div style={{ flex: "1 1 300px" }}>
          <h3 id="qr-h" className="df-card-h">QR codes on the bill</h3>
          <div className="small text-secondary">
            Guests scan these from the printed bill: your Google review, Instagram, Facebook, feedback form, website, Wi-Fi or any link.
            {!canEdit && canSwitch && " You can switch a code on or off. The owner adds and changes them."}
          </div>
        </div>
        {canEdit && (
          <Button size="sm" leftIcon={<FaPlus size={11} />} onClick={() => setPicking(true)} disabled={full} title={full ? `A bill can have ${MAX_QR} codes` : undefined}>
            Add QR code
          </Button>
        )}
      </div>

      {entries.length === 0 ? (
        <EmptyState
          title="No QR codes yet"
          description={canEdit ? "Add your Google review link first: it is the code that brings the most new reviews." : "The owner has not added any QR code to this bill."}
          action={canEdit ? <Button size="sm" leftIcon={<FaPlus size={11} />} onClick={() => setPicking(true)}>Add QR code</Button> : undefined}
        />
      ) : (
        <ul className="df-qr-list" aria-label="QR codes on the bill">
          {entries.map((e, i) => {
            const info = kindInfo(e.type);
            const payload = qrPayload(e);
            const payment = e.type === "upi";
            return (
              <li key={`${i}-${e.type}-${e.value}`} className={`df-qr-row ${e.enabled ? "" : "is-off"}`}>
                <div className="df-qr-thumb" aria-hidden="true">
                  {payload.ok ? <QrCodeSvg value={payload.payload} size={64} className="border-0 p-0" /> : <span className="small text-secondary">?</span>}
                </div>
                <div className="df-qr-main">
                  <div className="d-flex flex-wrap align-items-center gap-2">
                    <span className="fw-semibold" style={{ fontSize: "0.9rem" }}>{entryLabel(e)}</span>
                    <StatusChip tone={payment ? "info" : "neutral"} dot={false}>{info.name}</StatusChip>
                    {!e.enabled && <StatusChip tone="warning">Off</StatusChip>}
                  </div>
                  <div className="df-qr-sum text-truncate">{entrySummary(e)}</div>
                  {e.description && <div className="df-qr-sum text-truncate">{e.description}</div>}
                </div>
                <div className="df-qr-actions">
                  {(canEdit || canSwitch) && (
                    <label className="form-check form-switch mb-0 d-flex align-items-center" title={e.enabled ? "On the bill. Switch off to hide it" : "Hidden. Switch on to print it"}>
                      <input
                        type="checkbox" role="switch" className="form-check-input" checked={e.enabled}
                        disabled={switching === i}
                        aria-label={`${entryLabel(e)} on the bill`}
                        onChange={(ev) => flip(i, ev.target.checked)}
                      />
                    </label>
                  )}
                  {canEdit && (
                    <>
                      <Button variant="ghost" size="sm" iconOnly aria-label="Move up" disabled={i === 0} onClick={() => onChange(moveEntry(entries, i, -1))}><FaArrowUp size={11} /></Button>
                      <Button variant="ghost" size="sm" iconOnly aria-label="Move down" disabled={i === entries.length - 1} onClick={() => onChange(moveEntry(entries, i, 1))}><FaArrowDown size={11} /></Button>
                      <Button variant="ghost" size="sm" iconOnly aria-label={`Change ${entryLabel(e)}`} disabled={payment} title={payment ? "Payment codes are managed in a later update" : "Change the link or text"} onClick={() => setEditing({ index: i, entry: e })}><FaPen size={11} /></Button>
                      <Button variant="danger-soft" size="sm" iconOnly aria-label={`Delete ${entryLabel(e)}`} onClick={() => setRemoving(i)}><FaTrash size={11} /></Button>
                    </>
                  )}
                </div>
              </li>
            );
          })}
        </ul>
      )}
      {canEdit && entries.length > 0 && <div className="small text-secondary mt-2">{entries.length} of {MAX_QR} codes. The bill prints them in this order, two to a row. Changes apply to the bill after you press Save.</div>}

      {picking && (
        <KindPicker onCancel={() => setPicking(false)} onPick={(k) => { setPicking(false); setEditing({ index: null, entry: emptyEntry(k) }); }} />
      )}
      {editing && (
        <QrEditor
          key={`${editing.index}-${editing.entry.type}`}
          open
          initial={editing.entry}
          isNew={editing.index === null}
          onCancel={() => setEditing(null)}
          onSave={(entry) => {
            onChange(editing.index === null ? [...entries, entry] : entries.map((e, j) => (j === editing.index ? { ...entry, enabled: e.enabled } : e)));
            setEditing(null);
          }}
        />
      )}
      <ConfirmDialog
        open={removing !== null}
        title="Delete this QR code?"
        description={removing !== null && entries[removing] ? `“${entryLabel(entries[removing])}” will no longer print on the bill after you press Save. You can add it again later.` : ""}
        confirmLabel="Delete code"
        danger
        hint="Nothing is deleted until you press Save changes."
        onCancel={() => setRemoving(null)}
        onConfirm={() => { if (removing !== null) onChange(entries.filter((_, j) => j !== removing)); setRemoving(null); }}
      />
    </section>
  );
}

function KindPicker({ onPick, onCancel }: { onPick: (k: QrKind) => void; onCancel: () => void }) {
  return (
    <Modal open onClose={onCancel} title="What should the QR code open?" description="Pick one. You will type the link or name on the next step." size="lg">
      <div className="df-kind-grid">
        {QR_KINDS.map((k) => (
          <button key={k.id} type="button" className="df-kind" onClick={() => onPick(k.id)}>
            <span className="df-kind-name">{k.name}</span>
            <span className="df-kind-blurb">{k.blurb}</span>
          </button>
        ))}
      </div>
    </Modal>
  );
}
