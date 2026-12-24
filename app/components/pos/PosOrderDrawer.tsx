"use client";

import { channelLabel, orderStatusLabel } from "../../lib/orderLabels";
import React, { useMemo, useState } from "react";
import {
  FaCheck,
  FaFire,
  FaLanguage,
  FaMinus,
  FaPlus,
  FaReceipt,
  FaSearch,
  FaTimes,
  FaTrash,
} from "react-icons/fa";
import { useToast } from "../../context/ToastContext";
import { posCoreApi } from "../../lib/api/posCoreApi";
import {
  formatPaise,
  newUuid,
  PosMenuCategory,
  PosMenuItem,
  PosOrder,
} from "../../lib/api/posTypes";
import { ApiError } from "../../lib/apiClient";

interface PosOrderDrawerProps {
  order: PosOrder;
  categories: PosMenuCategory[];
  items: PosMenuItem[];
  onOrderUpdated: (order: PosOrder) => void;
  onOpenBilling: (order: PosOrder) => void;
  onOpenTools?: (order: PosOrder) => void;
  onClose: () => void;
}

export default function PosOrderDrawer({
  order,
  categories,
  items,
  onOrderUpdated,
  onOpenBilling,
  onOpenTools,
  onClose,
}: PosOrderDrawerProps) {
  const toast = useToast();
  const [selectedCat, setSelectedCat] = useState<string>("all");
  const [search, setSearch] = useState("");
  const [useHindi, setUseHindi] = useState(false);
  const [courseFilter, setCourseFilter] = useState<number>(1);
  const [busy, setBusy] = useState(false);

  // Item customization modal
  const [customItem, setCustomItem] = useState<PosMenuItem | null>(null);
  const [selectedVariantId, setSelectedVariantId] = useState<string>("");
  const [selectedAddonIds, setSelectedAddonIds] = useState<string[]>([]);
  const [selectedCombo, setSelectedCombo] = useState<Record<string, { product_id: string; variant_id?: string }>>({});
  const [itemNote, setItemNote] = useState("");
  const [itemQty, setItemQty] = useState("1");

  const filteredItems = useMemo(() => {
    const q = search.trim().toLowerCase();
    return items.filter((it) => {
      if (selectedCat !== "all" && it.category_id !== selectedCat) return false;
      if (!q) return true;
      return (
        it.name.toLowerCase().includes(q) ||
        (it.name_local || "").toLowerCase().includes(q) ||
        (it.short_code || "").toLowerCase().includes(q) ||
        (it.barcode || "").toLowerCase().includes(q)
      );
    });
  }, [items, selectedCat, search]);

  const handleTapItem = async (item: PosMenuItem) => {
    if (item.is_86 || item.available === false) {
      toast.error("Item 86'd", `${item.name} is currently out of stock.`);
      return;
    }
    const hasCustom =
      (item.variants && item.variants.length > 0) ||
      (item.addon_groups && item.addon_groups.length > 0) ||
      (item.combo_slots && item.combo_slots.length > 0);
    if (hasCustom) {
      setCustomItem(item);
      setSelectedVariantId(item.variants?.[0]?.id || "");
      setSelectedAddonIds([]);
      const initCombo: Record<string, { product_id: string; variant_id?: string }> = {};
      for (const slot of item.combo_slots || []) {
        const firstOpt = slot.options?.[0];
        if (firstOpt) {
          initCombo[slot.id] = {
            product_id: firstOpt.product_id || firstOpt.item_id || firstOpt.id,
            variant_id: firstOpt.variant_id,
          };
        }
      }
      setSelectedCombo(initCombo);
      setItemNote("");
      setItemQty("1");
      return;
    }
    await addItemToOrder(item.id, null, 1, "", [], []);
  };

  const addItemToOrder = async (
    itemId: string,
    variantId: string | null,
    qty: number,
    note: string,
    addonIds: string[],
    comboEntries: Array<{ slot_id: string; product_id: string; variant_id?: string; quantity: number }>
  ) => {
    setBusy(true);
    try {
      const updated = await posCoreApi.addOrderItems(
        order.id,
        {
          expected_version: order.version,
          items: [
            {
              id: newUuid(),
              product_id: itemId,
              variant_id: variantId,
              quantity: qty,
              note: note.trim().slice(0, 200) || undefined,
              course: courseFilter,
              modifier_ids: addonIds.length > 0 ? addonIds : undefined,
              combo: comboEntries.length > 0 ? comboEntries : undefined,
            },
          ],
        },
        newUuid()
      );
      onOrderUpdated(updated);
      setCustomItem(null);
    } catch (err) {
      if (err instanceof ApiError && err.code === "VERSION_CONFLICT") {
        toast.error("Order updated elsewhere", "Reloading latest order state.");
        const fresh = await posCoreApi.getOrder(order.id);
        onOrderUpdated(fresh);
      } else {
        toast.error(err instanceof ApiError ? err.message : "Could not add item.");
      }
    } finally {
      setBusy(false);
    }
  };

  const handleSendKitchen = async (course?: number) => {
    setBusy(true);
    try {
      const updated = await posCoreApi.sendToKitchen(
        order.id,
        course ? { course } : undefined,
        newUuid()
      );
      onOrderUpdated(updated);
      toast.success("Sent to kitchen");
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : "Send to kitchen failed.");
    } finally {
      setBusy(false);
    }
  };

  const handleQtyChange = async (lineId: string, nextQty: number) => {
    if (nextQty <= 0) return;
    setBusy(true);
    try {
      const updated = await posCoreApi.updateOrderItem(order.id, lineId, {
        quantity: nextQty,
        expected_version: order.version,
      });
      onOrderUpdated(updated);
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : "Cannot edit sent item.");
    } finally {
      setBusy(false);
    }
  };

  const handleCancelLine = async (lineId: string) => {
    setBusy(true);
    try {
      const updated = await posCoreApi.cancelOrderItem(
        order.id,
        lineId,
        "Removed at counter",
        newUuid()
      );
      onOrderUpdated(updated);
      toast.success("Item cancelled");
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : "Could not cancel item.");
    } finally {
      setBusy(false);
    }
  };

  const pendingCount = (order.items || []).filter((i) => i.status === "pending").length;

  return (
    <div className="pos-surface p-3 p-md-4">
      <div className="d-flex flex-wrap align-items-center justify-content-between gap-2 pb-3 mb-3 border-bottom">
        <div>
          <div className="d-flex align-items-center gap-2">
            <span className="h5 fw-bold mb-0">
              Order #{order.order_no || order.id.slice(0, 6)}
            </span>
            <span className="badge rounded-pill text-uppercase" style={{ background: "var(--accent-soft)", color: "var(--accent)" }}>
              {orderStatusLabel(order.status)}
            </span>
            {order.table_name && (
              <span className="badge rounded-pill text-bg-light border">
                Table {order.table_name}
              </span>
            )}
          </div>
          <div className="small text-secondary mt-1">
            {channelLabel(order.order_type || order.channel)} · Totals are estimates until billed
          </div>
        </div>

        <div className="d-flex align-items-center gap-2">
          <button
            type="button"
            onClick={() => setUseHindi((v) => !v)}
            className={`pos-btn-icon px-3 py-2 d-inline-flex align-items-center gap-1 ${useHindi ? "border-primary" : ""}`}
            style={{ fontSize: "0.8rem", minHeight: 40 }}
          >
            <FaLanguage size={14} /> {useHindi ? "हिंदी" : "English"}
          </button>
          {onOpenTools && (
            <button
              type="button"
              onClick={() => onOpenTools(order)}
              className="pos-btn-icon px-3 py-2"
              style={{ fontSize: "0.8rem", minHeight: 40 }}
            >
              Order tools
            </button>
          )}
          <button
            type="button"
            onClick={onClose}
            className="pos-btn-icon px-3 py-2"
            style={{ fontSize: "0.8rem", minHeight: 40 }}
          >
            Back to Floor
          </button>
        </div>
      </div>

      <div className="row g-3">
        {/* Left: Menu */}
        <div className="col-12 col-lg-7">
          <div className="d-flex flex-wrap gap-2 mb-3">
            <div className="input-group flex-grow-1" style={{ minWidth: 220 }}>
              <span className="input-group-text">
                <FaSearch size={12} />
              </span>
              <input
                type="text"
                className="form-control"
                placeholder="Search item name, Hindi, short code, barcode..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                style={{ minHeight: 42 }}
              />
            </div>
            <select
              className="pos-input px-3 py-2"
              value={courseFilter}
              onChange={(e) => setCourseFilter(Number(e.target.value))}
              aria-label="Course"
              style={{ minHeight: 42 }}
            >
              {[1, 2, 3, 4, 5, 6, 7, 8, 9].map((c) => (
                <option key={c} value={c}>
                  Course {c}
                </option>
              ))}
            </select>
          </div>

          <div className="d-flex flex-wrap gap-2 mb-3">
            <button
              type="button"
              onClick={() => setSelectedCat("all")}
              className={`pos-pill ${selectedCat === "all" ? "active" : ""}`}
              style={{ minHeight: 40 }}
            >
              All ({items.length})
            </button>
            {categories.map((c) => (
              <button
                key={c.id}
                type="button"
                onClick={() => setSelectedCat(c.id)}
                className={`pos-pill ${selectedCat === c.id ? "active" : ""}`}
                style={{ minHeight: 40 }}
              >
                {useHindi && c.name_local ? c.name_local : c.name}
              </button>
            ))}
          </div>

          <div className="row row-cols-2 row-cols-md-3 g-2" style={{ maxHeight: 480, overflowY: "auto" }}>
            {filteredItems.map((it) => {
              const outOfStock = it.is_86 || it.available === false;
              return (
                <div key={it.id} className="col">
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => void handleTapItem(it)}
                    className="pos-surface-muted p-3 w-100 h-100 text-start border rounded-3 d-flex flex-column justify-content-between gap-2"
                    style={{
                      minHeight: 88,
                      opacity: outOfStock ? 0.55 : 1,
                    }}
                  >
                    <div className="d-flex justify-content-between align-items-start gap-1">
                      <span className="fw-semibold" style={{ fontSize: "0.86rem" }}>
                        {useHindi && it.name_local ? it.name_local : it.name}
                      </span>
                      {outOfStock && (
                        <span className="badge text-bg-danger" style={{ fontSize: "0.65rem" }}>
                          86
                        </span>
                      )}
                    </div>
                    <div className="d-flex justify-content-between align-items-center w-100">
                      <span className="fw-bold tabular-nums" style={{ color: "var(--accent)", fontSize: "0.84rem" }}>
                        {formatPaise(it.price_paise)}
                      </span>
                      {it.short_code && (
                        <code style={{ fontSize: "0.68rem" }}>{it.short_code}</code>
                      )}
                    </div>
                  </button>
                </div>
              );
            })}
          </div>
        </div>

        {/* Right: Cart */}
        <div className="col-12 col-lg-5">
          <div className="pos-surface-muted p-3 rounded-3 h-100 d-flex flex-column">
            <div className="d-flex justify-content-between align-items-center mb-2">
              <h3 className="h6 fw-bold mb-0">Order Cart ({order.items?.length || 0})</h3>
              <span className="small text-secondary">v{order.version}</span>
            </div>

            <div className="d-flex flex-column gap-2 flex-grow-1 overflow-auto mb-3" style={{ maxHeight: 340 }}>
              {(!order.items || order.items.length === 0) ? (
                <div className="text-center text-secondary small py-5">
                  Tap menu items on the left to add them to this order.
                </div>
              ) : (
                order.items.map((line) => (
                  <div
                    key={line.id}
                    className="p-2 px-3 rounded-3 border bg-white d-flex flex-column gap-1"
                  >
                    <div className="d-flex justify-content-between align-items-start gap-2">
                      <div>
                        <div className="fw-semibold" style={{ fontSize: "0.84rem" }}>
                          {useHindi && line.name_local ? line.name_local : line.name}
                          {line.variant_name ? ` (${line.variant_name})` : ""}
                        </div>
                        <div className="small text-secondary" style={{ fontSize: "0.72rem" }}>
                          Course {line.course || 1} · <span className="text-uppercase">{line.status}</span>
                          {line.note ? ` · "${line.note}"` : ""}
                        </div>
                      </div>
                      <div className="fw-bold tabular-nums small">
                        {formatPaise(line.line_total_paise)}
                      </div>
                    </div>

                    <div className="d-flex justify-content-between align-items-center mt-1">
                      <div className="d-flex align-items-center gap-1">
                        {line.status === "pending" && (
                          <>
                            <button
                              type="button"
                              disabled={busy}
                              onClick={() => void handleQtyChange(line.id, Math.max(1, (line.quantity ?? line.qty ?? 1) - 1))}
                              className="pos-btn-icon px-2 py-1"
                              style={{ minWidth: 34, minHeight: 34 }}
                            >
                              <FaMinus size={10} />
                            </button>
                            <span className="px-2 fw-bold tabular-nums">{line.quantity ?? line.qty ?? 1}</span>
                            <button
                              type="button"
                              disabled={busy}
                              onClick={() => void handleQtyChange(line.id, (line.quantity ?? line.qty ?? 1) + 1)}
                              className="pos-btn-icon px-2 py-1"
                              style={{ minWidth: 34, minHeight: 34 }}
                            >
                              <FaPlus size={10} />
                            </button>
                          </>
                        )}
                        {line.status !== "pending" && (
                          <span className="small fw-semibold">Qty: {line.quantity ?? line.qty ?? 1}</span>
                        )}
                      </div>

                      {line.status !== "cancelled" && (
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => void handleCancelLine(line.id)}
                          className="btn btn-sm text-danger border-0 p-1"
                          title="Cancel item"
                        >
                          <FaTrash size={12} />
                        </button>
                      )}
                    </div>
                  </div>
                ))
              )}
            </div>

            <div className="border-top pt-3 d-flex flex-column gap-2">
              <div className="d-flex justify-content-between small">
                <span>Subtotal (estimate)</span>
                <strong className="tabular-nums">{formatPaise(order.subtotal_paise)}</strong>
              </div>
              <div className="d-flex justify-content-between h6 fw-bold mb-1">
                <span>Total</span>
                <span className="tabular-nums">{formatPaise(order.total_paise)}</span>
              </div>

              <div className="row g-2">
                <div className="col-6">
                  <button
                    type="button"
                    disabled={busy || pendingCount === 0}
                    onClick={() => void handleSendKitchen()}
                    className="pos-btn-icon w-100 py-2 d-flex align-items-center justify-content-center gap-2 fw-semibold"
                    style={{ minHeight: 46, fontSize: "0.84rem" }}
                  >
                    <FaFire size={13} style={{ color: "#ea580c" }} />
                    Send ({pendingCount})
                  </button>
                </div>
                <div className="col-6">
                  <button
                    type="button"
                    disabled={busy || !order.items?.length}
                    onClick={() => onOpenBilling(order)}
                    className="pos-btn-primary w-100 py-2 d-flex align-items-center justify-content-center gap-2 fw-semibold"
                    style={{ minHeight: 46, fontSize: "0.84rem" }}
                  >
                    <FaReceipt size={13} />
                    Bill &amp; Pay
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Variant / Addon / Note Customization Modal */}
      {customItem && (
        <div
          className="position-fixed top-0 start-0 w-100 h-100 d-flex align-items-center justify-content-center p-3"
          style={{ backgroundColor: "rgba(15, 23, 42, 0.65)", zIndex: 1090 }}
          role="dialog"
          aria-modal="true"
        >
          <div className="pos-card p-4 w-100" style={{ maxWidth: 460, borderRadius: 18 }}>
            <div className="d-flex justify-content-between align-items-center mb-3">
              <h4 className="h6 fw-bold mb-0">{customItem.name}</h4>
              <button
                type="button"
                onClick={() => setCustomItem(null)}
                className="btn btn-sm border-0 p-1"
              >
                <FaTimes />
              </button>
            </div>

            {customItem.variants && customItem.variants.length > 0 && (
              <div className="mb-3">
                <div className="small fw-semibold mb-2">Variant (Required)</div>
                <div className="d-flex flex-wrap gap-2">
                  {customItem.variants.map((v) => (
                    <button
                      key={v.id}
                      type="button"
                      onClick={() => setSelectedVariantId(v.id)}
                      className={`pos-pill ${selectedVariantId === v.id ? "active" : ""}`}
                    >
                      {v.name} · {formatPaise(v.price_paise)}
                    </button>
                  ))}
                </div>
              </div>
            )}

            {customItem.addon_groups?.map((grp) => {
              const mods = grp.modifiers || grp.addons || [];
              return (
                <div key={grp.id} className="mb-3">
                  <div className="small fw-semibold mb-2">
                    {grp.name} ({grp.min_select}–{grp.max_select})
                  </div>
                  <div className="d-flex flex-wrap gap-2">
                    {mods.map((ad) => {
                      const active = selectedAddonIds.includes(ad.id);
                      return (
                        <button
                          key={ad.id}
                          type="button"
                          onClick={() =>
                            setSelectedAddonIds((prev) =>
                              prev.includes(ad.id)
                                ? prev.filter((x) => x !== ad.id)
                                : [...prev, ad.id]
                            )
                          }
                          className={`pos-pill d-inline-flex align-items-center gap-1 ${active ? "active" : ""}`}
                        >
                          {active && <FaCheck size={10} />}
                          {ad.name} (+{formatPaise(ad.price_paise)})
                        </button>
                      );
                    })}
                  </div>
                </div>
              );
            })}

            {customItem.combo_slots?.map((slot) => (
              <div key={slot.id} className="mb-3">
                <div className="small fw-semibold mb-2">{slot.name} (Required)</div>
                <div className="d-flex flex-wrap gap-2">
                  {slot.options.map((opt) => {
                    const pid = opt.product_id || opt.item_id || opt.id;
                    const active = selectedCombo[slot.id]?.product_id === pid;
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() =>
                          setSelectedCombo((prev) => ({
                            ...prev,
                            [slot.id]: { product_id: pid, variant_id: opt.variant_id },
                          }))
                        }
                        className={`pos-pill ${active ? "active" : ""}`}
                      >
                        {opt.name}
                      </button>
                    );
                  })}
                </div>
              </div>
            ))}

            <div className="row g-2 mb-3">
              <div className="col-4">
                <label className="form-label small fw-semibold">Qty</label>
                <input
                  type="number"
                  step="0.001"
                  min="0.001"
                  className="pos-input w-100 px-3 py-2"
                  value={itemQty}
                  onChange={(e) => setItemQty(e.target.value)}
                />
              </div>
              <div className="col-8">
                <label className="form-label small fw-semibold">Kitchen Note (max 200)</label>
                <input
                  type="text"
                  maxLength={200}
                  className="pos-input w-100 px-3 py-2"
                  placeholder="Less spicy, no onion..."
                  value={itemNote}
                  onChange={(e) => setItemNote(e.target.value)}
                />
              </div>
            </div>

            <button
              type="button"
              disabled={busy}
              onClick={() => {
                for (const grp of customItem.addon_groups || []) {
                  const mods = grp.modifiers || grp.addons || [];
                  const count = mods.filter((m) => selectedAddonIds.includes(m.id)).length;
                  if (count < grp.min_select || (grp.max_select > 0 && count > grp.max_select)) {
                    toast.error(`${grp.name}: select ${grp.min_select} to ${grp.max_select}`);
                    return;
                  }
                }
                const comboEntries = (customItem.combo_slots || []).map((slot) => ({
                  slot_id: slot.id,
                  product_id: selectedCombo[slot.id]?.product_id || "",
                  variant_id: selectedCombo[slot.id]?.variant_id,
                  quantity: 1,
                }));
                if (comboEntries.some((c) => !c.product_id)) {
                  toast.error("Select one option for every combo slot.");
                  return;
                }
                void addItemToOrder(
                  customItem.id,
                  selectedVariantId || null,
                  Math.max(0.001, Number(itemQty) || 1),
                  itemNote,
                  selectedAddonIds,
                  comboEntries
                );
              }}
              className="pos-btn-primary w-100 py-2 fw-semibold"
              style={{ minHeight: 44 }}
            >
              Add to Order
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
