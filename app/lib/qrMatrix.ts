import qrcode from "qrcode-generator";

/** The dark and light squares of a QR code (error correction M, byte mode, smallest size that fits). */
export function encodeQrMatrix(text: string): boolean[][] {
  const qr = qrcode(0, "M"); // type 0 = pick the smallest size that fits
  qr.addData(text, "Byte");
  qr.make();
  const n = qr.getModuleCount();
  return Array.from({ length: n }, (_, r) => Array.from({ length: n }, (_, c) => qr.isDark(r, c)));
}
