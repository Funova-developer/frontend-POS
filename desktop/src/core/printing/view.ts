import type { PrinterStatus } from './status.ts';

/** What the window may know about printing: names, states and short messages. Never a token, never slip contents. */
export type HubStatus = 'stopped' | 'running' | 'waiting_sign_in' | 'offline';
export interface HubJobView { id: string; title: string; kind: string; printer: string; status: 'printed' | 'failed' | 'printing'; at: string; error?: string }
export interface HubPrinterView { id: string; name: string; connection: string; address: string | null; status: PrinterStatus; detail: string | null; hasDrawer: boolean; paper: string }
export interface HubView { status: HubStatus; printers: HubPrinterView[]; jobs: HubJobView[]; printedToday: number; failedToday: number; queued: number; reason: string | null }

