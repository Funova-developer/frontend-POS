import { PrintError } from '../errors.ts';
import type { Format, JobPrinter, PrinterTransport, Probe } from '../types.ts';
import { assertPlainPrinterName } from './address.ts';

/** The PowerShell program that hands raw bytes to the Windows print queue (the same call every POS program uses). It reads the printer name and file from the environment, so nothing a user typed is ever part of the program text. */
export const RAW_PRINT_SCRIPT = String.raw`
$ErrorActionPreference = 'Stop'
$src = @"
using System; using System.IO; using System.Runtime.InteropServices;
public class FunovaRaw {
  [StructLayout(LayoutKind.Sequential, CharSet = CharSet.Unicode)] public class DOCINFO { [MarshalAs(UnmanagedType.LPWStr)] public string pDocName; [MarshalAs(UnmanagedType.LPWStr)] public string pOutputFile; [MarshalAs(UnmanagedType.LPWStr)] public string pDataType; }
  [DllImport("winspool.drv", EntryPoint = "OpenPrinterW", SetLastError = true, CharSet = CharSet.Unicode)] public static extern bool OpenPrinter(string n, out IntPtr h, IntPtr d);
  [DllImport("winspool.drv", SetLastError = true)] public static extern bool ClosePrinter(IntPtr h);
  [DllImport("winspool.drv", EntryPoint = "StartDocPrinterW", SetLastError = true, CharSet = CharSet.Unicode)] public static extern bool StartDocPrinter(IntPtr h, int level, [In] DOCINFO di);
  [DllImport("winspool.drv", SetLastError = true)] public static extern bool EndDocPrinter(IntPtr h);
  [DllImport("winspool.drv", SetLastError = true)] public static extern bool StartPagePrinter(IntPtr h);
  [DllImport("winspool.drv", SetLastError = true)] public static extern bool EndPagePrinter(IntPtr h);
  [DllImport("winspool.drv", SetLastError = true)] public static extern bool WritePrinter(IntPtr h, IntPtr bytes, int count, out int written);
  public static int Send(string printer, string file, string title) {
    byte[] data = File.ReadAllBytes(file);
    IntPtr h;
    if (!OpenPrinter(printer, out h, IntPtr.Zero)) return Marshal.GetLastWin32Error();
    try {
      DOCINFO di = new DOCINFO(); di.pDocName = title; di.pDataType = "RAW";
      if (!StartDocPrinter(h, 1, di)) return Marshal.GetLastWin32Error();
      try {
        if (!StartPagePrinter(h)) return Marshal.GetLastWin32Error();
        IntPtr p = Marshal.AllocCoTaskMem(data.Length);
        try { Marshal.Copy(data, 0, p, data.Length); int w; if (!WritePrinter(h, p, data.Length, out w) || w != data.Length) return Marshal.GetLastWin32Error() == 0 ? 29 : Marshal.GetLastWin32Error(); }
        finally { Marshal.FreeCoTaskMem(p); }
        EndPagePrinter(h);
      } finally { EndDocPrinter(h); }
    } finally { ClosePrinter(h); }
    return 0;
  }
}
"@
Add-Type -TypeDefinition $src
exit ([FunovaRaw]::Send($env:FUNOVA_PRINTER, $env:FUNOVA_FILE, $env:FUNOVA_TITLE))
`;

export interface SpoolerDeps {
  /** Runs PowerShell with this script text and these environment variables. Resolves with the exit code. */
  runPowerShell(script: string, env: Record<string, string>): Promise<{ code: number; stderr: string }>;
  /** Writes the bytes to a private temporary file and returns its path and a cleanup. */
  tempFile(data: Buffer): Promise<{ path: string; remove(): Promise<void> }>;
  /** Printers the computer has (names), used to say "not found" nicely and to pick the only USB printer. */
  installed(): Promise<{ name: string; port: string; isDefault: boolean; virtual: boolean }[]>;
}

/** Windows error numbers that mean something to a manager. */
export function explainWinError(code: number, name: string): PrintError {
  if (code === 1801 || code === 2) return new PrintError('NO_PRINTER', `Windows has no printer called "${name}". Install it in Windows (Settings > Printers) or fix the name.`, false);
  if (code === 5) return new PrintError('NOT_ALLOWED', `Windows did not allow printing to "${name}".`, false);
  if (code === 1722 || code === 1727) return new PrintError('DRIVER', 'The Windows print service is not running.');
  if (code === 29 || code === 21 || code === 1167) return new PrintError('OFFLINE', `"${name}" is switched off, unplugged or offline.`);
  return new PrintError('DRIVER', `Windows could not print to "${name}" (error ${code}).`);
}

/** USB printers and printers with a Windows driver: the bytes go to the print queue as RAW data. This is the most reliable way for USB. */
export class SpoolerTransport implements PrinterTransport {
  constructor(private readonly d: SpoolerDeps) {}

  private async name(p: JobPrinter): Promise<string> {
    const given = (p.address ?? '').trim();
    if (given) return assertPlainPrinterName(given);
    if (p.connection !== 'usb') return assertPlainPrinterName(given);
    // "USB, address empty": use the one real USB printer this computer has.
    const usb = (await this.d.installed()).filter((x) => !x.virtual && /^usb/i.test(x.port));
    if (usb.length === 1) return usb[0]!.name;
    if (usb.length === 0) throw new PrintError('NO_PRINTER', 'No USB printer was found on this computer. Plug it in and install its driver, or choose its Windows name in the printer settings.', false);
    throw new PrintError('NO_PRINTER', 'This computer has several USB printers. Choose the right one by name in the printer settings.', false);
  }

  async send(p: JobPrinter, data: Buffer, format: Format, o: { title: string }): Promise<void> {
    if (format === 'pdf' || format === 'png') throw new PrintError('UNSUPPORTED', 'Use the document route for PDF and picture files.', false);
    const name = await this.name(p);
    const file = await this.d.tempFile(data);
    try {
      const r = await this.d.runPowerShell(RAW_PRINT_SCRIPT, { FUNOVA_PRINTER: name, FUNOVA_FILE: file.path, FUNOVA_TITLE: o.title.replace(/[\u0000-\u001f]/g, ' ').slice(0, 100) || 'Funova' });
      if (r.code !== 0) throw explainWinError(r.code, name);
    } finally { await file.remove().catch(() => undefined); }
  }

  async probe(p: JobPrinter): Promise<Probe> {
    try {
      const name = await this.name(p);
      const found = (await this.d.installed()).find((x) => x.name.toLowerCase() === name.toLowerCase());
      return found ? { status: 'online' } : { status: 'offline', detail: `Windows has no printer called "${name}".` };
    } catch (e) { return { status: 'error', detail: e instanceof Error ? e.message.slice(0, 190) : 'Not available' }; }
  }
}
