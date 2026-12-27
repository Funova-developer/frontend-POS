import { coreRequest } from "../coreApiClient";

/** The kitchen screens: tickets per station, the pass (expo), station load, screens and the kitchen rules. */

export type Level = "ok" | "warn" | "late" | "held";
export type ItemStatus = "sent" | "preparing" | "ready" | "served" | "cancelled";
export type KdsAction = "start" | "ready" | "recall" | "undo" | "serve" | "hold" | "fire" | "rush" | "unrush" | "ack_cancel";

export interface KdsSettings {
  default_prep_minutes: number; warn_at_percent: number; late_at_percent: number; ready_keep_minutes: number;
  stale_after_hours: number; history_minutes: number; station_capacity: number; screen_offline_after_seconds: number;
  hold_later_courses: boolean; fire_on: "ready" | "served"; sound_new: boolean; sound_late: boolean;
  show_allergens: boolean; show_local_names: boolean; group_by_course: boolean; version: number; updated_at: string;
}
export type KdsSettingsPatch = Partial<Omit<KdsSettings, "version" | "updated_at">>;

export interface KdsItem {
  id: string; product_id: string; name: string; name_local: string | null; variant: string | null; quantity: number;
  modifiers: string[]; combo: string[]; note: string | null; diet: "veg" | "non_veg" | "egg" | "vegan" | null; allergens: string[];
  spice_level: number | null; course: number; station_code: string; status: ItemStatus; held: boolean; rush: boolean;
  recall_count: number; prep_minutes: number; sent_at: string | null; fired_at: string | null; preparing_at: string | null;
  ready_at: string | null; due_at: string; elapsed_minutes: number; level: Level;
}
export interface KdsTicket {
  key: string; order_id: string; order_no: number | null; round_no: number | null; order_type: "dine_in" | "takeaway" | "delivery" | "counter";
  covers: number | null; captain: string | null; tables: string[]; sent_at: string | null; rush: boolean; items: KdsItem[];
  state: "new" | "cooking" | "ready" | "held"; level: Level;
}
export interface KdsQueue { seq: number; now: string; stations: string[]; settings: KdsSettings; tickets: KdsTicket[] }
export interface KdsExpoOrder {
  order_id: string; order_no: number | null; order_type: KdsTicket["order_type"]; captain: string | null; tables: string[];
  ready: KdsItem[]; cooking: KdsItem[]; first_ready_at: string; waiting_minutes: number; complete: boolean; eta_minutes: number;
}
export interface KdsStation {
  code: string; name: string; kds_mode: "print" | "kds" | "both"; printer_status: string | null; screens_online: number;
  waiting: number; cooking: number; ready: number; late: number; avg_prep_minutes: number | null; p90_prep_minutes: number | null;
  eta_minutes: number; load: "low" | "busy" | "overloaded";
}
export interface KdsScreen { screen_id: string; name: string; kind: "station" | "expo"; stations: string[]; app_version: string | null; last_seen_at: string; online: boolean }
export interface KdsActionResult {
  action: KdsAction; applied: string[]; unchanged: string[];
  skipped: Array<{ id: string; reason: string }>; items: Array<{ id: string; order_id: string; status: ItemStatus }>;
}
export type KdsActionBody = { action: KdsAction } & ({ item_ids: string[] } | { ticket: { order_id: string; round_no?: number | null; stations?: string[] } });

export const makeKdsApi = (outletId: string | null) => ({
  features: () => coreRequest<{ outlet_id: string | null; features: Array<{ key: string; enabled: boolean }> }>("/features", { outletId }),
  settings: () => coreRequest<KdsSettings>("/kds/settings", { outletId }),
  saveSettings: (patch: KdsSettingsPatch, version: number) => coreRequest<KdsSettings>("/kds/settings", { outletId, method: "PUT", body: { ...patch, version } }),
  stations: () => coreRequest<{ default_station_code: string; data: KdsStation[] }>("/kds/stations", { outletId }),
  queue: (stations: string[]) => coreRequest<KdsQueue>("/kds/queue", { outletId, query: { ...(stations.length ? { stations: stations.join(",") } : {}), view: "tickets" } }),
  expo: () => coreRequest<{ seq: number; now: string; data: KdsExpoOrder[] }>("/kds/expo", { outletId }),
  screens: () => coreRequest<{ offline_after_seconds: number; data: KdsScreen[] }>("/kds/screens", { outletId }),
  forgetScreen: (screenId: string) => coreRequest<unknown>(`/kds/screens/${screenId}`, { outletId, method: "DELETE" }),
  act: (body: KdsActionBody) => coreRequest<KdsActionResult>("/kds/actions", { outletId, method: "POST", body }),
});
export type KdsApi = ReturnType<typeof makeKdsApi>;
