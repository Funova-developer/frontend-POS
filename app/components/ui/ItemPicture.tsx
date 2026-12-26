"use client";

import { useEffect, useState } from "react";
import { itemPictureUrl } from "../../lib/itemImage";

const TINTS = ["#f6d7b0", "#cfe6c8", "#f3c9c0", "#d3dff3", "#efe0a6", "#e0cdea", "#bfe3dd", "#f1cfd9"];
function tintOf(text: string): string {
  let h = 0;
  for (let i = 0; i < text.length; i++) h = (h * 31 + text.charCodeAt(i)) >>> 0;
  return TINTS[h % TINTS.length];
}
const initials = (name: string) => name.split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0]?.toUpperCase() ?? "").join("");

/**
 * The picture of one menu item. With a picture version (`rev`) it is fetched once with the person's sign-in and kept; without
 * one, or while it loads, a soft coloured tile with the item's initials is shown, so a menu without photos still looks complete.
 */
export default function ItemPicture({ itemId, rev, outletId, name, className, rounded = true }: {
  itemId: string; rev: string | null | undefined; outletId?: string; name: string; className?: string; rounded?: boolean;
}) {
  const [shown, setShown] = useState<{ key: string; url: string } | null>(null);
  const key = rev ? `${itemId}:${rev}` : "";

  useEffect(() => {
    if (!rev) return;
    let live = true;
    void itemPictureUrl(itemId, rev, outletId).then((u) => { if (live && u) setShown({ key: `${itemId}:${rev}`, url: u }); });
    return () => { live = false; };
  }, [itemId, rev, outletId]);

  const url = shown && shown.key === key ? shown.url : null;
  return (
    <div className={`ip ${className ?? ""}`} style={{ background: url ? "var(--bg-surface-muted)" : tintOf(name), borderRadius: rounded ? undefined : 0 }} aria-label={url ? `Photo of ${name}` : undefined} role={url ? "img" : undefined}>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      {url ? <img src={url} alt="" draggable={false} /> : <span className="ip-letters" aria-hidden>{initials(name)}</span>}
    </div>
  );
}
