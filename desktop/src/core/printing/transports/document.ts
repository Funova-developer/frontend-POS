import { PrintError } from '../errors.ts';
import type { Format, JobPrinter, PrinterTransport, Probe } from '../types.ts';
import { assertPlainPrinterName } from './address.ts';

/** Printing a PDF or a picture through the computer's driver (A4 / A5 invoices, or a thermal printer used with its driver). */
export interface DocumentPrinter {
  printPdf(file: Buffer, o: { printer: string; copies: number; paper: string }): Promise<void>;
  printPicture(file: Buffer, o: { printer: string; copies: number; paper: string; dpi: number }): Promise<void>;
  installed(): Promise<{ name: string; port: string; isDefault: boolean; virtual: boolean }[]>;
}

export class DocumentTransport implements PrinterTransport {
  constructor(private readonly d: DocumentPrinter) {}
  private async name(p: JobPrinter) {
    const given = (p.address ?? '').trim();
    if (given) return assertPlainPrinterName(given);
    const def = (await this.d.installed()).find((x) => x.isDefault && !x.virtual);                 // "system" with no name = the Windows default printer
    if (!def) throw new PrintError('NO_PRINTER', 'No printer is chosen, and Windows has no default printer.', false);
    return def.name;
  }
  async send(p: JobPrinter, data: Buffer, format: Format, o: { copies: number }): Promise<void> {
    const printer = await this.name(p);
    const installed = (await this.d.installed()).some((x) => x.name.toLowerCase() === printer.toLowerCase());
    if (!installed) throw new PrintError('NO_PRINTER', `Windows has no printer called "${printer}".`, false);
    if (format === 'pdf') return this.d.printPdf(data, { printer, copies: o.copies, paper: p.paper });
    if (format === 'png') return this.d.printPicture(data, { printer, copies: o.copies, paper: p.paper, dpi: p.dpi });
    throw new PrintError('UNSUPPORTED', 'A printer used through its Windows driver prints PDF and picture slips. Set this printer to "Installed on Windows" with a thermal language only when the driver passes raw data.', false);
  }
  async probe(p: JobPrinter): Promise<Probe> {
    try {
      const name = await this.name(p);
      return (await this.d.installed()).some((x) => x.name.toLowerCase() === name.toLowerCase()) ? { status: 'online' } : { status: 'offline', detail: `Windows has no printer called "${name}".` };
    } catch (e) { return { status: 'error', detail: e instanceof Error ? e.message.slice(0, 190) : 'Not available' }; }
  }
}
