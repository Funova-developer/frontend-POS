"use client";

import { initialsOf, toneOf } from "../../lib/customerText";

/** Round initials badge. Same person, same colour, in light and dark mode. */
export function CuAvatar({ name, seed, size = 44 }: { name: string; seed?: string; size?: number }) {
  return (
    <span aria-hidden="true" className={`cu-avatar cu-tone-${toneOf(seed ?? name)}`} style={{ width: size, height: size, fontSize: size * 0.38 }}>
      {initialsOf(name)}
    </span>
  );
}

/** A label like "vip". `onRemove` adds a small x. */
export function TagPill({ tag, onRemove }: { tag: string; onRemove?: () => void }) {
  return (
    <span className={`cu-tag ${tag === "vip" ? "vip" : ""}`}>
      {tag === "vip" ? "★ VIP" : `#${tag}`}
      {onRemove && <button type="button" aria-label={`Remove ${tag}`} onClick={(e) => { e.stopPropagation(); onRemove(); }}>×</button>}
    </span>
  );
}
