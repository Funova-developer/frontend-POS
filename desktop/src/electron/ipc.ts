import { ipcMain, type IpcMainEvent, type IpcMainInvokeEvent, type WebContents } from 'electron';
import { z } from 'zod';
import type { DeviceAgent } from '../core/agent.ts';
import { CHANNELS } from '../core/shared.ts';
import { COMMAND_LABELS } from '../core/sync/view.ts';
import { isOurPage } from './security.ts';

const pin = z.string().regex(/^\d{4,8}$/);
const id = z.string().min(1).max(100);
const code = z.string().max(200);

/** Only our own page, in the top frame, may talk to the agent. Everything it sends is checked again here. */
const fromUs = (e: IpcMainInvokeEvent | IpcMainEvent) => e.senderFrame !== null && e.senderFrame === e.sender.mainFrame && isOurPage(e.senderFrame.url);

export interface PrintingControls { test(printerId: string, kind: 'test' | 'ruler' | 'drawer'): Promise<{ ok: boolean; message: string }>; rescan(): Promise<void> }

export interface SyncControls {
  now(): void;
  record(type: string, payload: Record<string, unknown>, orderId?: string): Promise<{ ok: true; id: string; seq: number } | { ok: false; message: string }>;
  billNumber(): Promise<{ ok: true; number: string } | { ok: false; message: string }>;
}

const recordInput = z.object({
  type: z.string().refine((t) => Object.prototype.hasOwnProperty.call(COMMAND_LABELS, t), 'Unknown kind of work'),
  payload: z.record(z.string(), z.unknown()).refine((p) => JSON.stringify(p).length <= 64 * 1024, 'Too big'),
  orderId: z.string().uuid().optional(),
}).strict();

export function registerIpc(agent: DeviceAgent, windows: () => WebContents[], printing: PrintingControls, sync: SyncControls) {
  const handle = <T>(channel: string, schema: z.ZodType<T> | null, run: (v: T) => Promise<unknown> | unknown) => {
    ipcMain.handle(channel, async (e, raw) => {
      if (!fromUs(e)) throw new Error('Not allowed');
      const v = schema ? schema.safeParse(raw) : { success: true as const, data: undefined as T };
      if (!v.success) throw new Error('Invalid request');
      return run(v.data);
    });
  };
  handle(CHANNELS.getState, null, () => agent.getState());
  handle(CHANNELS.startPairing, null, () => agent.startPairing());
  handle(CHANNELS.showEnterCode, null, () => agent.showEnterCode());
  handle(CHANNELS.enterCode, code, (c) => agent.enterCode(c));
  handle(CHANNELS.backToStart, null, () => agent.backToStart());
  handle(CHANNELS.newPairingCode, null, () => agent.newPairingCode());
  handle(CHANNELS.signIn, z.object({ pin, userId: id.optional() }).strict(), (v) => agent.signIn(v));
  handle(CHANNELS.changeOwnPin, z.object({ currentPin: pin, newPin: z.string().regex(/^\d{4,8}$/) }).strict(), (v) => agent.changeOwnPin(v));
  handle(CHANNELS.signInWithPassword, z.object({ email: z.string().trim().min(3).max(254), password: z.string().min(1).max(128), code: z.string().trim().max(12).optional(), recoveryCode: z.string().trim().max(32).optional() }).strict(), (v) => agent.signInWithPassword(v));
  handle(CHANNELS.continueFromWelcome, null, () => agent.continueFromWelcome());
  handle(CHANNELS.lock, null, () => agent.lock());
  handle(CHANNELS.signOut, null, () => agent.signOut());
  handle(CHANNELS.retry, null, () => agent.retry());
  handle(CHANNELS.printTest, z.object({ printerId: id, kind: z.enum(['test', 'ruler', 'drawer']) }).strict(), (v) => printing.test(v.printerId, v.kind));
  handle(CHANNELS.printRescan, null, () => printing.rescan());
  handle(CHANNELS.syncNow, null, () => { sync.now(); });
  handle(CHANNELS.upgradeSession, z.object({ pin }).strict(), (v) => agent.upgradeSession(v));
  handle(CHANNELS.syncRecord, recordInput, (v) => sync.record(v.type, v.payload, v.orderId));
  handle(CHANNELS.syncBillNumber, null, () => sync.billNumber());
  ipcMain.on(CHANNELS.activity, (e) => { if (fromUs(e)) agent.activity(); });

  agent.subscribe((s) => { for (const wc of windows()) if (!wc.isDestroyed()) wc.send(CHANNELS.state, s); });
}
