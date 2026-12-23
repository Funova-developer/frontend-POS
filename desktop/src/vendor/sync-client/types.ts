/** What the engine needs from the app. Both are small on purpose: SQLite, a file, IndexedDB and plain memory all fit. */
export interface Storage {
  /** The saved state, or null on the very first start. */
  load(): Promise<string | null>;
  /** Saves the whole state. Must be durable when the promise resolves (the engine promises "queued" only after this). */
  save(state: string): Promise<void>;
}

export type TransportErrorKind = 'network' | 'auth' | 'server' | 'client';
/** Thrown by a Transport: `network` = no answer (offline, timeout), `auth` = 401, `server` = 5xx / 429, `client` = another 4xx (the request itself is wrong). */
export class TransportError extends Error {
  kind: TransportErrorKind;
  status?: number;
  retryAfterMs?: number;
  constructor(kind: TransportErrorKind, message: string, status?: number, retryAfterMs?: number) {
    super(message); this.kind = kind; this.status = status; this.retryAfterMs = retryAfterMs;
  }
}

export type CommandType = 'order.open' | 'order.patch' | 'order.add_items' | 'order.update_item' | 'order.cancel_item' | 'order.send' | 'order.serve' | 'order.cancel' | 'order.add_table' |
  'order.remove_table' | 'order.transfer_table' | 'order.move_items' | 'order.merge' | 'order.bill' | 'order.pay' | 'order.settle' | 'order.advance' | 'order.print' | 'order.reopen' |
  'order.cancel_bill' | 'order.refund' | 'kds.action' | 'shift.open' | 'shift.close' | 'till.cash_movement';

export type Command = {
  id: string; seq: number; type: CommandType; at: string; offline: boolean; payload: Record<string, unknown>;
  order_id?: string; actor_id?: string; actor_name?: string;
};

export type CommandResult = {
  id: string; seq: number; type: string; status: 'applied' | 'rejected' | 'attention' | 'blocked' | 'dismissed' | 'queued'; duplicate: boolean; code: string | null; message: string | null;
  result: any; flags: string[]; notes: any[]; order_id: string | null;
};
/** `via` = "hub" when a LAN hub took the commands (they are `queued` there until the cloud has answered). */
export type PushReply = { via?: 'cloud' | 'hub'; batch_id: string; server_batch_id: string; received_at: string; clock_offset_ms: number; clock_off: boolean; device_blocked: boolean; open_attention: number;
  summary: Record<string, number>; results: CommandResult[] };
export type HeartbeatReply = { server_time: string; clock_offset_ms: number; clock_off: boolean; device_status: 'active' | 'blocked'; block_reason: string | null; sync_enabled: boolean; settings_version: number; cursor: number };
/** `source` says whose cursor it is: the cloud's ("cloud") or a hub's ("hub:<id>"): they count differently, so the engine keeps one for each. `results` are the final answers a hub holds for this terminal's commands. */
export type PullReply = { server_time: string; cursor: number; has_more: boolean; orders: any[]; revisions: Record<string, string>; stale_sections: string[]; source?: string; results?: CommandResult[] };
export type Series = { series_id: string; code: string; fy: string; last_number: number; next_number: number; next_bill_number: string };

/** The server, as the engine sees it. The app implements this with fetch (or the browser, or a test double). */
export interface Transport {
  heartbeat(body: Record<string, unknown>): Promise<HeartbeatReply>;
  push(body: { batch_id: string; client_now: string; offline_since: string | null; pass?: string; commands: Command[] }): Promise<PushReply>;
  pull(q: { cursor: number; cursors?: Record<string, number>; revisions?: Record<string, string>; limit?: number }): Promise<PullReply>;
  bootstrap(sections?: string[]): Promise<Record<string, any>>;
}

/** `hub`: the cloud is not reached, but the LAN hub holds the work safely and everyone in the shop sees it live. */
export type EngineState = 'hub' | 'online' | 'offline' | 'syncing' | 'blocked' | 'auth_required';
export type Status = {
  state: EngineState; pending: number; dead: number; offline_since: string | null; last_sync_at: string | null; open_attention: number; clock_offset_ms: number; clock_off: boolean;
  /** Hours until the offline pass lets nobody in (null when the app did not tell). A terminal must not start a shift near the end of it. */
  /** Commands a hub holds for the cloud (still kept here too, until the cloud has answered). */
  at_hub: number; via: 'cloud' | 'hub';
  pass_hours_left: number | null; backup_age_days: number | null; block_reason: string | null;
};
