"use client";

/** Round initials badge. The colour comes from the name, so the same person always looks the same. */
const TONES = [
  ["#d0f6e3", "#0b3a2c"],
  ["#e0ecff", "#1d4ed8"],
  ["#fdecc8", "#8a4b08"],
  ["#fde2e2", "#9f1c1c"],
  ["#ece4fb", "#5b2bb0"],
  ["#dff3f6", "#0e6b7c"],
];

export default function Avatar({ name, size = 36 }: { name: string; size?: number }) {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  const initials = ((parts[0]?.[0] ?? "?") + (parts.length > 1 ? parts[parts.length - 1][0] : "")).toUpperCase();
  let hash = 0;
  for (const ch of name) hash = (hash * 31 + ch.charCodeAt(0)) >>> 0;
  const [bg, fg] = TONES[hash % TONES.length];
  return (
    <span
      aria-hidden="true"
      className="d-inline-flex align-items-center justify-content-center rounded-circle fw-semibold flex-shrink-0"
      style={{ width: size, height: size, background: bg, color: fg, fontSize: size * 0.36 }}
    >
      {initials}
    </span>
  );
}
