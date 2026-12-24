/** Everything that can go wrong while printing, in words a manager understands. `code` is what the server stores (see `error_code` in the print queue). */
export type PrintErrorCode =
  | 'OFFLINE' | 'PAPER_OUT' | 'COVER_OPEN' | 'TIMEOUT' | 'DRIVER' | 'NO_PRINTER' | 'BAD_ADDRESS' | 'NOT_ALLOWED' | 'UNSUPPORTED' | 'BAD_DATA' | 'BUSY' | 'ERROR';

export class PrintError extends Error {
  constructor(readonly code: PrintErrorCode, message: string, readonly retry = true) { super(message); this.name = 'PrintError'; }
}

export const isPrintError = (e: unknown): e is PrintError => e instanceof PrintError;
export const asPrintError = (e: unknown, fallback = 'The printer did not accept the slip.'): PrintError =>
  isPrintError(e) ? e : new PrintError('ERROR', e instanceof Error && e.message ? `${fallback} (${e.message.slice(0, 120)})` : fallback);
