"use client";

import { useRef, useState } from "react";
import { FaCamera, FaTrash } from "react-icons/fa";
import { menuApi } from "../../lib/api/menuApi";
import { ApiError } from "../../lib/apiClient";
import { forgetItemPicture, prepareItemPhoto } from "../../lib/itemImage";
import Button from "../ui/Button";
import ItemPicture from "../ui/ItemPicture";

/**
 * Photo of one menu item. An existing item is changed at once (the picture is its own save). For a new item the chosen photo is
 * kept in `pending` and sent by the form after the item is saved.
 */
export default function PhotoField({ itemId, name, rev, outletId, canEdit, pending, onPending, onChanged }: {
  itemId: string | null; name: string; rev: string | null; outletId?: string; canEdit: boolean;
  pending: File | null; onPending: (f: File | null) => void; onChanged: (rev: string | null) => void;
}) {
  const input = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [preview, setPreview] = useState<string | null>(null);

  const choose = async (file: File | undefined) => {
    if (!file) return;
    setError(null); setBusy(true);
    try {
      const ready = await prepareItemPhoto(file);
      if (itemId) {
        const info = await menuApi.setImage(itemId, ready, outletId);
        forgetItemPicture(itemId);
        onChanged(info.image_rev);
      } else {
        if (preview) URL.revokeObjectURL(preview);
        setPreview(URL.createObjectURL(ready));
        onPending(ready);
      }
    } catch (e) { setError(e instanceof ApiError || e instanceof Error ? e.message : "The photo could not be saved."); }
    finally { setBusy(false); if (input.current) input.current.value = ""; }
  };

  const remove = async () => {
    setError(null);
    if (!itemId) { if (preview) URL.revokeObjectURL(preview); setPreview(null); onPending(null); return; }
    setBusy(true);
    try { await menuApi.removeImage(itemId, outletId); forgetItemPicture(itemId); onChanged(null); }
    catch (e) { setError(e instanceof ApiError ? e.message : "The photo could not be removed."); }
    finally { setBusy(false); }
  };

  const has = itemId ? !!rev : !!pending;
  return (
    <div className="mn-photo">
      <div className="mn-photo-box">
        {itemId ? <ItemPicture itemId={itemId} rev={rev} outletId={outletId} name={name || "Item"} />
          : preview ? (
            <div className="ip">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={preview} alt="" />
            </div>
          ) : <ItemPicture itemId="new" rev={null} name={name || "Item"} />}
      </div>
      <div className="d-flex flex-column gap-2">
        <div className="fv-hint">A clear photo from above sells better. It is shrunk to fit before it is sent. JPEG, PNG or WebP.</div>
        {canEdit && (
          <div className="d-flex flex-wrap gap-2">
            <input ref={input} type="file" accept="image/jpeg,image/png,image/webp" hidden onChange={(e) => void choose(e.target.files?.[0])} />
            <Button size="sm" variant="soft" leftIcon={<FaCamera size={12} />} loading={busy} onClick={() => input.current?.click()}>{has ? "Change photo" : "Add a photo"}</Button>
            {has && <Button size="sm" variant="danger-soft" leftIcon={<FaTrash size={11} />} disabled={busy} onClick={() => void remove()}>Remove</Button>}
          </div>
        )}
        {error && <div className="fv-error" role="alert">{error}</div>}
      </div>
    </div>
  );
}
