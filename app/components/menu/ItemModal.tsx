"use client";

import { useEffect, useMemo, useState } from "react";
import { FaPlus, FaTrash } from "react-icons/fa";
import { Category, Diet, ItemDetail, ItemType, MenuProduct, ModifierGroup, TaxRate, VariantInput, menuApi } from "../../lib/api/menuApi";
import { ApiError } from "../../lib/apiClient";
import { formatBp, formatRupees, paiseToInput, rupeesToPaise } from "../../lib/money";
import { suggestSku } from "../../lib/setupHelpers";
import { useAction } from "../../lib/useAction";
import Button from "../ui/Button";
import { DietMark } from "./MenuBits";
import FormField from "../ui/FormField";
import Modal from "../ui/Modal";
import Select from "../ui/Select";
import { LoadingState } from "../ui/StateBoxes";
import Switch from "../setup/Switch";
import PhotoField from "./PhotoField";

interface SizeRow { key: number; id?: string; name: string; price: string; is_default: boolean }

const DIETS = [{ value: "", label: "No mark" }, { value: "veg", label: "Veg (green)" }, { value: "non_veg", label: "Non-veg (red)" }, { value: "egg", label: "Egg" }, { value: "vegan", label: "Vegan" }];
const DIET_COLOR: Record<string, string> = { veg: "#2e9d57", non_veg: "#c0392b", egg: "#d4a017", vegan: "#1f8a70" };
const TYPES = [{ value: "food", label: "Food" }, { value: "beverage", label: "Drink" }, { value: "retail", label: "Packed item (retail)" }];

/**
 * Add or change one menu item: its name, price, tax, kitchen station, sizes (Half / Full) and the add-on groups it offers.
 * Staying on the same page after saving the main part, the sizes and add-ons are saved as their own steps, and any
 * step that fails is told to the person with the reason, with what already saved kept.
 * `outletId` is the outlet chosen on the page: it decides the price shown and what "this outlet" below means.
 */
