/** What the window may know about offline work and syncing. Plain facts only: no tokens, no payloads, no business data beyond counts. */
export type SyncState =
  | 'off'                // not started (nobody paired, or erased)
  | 'first_sync'         // never downloaded the menu yet: needs the internet once
  | 'online'             // everything sent, up to date
  | 'syncing'
  | 'offline'            // no connection: work is kept on this computer
  | 'waiting_sign_in'    // there is work to send, but nobody who may send it is signed in right now
  | 'blocked'            // a manager blocked this counter from syncing
  | 'store_problem';     // the local data could not be saved or was damaged

export interface QueueItem { id: string; label: string; at: string; offline: boolean }
export interface AttentionItem { id: string; label: string; message: string; at: string; status: 'rejected' | 'attention' | 'blocked' }

export interface SyncView {
  state: SyncState;
  pending: number;
  /** Items the server could not even read (a bug): kept for support. */
  dead: number;
  /** Items a manager must look at in the back office. */
  attention: number;
  offlineSince: string | null;
  lastSyncAt: string | null;
  /** Hours until nobody can sign in offline any more (null = no pass yet). */
  passHoursLeft: number | null;
  passPeople: number;
  offlineAllowed: boolean;
  backupAgeDays: number | null;
  clockOff: boolean;
  clockRolledBack: boolean;
  blockedReason: string | null;
  /** True when a person is signed in who can send the work right now. */
  canSend: boolean;
  dataReady: boolean;
  data: { menuItems: number; categories: number; tables: number; openOrders: number; printers: number; updatedAt: string | null };
  lastError: string | null;
  queue: QueueItem[];
  problems: AttentionItem[];
  /** Notes about the local data (recovered from a copy, ...). */
  storeNotes: string[];
  storageFreeMb: number | null;
}

export const emptySyncView = (): SyncView => ({
  state: 'off', pending: 0, dead: 0, attention: 0, offlineSince: null, lastSyncAt: null, passHoursLeft: null, passPeople: 0, offlineAllowed: true, backupAgeDays: null,
  clockOff: false, clockRolledBack: false, blockedReason: null, canSend: false, dataReady: false,
  data: { menuItems: 0, categories: 0, tables: 0, openOrders: 0, printers: 0, updatedAt: null }, lastError: null, queue: [], problems: [], storeNotes: [], storageFreeMb: null,
});

/** Plain words for the kinds of work the counter records. */
export const COMMAND_LABELS: Record<string, string> = {
  'order.open': 'New order', 'order.patch': 'Order changed', 'order.add_items': 'Items added', 'order.update_item': 'Item changed', 'order.cancel_item': 'Item cancelled',
  'order.send': 'Sent to the kitchen', 'order.serve': 'Served', 'order.cancel': 'Order cancelled', 'order.add_table': 'Table added', 'order.remove_table': 'Table removed',
  'order.transfer_table': 'Table changed', 'order.move_items': 'Items moved', 'order.merge': 'Orders merged', 'order.bill': 'Bill made', 'order.pay': 'Payment taken',
  'order.settle': 'Bill paid', 'order.advance': 'Advance taken', 'order.print': 'Bill printed', 'order.reopen': 'Bill reopened', 'order.cancel_bill': 'Bill cancelled',
  'order.refund': 'Refund', 'kds.action': 'Kitchen update', 'shift.open': 'Shift started', 'shift.close': 'Shift closed', 'till.cash_movement': 'Cash in or out',
};
export const labelOf = (type: string) => COMMAND_LABELS[type] ?? 'Work';
