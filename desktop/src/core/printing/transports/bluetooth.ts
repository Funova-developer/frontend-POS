import { PrintError } from '../errors.ts';
import { COM_RE, MAC_RE } from './address.ts';

/** Finds the COM port Windows made for a paired Bluetooth printer (Bluetooth Classic = "Standard Serial over Bluetooth link"). */
export interface BluetoothResolver { comPortFor(address: string | null | undefined): Promise<string> }

export interface PortRow { name: string; deviceId: string }

/** The address may be the COM port itself ("COM7") or the printer's Bluetooth address ("00:11:22:33:44:55"). */
export function pickBluetoothCom(address: string | null | undefined, rows: PortRow[]): string {
  const a = (address ?? '').trim();
  if (COM_RE.test(a)) return a.toUpperCase();
  if (!MAC_RE.test(a)) throw new PrintError('BAD_ADDRESS', 'The Bluetooth address should look like 00:11:22:33:44:55, or the COM port Windows made for the printer (COM7).', false);
  const mac = a.replace(/[:-]/g, '').toUpperCase();
  const hit = rows.find((r) => r.deviceId.toUpperCase().includes(mac) && /\(COM\d+\)/i.test(r.name));
  const com = hit && /\((COM\d+)\)/i.exec(hit.name)?.[1];
  if (!com) throw new PrintError('OFFLINE', 'This Bluetooth printer has no COM port on this computer. Pair it in Windows (Settings > Bluetooth), then it appears under "Incoming/Outgoing COM ports". Switch the printer on and try again.');
  return com.toUpperCase();
}

export class WindowsBluetooth implements BluetoothResolver {
  constructor(private readonly listPorts: () => Promise<PortRow[]>) {}
  async comPortFor(address: string | null | undefined) { return pickBluetoothCom(address, COM_RE.test((address ?? '').trim()) ? [] : await this.listPorts()); }
}
