import { coreRequest } from "../coreApiClient";

/** Offline work: how terminals and LAN hubs are doing, what waits for a manager, and the rules for working offline. */

export type CommandStatus = "applied" | "rejected" | "attention" | "blocked" | "dismissed";

export interface SyncStatus {
  enabled: boolean;
  devices: { total: number; online: number; offline: number; blocked: number };
  pending_on_terminals: number;
  hubs: { total: number; online: number; offline: number; blocked: number; pending_enrollment: number; holding_for_cloud: number };
  needs_attention: { attention: number; rejected: number; blocked: number };
  warnings: Array<{ code: "BACKUP_OVERDUE" | "CLOCK_OFF" | "PASS_EXPIRING" | "HUB_OFFLINE" | "HUB_HOLDING_WORK"; device_id: string; message: string }>;
  server_time: string;
}
export interface SyncSettings {
  outlet_id: string; enabled: boolean; max_offline_hours: number; max_late_sync_days: number; max_clock_skew_seconds: number;
  honor_offline_prices: boolean; allow_negative_stock: boolean; allow_offline_refund: boolean; allow_offline_reopen: boolean;
  allow_offline_cancel_bill: boolean; backup_warn_days: number; device_offline_after_seconds: number; version: number; updated_at: string;
}
export type SyncSettingsPatch = Partial<Omit<SyncSettings, "outlet_id" | "version" | "updated_at">>;
export interface SyncDevice {
  device_id: string; name: string | null; kind: string | null; platform: string | null; app_version: string | null; series_no: number | null;
  status: "active" | "blocked"; block_reason: string | null; blocked_at: string | null; online: boolean; last_seen_at: string | null;
  last_push_at: string | null; last_pull_at: string | null; offline_since: string | null; pending_count: number; oldest_pending_at: string | null;
  clock_offset_ms: number; clock_off: boolean; last_backup_at: string | null; backup_overdue: boolean; pass_expires_at: string | null;
  pass_hours_left: number | null; hub_id: string | null; via_hub_at: string | null; storage_free_mb: number | null; last_seq: number;
}
export interface SyncCommand {
  id: string; device_id: string; seq: number; type: string; status: CommandStatus; order_id: string | null; actor_name: string | null;
  client_time: string; effective_at: string; received_at: string; applied_at: string | null; offline: boolean; lag_seconds: number;
  code: string | null; message: string | null; details: unknown; result: unknown; flags: string[]; attempts: number; blocked_by: string | null;
  resolution: string | null; resolution_note: string | null; resolved_by_name: string | null; resolved_at: string | null; hub_id: string | null;
  payload?: unknown;
}
export interface SyncReport {
  totals: { syncs: number; orders_opened: number; bills: number; sales_paise: number; collected_paise: number; commands: number; applied: number; duplicates: number; needing_attention: number; variances: number; variance_paise: number; offline_seconds: number };
  periods: Array<{ batch_id: string; device_id: string; received_at: string; offline_since: string | null; first_work_at: string | null; last_work_at: string | null; offline_seconds: number; orders_opened: number; bills: number; sales_paise: number; collected_paise: number; applied: number; duplicates: number; rejected: number; attention: number; blocked: number; variances: number; variance_paise: number; clock_offset_ms: number }>;
}
export interface Hub {
  id: string; outlet_id: string; name: string; priority: number; status: "pending" | "active" | "blocked" | "retired"; online: boolean;
  platform: string | null; app_version: string | null; lan_addresses: Array<{ url: string; kind: "lan" | "vpn" | "other" }>;
  devices_seen: Array<{ device_id: string; last_seen_at: string }>; enrolled_at: string | null; last_seen_at: string | null;
  last_relay_at: string | null; cloud_offline_since: string | null; snapshot_at: string | null; clock_offset_ms: number; pending_count: number;
  oldest_pending_at: string | null; storage_free_mb: number | null; enrollment_pending: boolean; enrollment_expires_at: string | null;
  blocked_at: string | null; block_reason: string | null; retired_at: string | null; version: number; created_at: string; updated_at: string;
}
export interface HubWithCode { hub: Hub; enrollment_code: string; enrollment_expires_at: string }

export const makeSyncApi = (outletId: string | null) => ({
  features: () => coreRequest<{ outlet_id: string | null; features: Array<{ key: string; enabled: boolean }> }>("/features", { outletId }),
  status: () => coreRequest<SyncStatus>("/sync/status", { outletId }),
  settings: () => coreRequest<SyncSettings>("/sync/settings", { outletId }),
  saveSettings: (patch: SyncSettingsPatch, expected_version: number) => coreRequest<SyncSettings>("/sync/settings", { outletId, method: "PUT", body: { ...patch, expected_version } }),
  devices: () => coreRequest<SyncDevice[]>("/sync/devices", { outletId }),
  blockDevice: (id: string, reason: string) => coreRequest<unknown>(`/sync/devices/${id}/block`, { outletId, method: "POST", body: { reason } }),
  unblockDevice: (id: string) => coreRequest<unknown>(`/sync/devices/${id}/unblock`, { outletId, method: "POST", body: {} }),
  attention: () => coreRequest<{ counts: SyncStatus["needs_attention"]; items: SyncCommand[] }>("/sync/attention", { outletId }),
  commands: (q: { status?: CommandStatus; type?: string; page?: number; limit?: number }) => coreRequest<{ page: number; limit: number; total: number; items: SyncCommand[] }>("/sync/commands", { outletId, query: q }),
  command: (id: string) => coreRequest<SyncCommand>(`/sync/commands/${id}`, { outletId }),
  resolve: (id: string, action: "retry" | "force" | "dismiss", note?: string) => coreRequest<SyncCommand>(`/sync/commands/${id}/resolve`, { outletId, method: "POST", body: { action, ...(note ? { note } : {}) } }),
  report: (q: { from?: string; to?: string }) => coreRequest<SyncReport>("/sync/report", { outletId, query: q }),
  hubs: () => coreRequest<{ data: Hub[] }>("/sync/hubs", { outletId }),
  addHub: (name: string, priority?: number) => coreRequest<HubWithCode>("/sync/hubs", { outletId, method: "POST", body: { name, ...(priority ? { priority } : {}) } }),
  editHub: (id: string, body: { name?: string; priority?: number }, expected_version: number) => coreRequest<Hub>(`/sync/hubs/${id}`, { outletId, method: "PUT", body: { ...body, expected_version } }),
  blockHub: (id: string, reason: string) => coreRequest<Hub>(`/sync/hubs/${id}/block`, { outletId, method: "POST", body: { reason } }),
  unblockHub: (id: string) => coreRequest<Hub>(`/sync/hubs/${id}/unblock`, { outletId, method: "POST", body: {} }),
  retireHub: (id: string, reason: string) => coreRequest<Hub>(`/sync/hubs/${id}/retire`, { outletId, method: "POST", body: { reason } }),
  newCode: (id: string) => coreRequest<HubWithCode>(`/sync/hubs/${id}/enrollment`, { outletId, method: "POST", body: {} }),
});
export type SyncApi = ReturnType<typeof makeSyncApi>;
