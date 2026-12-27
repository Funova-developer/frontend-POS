"use client";

import { useEffect, useState } from "react";
import { type TagCount, customerBookApi } from "../../lib/api/customerBookApi";
import { addTag } from "../../lib/customerText";
import { useAction } from "../../lib/useAction";
import Button from "../ui/Button";
import FormField from "../ui/FormField";
import Modal from "../ui/Modal";
import { TagPill } from "./Bits";

/** Put a label on, or take a label off, for the chosen guests. */
export default function TagModal({ mode, ids, onClose, onDone }: { mode: "add" | "remove"; ids: string[]; onClose: () => void; onDone: () => void | Promise<void> }) {
  const { run, busy } = useAction();
  const [known, setKnown] = useState<TagCount[]>([]);
  const [picked, setPicked] = useState<string[]>([]);
  const [text, setText] = useState("");
  useEffect(() => { let live = true; void customerBookApi.tags().then((t) => live && setKnown(t)).catch(() => {}); return () => { live = false; }; }, []);
  const final = mode === "add" && text.trim() ? addTag(picked, text) : picked;

  const save = async () => {
    if (!final.length) return;
    const ok = await run(() => customerBookApi.bulkTags(ids, mode === "add" ? final : [], mode === "remove" ? final : []), { success: mode === "add" ? "Labels added." : "Labels removed.", successTitle: `${ids.length} ${ids.length === 1 ? "customer" : "customers"}` });
    if (ok) { await onDone(); onClose(); }
  };
  const toggle = (t: string) => setPicked((p) => (p.includes(t) ? p.filter((x) => x !== t) : [...p, t]));
  const suggestions = mode === "add" ? Array.from(new Set(["vip", "regular", "family", "corporate", ...known.map((k) => k.tag)])) : known.map((k) => k.tag);

  return (
    <Modal open onClose={onClose} size="sm" dismissible={!busy} title={mode === "add" ? "Add a label" : "Remove a label"} description={`For ${ids.length} selected ${ids.length === 1 ? "customer" : "customers"}.`}
      footer={<><Button variant="secondary" onClick={onClose} disabled={busy}>Cancel</Button><Button onClick={() => void save()} loading={busy} disabled={!final.length}>{mode === "add" ? "Add label" : "Remove label"}</Button></>}>
      <div className="d-flex flex-column gap-3">
        <div className="d-flex flex-wrap gap-2">
          {suggestions.length === 0 && <span className="cu-muted">No labels in use yet.</span>}
          {suggestions.map((t) => <button key={t} type="button" className={`cu-chip tag ${picked.includes(t) ? "active" : ""}`} onClick={() => toggle(t)}>{t === "vip" ? "★ VIP" : `#${t}`}</button>)}
        </div>
        {mode === "add" && <FormField label="Or a new label" optional>{(p) => <input className="fv-input" {...p} value={text} maxLength={24} placeholder="For example: birthday club" onChange={(e) => setText(e.target.value)} />}</FormField>}
        {final.length > 0 && <div className="d-flex flex-wrap gap-2 align-items-center"><span className="cu-muted">Will {mode === "add" ? "add" : "remove"}:</span>{final.map((t) => <TagPill key={t} tag={t} />)}</div>}
      </div>
    </Modal>
  );
}
