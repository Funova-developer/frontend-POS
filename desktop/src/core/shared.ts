/**
 * What the screen (renderer) is allowed to know. This is the ONLY description of the app's state that crosses from the secure
 * main process to the window. It never holds a key, a token or a PIN.
 */

export type DeviceKind = 'pos' | 'waiter' | 'kds' | 'kiosk' | 'manager' | 'hub';

export type Phase =
  | 'starting'
  | 'unsupported'        // this computer cannot keep secrets safely: the app refuses to run
  | 'unpaired'           // first start: choose how to pair
  | 'enter_code'         // way A: type the code a manager made
  | 'awaiting_approval'  // way B: show a code, wait for a manager
  | 'pairing_expired'
  | 'connecting'
  | 'welcome'            // just paired: shows which counter this is, then continues to sign-in
  | 'sign_in'            // paired and connected: staff pick their name / type the PIN
  | 'choose_pin'         // first sign-in with a one-time PIN: pick your own
  | 'signed_in'
  | 'locked'             // idle lock: PIN again
  | 'paused'             // a manager paused this terminal
  | 'wiping'             // removed or reset: erasing local data
  | 'update_required'
  | 'must_reconnect';    // offline for longer than the rules allow

export type Banner = { tone: 'info' | 'warning' | 'danger'; text: string } | null;

export interface StaffEntry { id: string; name: string; role: string; requires_name: boolean }
export interface PolicyView { pin_length: number; pin_mode: 'pin_only' | 'name_pin'; idle_lock_minutes: number; offline_hours: number }

import type { HubView } from './printing/view.ts';
import type { SyncView } from './sync/view.ts';

export interface AppState {
  phase: Phase;
  online: boolean;
  appVersion: string;
  /** Who this terminal is, once paired. */
  device: { name: string; kind: DeviceKind; station: string | null; outlet: string; business: string; seriesNo: number } | null;
  /** Way B: what to show while waiting for a manager. */
  pairing: { code: string; matchNumber: string; link: string; expiresAt: string } | null;
  policy: PolicyView | null;
  staff: StaffEntry[];
  /** The person signed in (never their token). */
  user: { id: string; name: string } | null;
  /** The last person who signed in here: pre-selected after a lock. */
  lastUserId: string | null;
  /** Seconds until the PIN lock ends (wrong tries), counted down by the screen. */
  pinLockedUntil: string | null;
  lockedAt: string | null;
  message: string | null;
  banner: Banner;
  busy: boolean;
  /** Email sign-in: the person uses two-step verification, so the screen must ask for the code too. */
  needsCode: boolean;
  minAppVersion: string | null;
  /** The printers of this computer and the slips going through them (null until the counter is connected). */
  printing: HubView | null;
  /** Offline work: what is waiting, what the server said, how long people can still sign in without internet. */
  sync: SyncView | null;
  /** The person signed in got in with the offline pass, so their work cannot be sent until they type their PIN once online. */
  offlineSession: boolean;
}

export const initialState = (appVersion: string): AppState => ({
  phase: 'starting', online: true, appVersion, device: null, pairing: null, policy: null, staff: [], user: null, lastUserId: null,
  pinLockedUntil: null, lockedAt: null, message: null, banner: null, busy: false, needsCode: false, minAppVersion: null, printing: null, sync: null, offlineSession: false,
});

/** Everything the window may ask the main process to do. Each one is checked again in the main process. */
export interface FunovaBridge {
  getState(): Promise<AppState>;
  onState(listener: (s: AppState) => void): () => void;
  startPairing(): Promise<void>;
  showEnterCode(): Promise<void>;
  enterCode(code: string): Promise<void>;
  backToStart(): Promise<void>;
  newPairingCode(): Promise<void>;
  signIn(input: { pin: string; userId?: string }): Promise<void>;
  signInWithPassword(input: { email: string; password: string; code?: string; recoveryCode?: string }): Promise<void>;
  continueFromWelcome(): Promise<void>;
  changeOwnPin(input: { currentPin: string; newPin: string }): Promise<void>;
  activity(): void;
  lock(): Promise<void>;
  signOut(): Promise<void>;
  retry(): Promise<void>;
  /** Printing: a quick test on one of this computer's printers. */
  printTest(input: { printerId: string; kind: 'test' | 'ruler' | 'drawer' }): Promise<{ ok: boolean; message: string }>;
  printRescan(): Promise<void>;
  /** Offline: "send now", and the one-time PIN that lets an offline sign-in send its work. */
  syncNow(): Promise<void>;
  upgradeSession(input: { pin: string }): Promise<void>;
  /** For the order screens (E-4): save one piece of work on this computer, and take the next bill number. Both answer with a plain sentence when refused. */
  syncRecord(input: { type: string; payload: Record<string, unknown>; orderId?: string }): Promise<{ ok: true; id: string; seq: number } | { ok: false; message: string }>;
  syncBillNumber(): Promise<{ ok: true; number: string } | { ok: false; message: string }>;
}
export const CHANNELS = {
  getState: 'funova:get-state', state: 'funova:state', startPairing: 'funova:start-pairing', showEnterCode: 'funova:show-enter-code',
  enterCode: 'funova:enter-code', backToStart: 'funova:back-to-start', newPairingCode: 'funova:new-pairing-code', signIn: 'funova:sign-in',
  changeOwnPin: 'funova:change-own-pin', signInWithPassword: 'funova:sign-in-password', continueFromWelcome: 'funova:continue-welcome', activity: 'funova:activity', lock: 'funova:lock', signOut: 'funova:sign-out', retry: 'funova:retry', printTest: 'funova:print-test', printRescan: 'funova:print-rescan', syncNow: 'funova:sync-now', upgradeSession: 'funova:upgrade-session', syncRecord: 'funova:sync-record', syncBillNumber: 'funova:sync-bill-number',
} as const;
