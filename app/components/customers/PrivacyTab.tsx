"use client";

import { FaDownload, FaTrashAlt, FaUserSlash } from "react-icons/fa";
import { type ConsentRow } from "../../lib/api/crmApi";
import { type ConsentBody, customerBookApi } from "../../lib/api/customerBookApi";
import { CONSENT_CHANNELS } from "../../lib/customerText";
import { formatDate } from "../../lib/format";
import { useAction } from "../../lib/useAction";
import Button from "../ui/Button";
import StatusChip from "../ui/StatusChip";

/** What the guest agreed to, their data, and the two ways to remove them: Delete (hides, can come back) and Erase (removes personal data for good). */
export default function PrivacyTab({ id, name, consents, canManage, onChanged, onDelete, onErase }: { id: string; name: string; consents: ConsentRow[]; canManage: boolean; onChanged: () => void | Promise<void>; onDelete: () => void; onErase: () => void }) {
  const { run, busy } = useAction();
  const find = (purpose: ConsentRow["purpose"], channel: ConsentRow["channel"]) => consents.find((c) => c.purpose === purpose && c.channel === channel);
  const flip = async (channel: ConsentBody["channel"], given: boolean) => {
    const ok = await run(() => customerBookApi.setConsent(id, { purpose: "marketing", channel, given, source: "staff", ...(given ? { notice_language: "en" as const } : {}) }), { success: given ? "Offers are on for this channel." : "Offers are off for this channel.", successTitle: name });
    if (ok) await onChanged();
  };
  const download = async () => {
    const data = await run(() => customerBookApi.exportData(id), { success: "Download started.", successTitle: "Customer data" });
    if (!data) return;
    const url = URL.createObjectURL(new Blob([JSON.stringify(data, null, 2)], { type: "application/json" }));
    Object.assign(document.createElement("a"), { href: url, download: `customer-${id.slice(0, 8)}.json` }).click();
    URL.revokeObjectURL(url);
  };
  return (
    <div className="d-flex flex-column gap-3">
      <div className="cu-card">
        <div className="cu-card-title">Messages {name} agreed to</div>
        <div className="cu-muted mb-2">Offers and coupons are sent only on a channel marked Yes. Bills and order updates need no offer consent.</div>
        {CONSENT_CHANNELS.map(([ch, label]) => {
          const m = find("marketing", ch);
          return (
            <div key={ch} className="cu-consent">
              <div><div className="fw-semibold">Offers on {label}</div><div className="cu-sub">{m ? `${m.given ? "Agreed" : "Said no"} on ${formatDate(m.at)}` : "Not asked yet"}</div></div>
              <div className="d-flex align-items-center gap-2"><StatusChip tone={m?.given ? "success" : "neutral"} dot={false}>{m?.given ? "Yes" : "No"}</StatusChip>
                {canManage && <Button size="sm" variant="secondary" disabled={busy} onClick={() => void flip(ch, !m?.given)}>{m?.given ? "Turn off" : "Guest agreed"}</Button>}</div>
            </div>
          );
        })}
      </div>
      <div className="cu-card d-flex flex-wrap justify-content-between align-items-center gap-3">
        <div><div className="cu-card-title">Their data</div><div className="cu-muted">Download everything saved about this guest, as a file.</div></div>
        <Button variant="secondary" leftIcon={<FaDownload size={12} />} onClick={() => void download()} disabled={busy}>Download their data</Button>
      </div>
      {canManage && (
        <div className="cu-danger">
          <div className="cu-card-title">Remove this customer</div>
          <div className="d-flex flex-column gap-3 mt-2">
            <div className="d-flex flex-wrap justify-content-between align-items-center gap-3"><div style={{ maxWidth: 560 }}><div className="fw-bold">Delete customer</div><div className="cu-muted">Hides them from the list and from billing. Bills and points are kept, and you can restore them any time.</div></div><Button variant="danger-soft" leftIcon={<FaTrashAlt size={12} />} onClick={onDelete}>Delete customer</Button></div>
            <div className="d-flex flex-wrap justify-content-between align-items-center gap-3"><div style={{ maxWidth: 560 }}><div className="fw-bold">Erase personal data</div><div className="cu-muted">For a privacy request. Their name, phone, email and address are wiped for good. Bills stay, without a name. This cannot be undone.</div></div><Button variant="danger" leftIcon={<FaUserSlash size={12} />} onClick={onErase}>Erase personal data</Button></div>
          </div>
        </div>
      )}
    </div>
  );
}
