"use client";

import qrcode from "qrcode-generator";
import { useMemo } from "react";

/**
 * Draws a QR code as an SVG. The code itself is made by the small, widely used `qrcode-generator` library
 * (error correction M, byte mode), so phone cameras and authenticator apps can read it. Used for two-step
 * verification (otpauth:// links) and for pairing links.
 */
function encodeQrMatrix(text: string): boolean[][] {
  const qr = qrcode(0, "M"); // type 0 = pick the smallest size that fits
  qr.addData(text, "Byte");
  qr.make();
  const n = qr.getModuleCount();
  return Array.from({ length: n }, (_, r) => Array.from({ length: n }, (_, c) => qr.isDark(r, c)));
}

interface QrCodeSvgProps {
  value: string;
  size?: number;
  className?: string;
  label?: string;
}

export default function QrCodeSvg({ value, size = 180, className = "", label = "QR Code" }: QrCodeSvgProps) {
  const matrix = useMemo(() => encodeQrMatrix(value || " "), [value]);
  const count = matrix.length;
  const quiet = 4;
  const viewSize = count + quiet * 2;

  // One path for all dark squares keeps the SVG small and the edges sharp.
  const d = useMemo(() => {
    const parts: string[] = [];
    matrix.forEach((row, r) =>
      row.forEach((dark, c) => {
        if (dark) parts.push(`M${c + quiet} ${r + quiet}h1v1h-1z`);
      })
    );
    return parts.join("");
  }, [matrix]);

  return (
    <svg
      width={size}
      height={size}
      viewBox={`0 0 ${viewSize} ${viewSize}`}
      role="img"
      aria-label={label}
      className={`rounded-3 border bg-white p-1 ${className}`}
      style={{ shapeRendering: "crispEdges" }}
    >
      <rect width={viewSize} height={viewSize} fill="#ffffff" />
      <path d={d} fill="#000000" />
    </svg>
  );
}