export default function ItemModal({
  product, imageRev = null, categories, taxRates, groups, outletId, canEdit, canEditHere, onClose, onSaved,
}: {
  product: MenuProduct | null; imageRev?: string | null; categories: Category[]; taxRates: TaxRate[]; groups: ModifierGroup[]; outletId?: string;
  canEdit: boolean; canEditHere: boolean; onClose: () => void; onSaved: () => void | Promise<void>;
}) {
  const { busy, run } = useAction();
  const [detail, setDetail] = useState<ItemDetail | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [step, setStep] = useState<string | null>(null);

  const [name, setName] = useState(product?.name ?? "");
  const [local, setLocal] = useState(product?.name_local ?? "");
  const [sku, setSku] = useState(product?.sku ?? "");
  const [skuEdited, setSkuEdited] = useState(!!product);
  const [price, setPrice] = useState(product ? paiseToInput(product.price_paise) : "");
  const [categoryId, setCategoryId] = useState(product?.category_id ?? "");
  const [taxId, setTaxId] = useState(product?.tax_rate_id ?? "");
  const [diet, setDiet] = useState<string>(product?.diet ?? "");
  const [itemType, setItemType] = useState<string>(product?.item_type ?? "food");
  const [station, setStation] = useState(product?.station_code ?? "");
  const [prep, setPrep] = useState(product?.prep_time_min != null ? String(product.prep_time_min) : "");
  const [shortCode, setShortCode] = useState(product?.short_code ?? "");
  const [hsn, setHsn] = useState(product?.hsn_sac ?? "");
  const [description, setDescription] = useState(product?.description ?? "");
  const [unit, setUnit] = useState(product?.unit ?? "pcs");
  const [track, setTrack] = useState(product?.track_inventory ?? false);
  const [reorder, setReorder] = useState(product ? String(product.reorder_level) : "0");
  const [active, setActive] = useState(product?.is_active ?? true);
  const [sizes, setSizes] = useState<SizeRow[]>([]);
  const [sizesOpen, setSizesOpen] = useState(false);
  const [picked, setPicked] = useState<string[]>([]);
  const [outletPrice, setOutletPrice] = useState("");
  const [listedHere, setListedHere] = useState(true);
  const [touched, setTouched] = useState(false);
  const [rev, setRev] = useState<string | null>(imageRev);
  const [pendingPhoto, setPendingPhoto] = useState<File | null>(null);
  const [keyCounter, setKeyCounter] = useState(1);

  // Sizes, add-on groups and the outlet's own settings come with the single-item call.
  useEffect(() => {
    if (!product) return;
    let live = true;
    void menuApi.getItem(product.id, outletId).then((d) => {
      if (!live) return;
      setDetail(d);
      setSizes(d.variants.map((v, i) => ({ key: -(i + 1), id: v.id, name: v.name, price: paiseToInput(v.base_price_paise), is_default: v.is_default })));
      setSizesOpen(d.variants.length > 0);
      setPicked(d.modifier_groups.map((g) => g.group_id));
      setOutletPrice(d.outlet_override?.price_paise != null ? paiseToInput(d.outlet_override.price_paise) : "");
      setListedHere(d.outlet_override ? d.outlet_override.is_listed : true);
    }).catch((e) => { if (live) setLoadError(e instanceof ApiError ? e.message : "Could not load the sizes and add-ons of this item."); });
    return () => { live = false; };
  }, [product, outletId]);

  const pricePaise = rupeesToPaise(price);
  const errs = useMemo(() => {
    const e: Record<string, string> = {};
    if (!name.trim()) e.name = "Give the item a name.";
    if (!sku.trim()) e.sku = "Every item needs a code of your own, like PT for Paneer Tikka.";
    if (pricePaise === null) e.price = "Type the price in rupees, like 280 or 280.50.";
    if (station.trim() && !/^[a-z0-9_-]{1,30}$/.test(station.trim())) e.station = "Use small letters, numbers, - or _ only, like kitchen or tandoor.";
    if (prep.trim() && !(Number.isInteger(Number(prep)) && Number(prep) >= 0 && Number(prep) <= 600)) e.prep = "Minutes, between 0 and 600.";
    if (shortCode.trim() && !/^[A-Za-z0-9]{1,12}$/.test(shortCode.trim())) e.shortCode = "Up to 12 letters or numbers.";
    if (hsn.trim() && !/^\d{4,8}$/.test(hsn.trim())) e.hsn = "4 to 8 digits.";
    if (track && !(Number.isInteger(Number(reorder)) && Number(reorder) >= 0)) e.reorder = "A whole number, 0 or more.";
    const named = sizes.filter((s) => s.name.trim() || s.price.trim());
    if (sizesOpen && named.length > 0) {
      if (named.some((s) => !s.name.trim())) e.sizes = "Every size needs a name, like Half or Full.";
      else if (named.some((s) => rupeesToPaise(s.price) === null)) e.sizes = "Every size needs a price in rupees.";
      else if (new Set(named.map((s) => s.name.trim().toLowerCase())).size !== named.length) e.sizes = "Two sizes have the same name.";
    }
    if (outletPrice.trim() && rupeesToPaise(outletPrice) === null) e.outletPrice = "Type a price in rupees, or leave it empty to use the main price.";
    return e;
  }, [name, sku, pricePaise, station, prep, shortCode, hsn, track, reorder, sizes, sizesOpen, outletPrice]);
  const hasErrors = Object.keys(errs).length > 0;
  const comboNote = product?.item_type === "combo";

  const save = async () => {
    setTouched(true);
    if (hasErrors || pricePaise === null) return;
    setStep(null);
    const body = {
      name: name.trim(), name_local: local.trim() || null, sku: sku.trim(), price_paise: pricePaise,
      category_id: categoryId || null, tax_rate_id: taxId || null, diet: (diet || null) as Diet | null,
      ...(comboNote ? {} : { item_type: itemType as ItemType }),
      station_code: station.trim() || null, prep_time_min: prep.trim() ? Number(prep) : null,
      short_code: shortCode.trim() || null, hsn_sac: hsn.trim() || null, description: description.trim() || undefined,
      unit: unit.trim() || "pcs", track_inventory: track, reorder_level: track ? Number(reorder) : 0, is_active: active,
    };
    let id = product?.id ?? "";
    const first = await run(async () => {
      const saved = product ? await menuApi.updateProduct(product.id, body, outletId) : await menuApi.createProduct(body, outletId);
      id = saved.id;
      return saved;
    }, { silent: true, onError: (m) => setStep(m) });
    if (!first) return;

    const failures: string[] = [];
    const wantSizes = sizesOpen ? sizes.filter((s) => s.name.trim()) : [];
    const hadSizes = (detail?.variants.length ?? 0) > 0;
    if (!comboNote && (wantSizes.length > 0 || hadSizes)) {
      const list: VariantInput[] = wantSizes.map((s, i) => ({ ...(s.id ? { id: s.id } : {}), name: s.name.trim(), price_paise: rupeesToPaise(s.price) as number, is_default: s.is_default, sort_order: i }));
      if (list.length > 0 && !list.some((s) => s.is_default)) list[0].is_default = true;
      try { await menuApi.setVariants(id, list, outletId); } catch (e) { failures.push(`Sizes: ${e instanceof ApiError ? e.message : "could not be saved."}`); }
    }
    const before = (detail?.modifier_groups ?? []).map((g) => g.group_id).join(",");
    if (!comboNote && (before !== picked.join(",") || (!product && picked.length > 0))) {
      try { await menuApi.setItemGroups(id, picked.map((g, i) => ({ group_id: g, sort_order: i })), outletId); } catch (e) { failures.push(`Add-ons: ${e instanceof ApiError ? e.message : "could not be saved."}`); }
    }
    if (outletId && canEditHere) {
      const had = detail?.outlet_override;
      const changed = (outletPrice.trim() !== (had?.price_paise != null ? paiseToInput(had.price_paise) : "")) || listedHere !== (had ? had.is_listed : true);
      if (changed) {
        try { await menuApi.setOutletItem(outletId, id, { price_paise: outletPrice.trim() ? rupeesToPaise(outletPrice) : null, is_listed: listedHere }); } catch (e) { failures.push(`This outlet: ${e instanceof ApiError ? e.message : "could not be saved."}`); }
      }
    }
    if (!product && pendingPhoto) {
      try { await menuApi.setImage(id, pendingPhoto, outletId); } catch (e) { failures.push(`Photo: ${e instanceof ApiError ? e.message : "could not be saved."}`); }
    }
    await onSaved();
    if (failures.length) { setStep(`The item was saved, but a part did not save. ${failures.join(" ")}`); return; }
    onClose();
  };

  const togglePick = (gid: string) => setPicked((p) => (p.includes(gid) ? p.filter((x) => x !== gid) : [...p, gid]));
  const setSize = (key: number, patch: Partial<SizeRow>) => setSizes((rs) => rs.map((r) => (r.key === key ? { ...r, ...patch } : r)));
  const view = !canEdit;
  const tax = taxRates.find((t) => t.id === taxId) ?? null;
  const shownGroups = groups.filter((g) => g.is_active || picked.includes(g.id));
  const errCount = Object.keys(errs).length;
  const catLabel = categories.find((c) => c.id === categoryId)?.name ?? "No category";
  const taxHint = !tax ? "No GST is charged on this item." : pricePaise === null ? "Type a price to see the bill." : tax.is_inclusive
    ? `A ${formatRupees(pricePaise)} item stays ${formatRupees(pricePaise)} on the bill, ${tax.name} is part of it.`
    : `A ${formatRupees(pricePaise)} item shows ${formatRupees(Math.round(pricePaise * (1 + tax.rate_bp / 10000)))} on the bill, ${tax.name} added on top.`;
  const stationChips = ["kitchen", "tandoor", "bar"];

  return (
    <Modal open onClose={onClose} title={product ? (view ? product.name : "Edit item") : "Add a menu item"} size="xl" dismissible={!busy} dirty={!view}
      description={view ? "You can look at this item but not change it." : "The main price is the business price. An outlet can set its own price at the bottom."}
      footer={view ? <Button variant="secondary" onClick={onClose}>Close</Button> : <>
        {touched && errCount > 0 && <span className="mx-errbox me-auto" role="alert">{errCount === 1 ? "1 thing needs fixing" : `${errCount} things need fixing`} before you can save.</span>}
        <Button variant="secondary" onClick={onClose} disabled={busy}>Cancel</Button><Button onClick={() => void save()} loading={busy}>{product ? "Save changes" : "Add item"}</Button></>}>
      {product && !detail && !loadError ? <LoadingState label="Loading the item..." /> : (
        <fieldset disabled={view} className="border-0 p-0 m-0 d-flex flex-column gap-3">
          {step && <div className="fv-notice fv-notice-warn" role="alert">{step}</div>}
          {loadError && <div className="fv-notice fv-notice-warn" role="alert">{loadError} The main details can still be changed.</div>}

          <div className="mx-split">
            <aside className="mx-side">
              <div className="mx-prev">
                <div className="mx-prev-pic">
                  <PhotoField itemId={product?.id ?? null} name={name} rev={rev} outletId={outletId} canEdit={canEdit} pending={pendingPhoto} onPending={setPendingPhoto} onChanged={(r) => { setRev(r); void onSaved(); }} />
                </div>
                <div className="mx-prev-body">
                  <div className="mx-prev-cap">How it looks at the counter</div>
                  <div className="mx-prev-name"><DietMark diet={diet || null} /><span>{name.trim() || "Item name"}</span></div>
                  <div className="mx-prev-sub">{catLabel}{shortCode.trim() ? ` · ${shortCode.trim()}` : ""}</div>
                  <div className="mx-prev-price"><span>{pricePaise === null ? formatRupees(0) : formatRupees(pricePaise)}</span><span className={`mt-taxchip ${tax ? "" : "warn"}`}>{tax ? `GST ${formatBp(tax.rate_bp)}${tax.is_inclusive ? " incl." : ""}` : "No tax set"}</span></div>
                </div>
              </div>
              <div className="mx-sec">
                <Switch checked={active} onChange={setActive} label="Show on sales screens" hint="Off hides it at every counter but keeps it here." />
                {product && outletId && canEditHere && <Switch checked={listedHere} onChange={setListedHere} label="Sold at this outlet" hint="Off removes it from this outlet's menu only." />}
              </div>
            </aside>

            <div className="mx-main">
              <section className="mx-sec">
                <h3>Basics</h3>
                <div className="mx-g2">
                  <FormField label="Name" required error={touched ? errs.name : null}>{(p) => <input className="fv-input" {...p} value={name} maxLength={200} placeholder="Paneer Tikka" onChange={(e) => { setName(e.target.value); if (!skuEdited) setSku(suggestSku(e.target.value)); }} />}</FormField>
                  <FormField label="Name in Hindi" optional>{(p) => <input className="fv-input" {...p} value={local} maxLength={200} onChange={(e) => setLocal(e.target.value)} />}</FormField>
                  <FormField label="Category" optional>{(p) => <Select id={p.id} value={categoryId} onValueChange={setCategoryId} options={[{ value: "", label: "No category" }, ...categories.filter((c) => c.is_active).map((c) => ({ value: c.id, label: c.name }))]} />}</FormField>
                  <FormField label="Kind">{(p) => comboNote ? <input className="fv-input" {...p} value="Combo" disabled /> : <Select id={p.id} value={itemType} onValueChange={setItemType} options={TYPES} />}</FormField>
                </div>
                <div>
                  <div className="fv-label mb-1">Veg mark</div>
                  <div className="mx-chips" role="group" aria-label="Veg mark">
                    {DIETS.map((d) => <button key={d.value} type="button" className={`mx-chip ${diet === d.value ? "on" : ""}`} aria-pressed={diet === d.value} onClick={() => setDiet(d.value)}>{d.value && <i className="dot" style={{ background: DIET_COLOR[d.value] }} />}{d.label.replace(/ \(.*\)/, "")}</button>)}
                  </div>
                </div>
                <FormField label="Description" optional>{(p) => <textarea className="fv-input" {...p} rows={2} value={description} placeholder="Shown on the guest menu" onChange={(e) => setDescription(e.target.value)} />}</FormField>
              </section>

              <section className="mx-sec">
                <h3>Price and tax</h3>
                <div className="mx-g2">
                  <FormField label="Price" required error={touched ? errs.price : null}>{(p) => <div className="mx-money"><span>₹</span><input className="fv-input" {...p} inputMode="decimal" value={price} onChange={(e) => setPrice(e.target.value)} placeholder="280" /></div>}</FormField>
                  <FormField label="HSN / SAC" optional error={touched ? errs.hsn : null} hint="Printed on GST invoices.">{(p) => <input className="fv-input" {...p} inputMode="numeric" value={hsn} onChange={(e) => setHsn(e.target.value)} />}</FormField>
                </div>
                <div>
                  <div className="fv-label mb-1">Tax</div>
                  <div className="mx-chips" role="group" aria-label="Tax">
                    {taxRates.filter((t) => t.is_active || t.id === taxId).map((t) => <button key={t.id} type="button" className={`mx-chip rate ${taxId === t.id ? "on" : ""}`} aria-pressed={taxId === t.id} onClick={() => setTaxId(t.id)}><b>{formatBp(t.rate_bp)}</b><span>{t.name}{t.is_inclusive ? " (incl.)" : ""}</span></button>)}
                    <button type="button" className={`mx-chip rate ${taxId === "" ? "on" : ""}`} aria-pressed={taxId === ""} onClick={() => setTaxId("")}><b>No tax</b><span>Not taxed</span></button>
                  </div>
                  <div className="fv-hint mt-2">{taxHint}</div>
                </div>
              </section>

              {!comboNote ? (
                <section className="mx-sec">
                  <div className="mx-row"><h3>Sizes <small>Half / Full, Small / Large</small></h3>
                    <Switch checked={sizesOpen} onChange={(v) => { setSizesOpen(v); if (v && sizes.length === 0) setSizes([{ key: 0, name: "Half", price: "", is_default: false }, { key: 1, name: "Full", price, is_default: true }]); }} label={<span className="visually-hidden">This item has sizes</span>} />
                  </div>
                  {sizesOpen && <>
                    {touched && errs.sizes && <div className="fv-error">{errs.sizes}</div>}
                    <div className="mx-table">
                      <div className="mx-tr head mx-sizes"><span>Size name</span><span>Price</span><span>Shown first</span><span /></div>
                      {sizes.map((s) => (
                        <div key={s.key} className="mx-tr mx-sizes">
                          <input className="fv-input" aria-label="Size name" placeholder="Half" value={s.name} maxLength={60} onChange={(e) => setSize(s.key, { name: e.target.value })} />
                          <input className="fv-input" aria-label="Size price in rupees" placeholder="Price ₹" inputMode="decimal" value={s.price} onChange={(e) => setSize(s.key, { price: e.target.value })} />
                          <label className="mx-grow d-flex align-items-center gap-2 small"><input type="radio" name="default-size" checked={s.is_default} onChange={() => setSizes((rs) => rs.map((r) => ({ ...r, is_default: r.key === s.key })))} /> Shown first</label>
                          <Button size="sm" variant="ghost" iconOnly aria-label="Remove this size" onClick={() => setSizes((rs) => rs.filter((r) => r.key !== s.key))}><FaTrash size={11} /></Button>
                        </div>
                      ))}
                    </div>
                    <div><Button size="sm" variant="soft" leftIcon={<FaPlus size={10} />} onClick={() => { setKeyCounter((k) => k + 1); setSizes((rs) => [...rs, { key: 1000 + keyCounter, name: "", price: "", is_default: rs.length === 0 }]); }}>Add a size</Button></div>
                  </>}
                </section>
              ) : <div className="fv-notice">This is a combo. Its choices are not set up on this page yet.</div>}

              {!comboNote && (
                <section className="mx-sec">
                  <h3>Add-ons this item offers <small>Tick the groups a guest can choose from</small></h3>
                  {shownGroups.length === 0 ? (
                    <div className="fv-hint">No add-on group yet. Make one in the Add-ons tab, then come back and tick it here.</div>
                  ) : (
                    <div className="mx-cards">
                      {shownGroups.map((g) => { const on = picked.includes(g.id); return (
                        <button key={g.id} type="button" className={`mx-card ${on ? "on" : ""}`} aria-pressed={on} onClick={() => togglePick(g.id)}>
                          <b>{g.name}<span className="mx-tick" aria-hidden>{on ? "✓" : ""}</span></b>
                          <small>{g.modifiers.map((m) => m.name).slice(0, 4).join(", ")}{g.modifiers.length > 4 ? "…" : ""}</small>
                        </button>); })}
                    </div>
                  )}
                </section>
              )}

              <section className="mx-sec">
                <h3>Kitchen and codes</h3>
                <div className="mx-g3">
                  <FormField label="Item code" required error={touched ? errs.sku : null} hint="Your own code, different for every item.">{(p) => <input className="fv-input" {...p} value={sku} maxLength={64} onChange={(e) => { setSku(e.target.value.toUpperCase()); setSkuEdited(true); }} />}</FormField>
                  <FormField label="Quick code" optional error={touched ? errs.shortCode : null} hint="Typed fast at the counter.">{(p) => <input className="fv-input" {...p} value={shortCode} onChange={(e) => setShortCode(e.target.value.toUpperCase())} />}</FormField>
                  <FormField label="Sold in" optional>{(p) => <input className="fv-input" {...p} value={unit} maxLength={20} onChange={(e) => setUnit(e.target.value)} placeholder="plate" />}</FormField>
                </div>
                <div className="mx-g2">
                  <FormField label="Kitchen station" optional error={touched ? errs.station : null} hint="Kitchen slips are split by station.">{(p) => <>
                    <div className="mx-chips mb-2">{stationChips.map((c) => <button key={c} type="button" className={`mx-chip ${station === c ? "on" : ""}`} aria-pressed={station === c} onClick={() => setStation(station === c ? "" : c)}>{c}</button>)}</div>
                    <input className="fv-input" {...p} value={station} onChange={(e) => setStation(e.target.value)} placeholder="or type your own" />
                  </>}</FormField>
                  <FormField label="Time to make (minutes)" optional error={touched ? errs.prep : null}>{(p) => <input className="fv-input" {...p} inputMode="numeric" value={prep} onChange={(e) => setPrep(e.target.value)} style={{ maxWidth: 160 }} />}</FormField>
                </div>
                <div className="mx-toggle">
                  <Switch checked={track} onChange={setTrack} label="Count stock for this item" hint="Stock goes down with every sale and warns you when it is low." />
                  {track && <div style={{ width: 150 }}><FormField label="Low stock at" error={touched ? errs.reorder : null}>{(p) => <input className="fv-input" {...p} inputMode="numeric" value={reorder} onChange={(e) => setReorder(e.target.value)} />}</FormField></div>}
                </div>
              </section>

              {product && outletId && canEditHere && (
                <section className="mx-sec">
                  <h3>Price at this outlet <small>only the outlet chosen on the page</small></h3>
                  <div style={{ maxWidth: 300 }}><FormField label="Outlet price" optional error={touched ? errs.outletPrice : null} hint="Empty means the main price.">{(p) => <div className="mx-money"><span>₹</span><input className="fv-input" {...p} inputMode="decimal" value={outletPrice} placeholder="Same as main price" onChange={(e) => setOutletPrice(e.target.value)} /></div>}</FormField></div>
                </section>
              )}
            </div>
          </div>
        </fieldset>
      )}
    </Modal>
  );
}
