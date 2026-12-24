import type { OutletSettings } from "./api/diningApi";
import { percentToBp } from "./money.ts";

/** Short code for a new item: first letters of the words, e.g. "Paneer Tikka" -> PT. Only a starting point; the person can change it. */
export function suggestSku(name: string): string {
  const words = name.trim().split(/\s+/).filter(Boolean);
  const base = words.length > 1 ? words.map((w) => w[0]).join("") : words[0]?.slice(0, 4) ?? "";
  return base.toUpperCase().replace(/[^A-Z0-9]/g, "");
}

/** Make T1 to T20 in one go. Checks the names so a second run does not make T1 twice. */
export function nextBulkStart(existing: string[], prefix: string): number {
  const rx = new RegExp(`^${prefix.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}(\\d+)$`);
  let max = 0;
  for (const n of existing) { const m = rx.exec(n); if (m) max = Math.max(max, Number(m[1])); }
  return max + 1;
}

export type Form = Record<keyof OutletSettings, string | boolean>;
export const toForm = (s: OutletSettings): Form => ({
  ...s,
  legal_name: s.legal_name ?? "", trade_name: s.trade_name ?? "", address_line1: s.address_line1 ?? "", address_line2: s.address_line2 ?? "", city: s.city ?? "",
  state_code: s.state_code ?? "", pincode: s.pincode ?? "", phone: s.phone ?? "", email: s.email ?? "", gstin: s.gstin ?? "", fssai_number: s.fssai_number ?? "",
  bill_header: s.bill_header ?? "", bill_footer: s.bill_footer ?? "", logo_media_id: s.logo_media_id ?? "",
  composition_rate_bp: String(s.composition_rate_bp / 100), service_charge_bp: String(s.service_charge_bp / 100), offline_window_hours: String(s.offline_window_hours), paper_width_mm: String(s.paper_width_mm),
}) as unknown as Form;

/** What to send: only the fields that changed, in the types the server wants. Text left empty becomes null. */
export function diffSettings(base: Form, now: Form): Partial<OutletSettings> {
  const out: Record<string, unknown> = {};
  (Object.keys(now) as (keyof OutletSettings)[]).forEach((k) => {
    if (now[k] === base[k]) return;
    const v = now[k];
    if (k === "composition_rate_bp" || k === "service_charge_bp") out[k] = percentToBp(String(v));
    else if (k === "offline_window_hours" || k === "paper_width_mm") out[k] = Number(v);
    else if (typeof v === "string") out[k] = v.trim() === "" ? null : v.trim();
    else out[k] = v;
  });
  // These two are never empty on the server: they keep their old value when left blank.
  delete out.timezone; delete out.business_day_cutoff;
  if (now.timezone !== base.timezone && String(now.timezone).trim()) out.timezone = String(now.timezone).trim();
  if (now.business_day_cutoff !== base.business_day_cutoff && String(now.business_day_cutoff).trim()) out.business_day_cutoff = String(now.business_day_cutoff).trim();
  return out as Partial<OutletSettings>;
}

