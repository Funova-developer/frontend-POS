import { coreRequest } from "../coreApiClient";

/** Recipe-based stock: items, recipes, purchases, waste, stock counts, the out-of-stock rule and reports. */

export type Unit = "g" | "kg" | "ml" | "l" | "pcs";
export type BaseUnit = "g" | "ml" | "pcs";
export type Level = "ok" | "low" | "out" | "negative";
export type LedgerKind = "opening" | "purchase" | "purchase_void" | "sale" | "sale_restore" | "waste" | "adjustment" | "stocktake";
export type WasteReason = "spoiled" | "expired" | "damaged" | "cooking_mistake" | "spilled" | "staff_meal" | "returned" | "other";
export type AdjustReason = "found" | "recount" | "received_extra" | "correction" | "damaged" | "other";
export type Paged<T> = { data: T[]; meta: { page: number; limit: number; total: number; pages: number } };

export interface StockItem {
  id: string; name: string; sku: string | null; group_name: string | null; unit: BaseUnit; display_unit: Unit; quantity: number; quantity_display: number; quantity_text: string;
  reorder_level: number; reorder_level_display: number; has_outlet_reorder_level: boolean; cost_per_unit_paise: number; value_paise: number; level: Level; note: string | null; is_active: boolean;
}
export interface StockItemDetail extends StockItem { used_in_recipes: number }
export interface Summary {
  items: number; value_paise: number; counts: { negative: number; out: number; low: number }; needs_attention: StockItem[]; waste_7d_paise: number; menu_items_without_recipe: number;
}
export interface LedgerRow {
  id: string; item_id: string; item_name: string; kind: LedgerKind; unit: Unit; quantity_change: number; balance_after: number; waste_quantity: number; value_paise: number;
  reason: string | null; note: string | null; ref_label: string | null; ref_type: string | null; ref_id: string | null; user_name: string | null; created_at: string;
}
export interface Supplier { id: string; name: string; phone: string | null; email: string | null; gstin: string | null; address: string | null; note: string | null; is_active: boolean }
export interface PurchaseRow {
  id: string; supplier_id: string | null; supplier_name: string | null; bill_no: string | null; purchase_date: string; status: "received" | "void"; total_paise: number; note: string | null;
  created_by_name: string | null; created_at: string; void_reason: string | null; voided_at: string | null;
}
export interface PurchaseLine { item_id: string; name: string; unit: Unit; quantity: number; unit_cost_paise: number; total_paise: number }
export interface Purchase extends PurchaseRow { lines: PurchaseLine[]; replayed?: boolean }
export interface CountRow { id: string; title: string; status: "open" | "posted" | "cancelled"; note: string | null; version: number; started_by_name: string | null; created_at: string; posted_at: string | null; posted_by_name: string | null; line_count: number }
export interface CountLine { item_id: string; name: string; unit: Unit; group_name: string | null; expected: number; counted: number; difference: number }
export interface Count extends CountRow { lines: CountLine[] }
export interface Report {
  from: string; to: string; used_paise: number; wasted_paise: number; bought_paise: number;
  items: Array<{ item_id: string; name: string; unit: Unit; used: number; used_paise: number; wasted: number; wasted_paise: number; bought: number; bought_paise: number }>;
  waste_by_reason: Array<{ reason: string; value_paise: number; entries: number }>;
}
export interface RecipeLine {
  stock_item_id: string; name: string; unit: BaseUnit; quantity: number; quantity_display: number; display_unit: Unit; wastage_percent: number; note: string | null; cost_paise: number; item_active: boolean;
}
export interface Recipe {
  product: { id: string; name: string; item_type: string; price_paise: number; track_inventory: boolean }; base: RecipeLine[]; base_cost_paise: number;
  variants: Array<{ id: string; name: string; price_paise: number; lines: RecipeLine[]; cost_paise: number }>;
  add_ons: Array<{ id: string; name: string; group: string; price_paise: number; lines: RecipeLine[]; cost_paise: number }>; food_cost_percent: number | null;
}
export interface Coverage {
  data: Array<{ product_id: string; name: string; category: string | null; item_type: string; price_paise: number; has_recipe: boolean; is_counted: boolean; size_count: number; cost_paise: number | null; food_cost_percent: number | null }>;
  totals: { items: number; with_recipe: number; missing: number };
}

export interface ItemBody { name: string; unit: Unit; sku?: string | null; group_name?: string | null; reorder_level?: number; cost_per_unit_paise?: number; note?: string | null; opening_quantity?: number }
export interface ItemPatch { name?: string; sku?: string | null; group_name?: string | null; reorder_level?: number; cost_per_unit_paise?: number; note?: string | null; is_active?: boolean }
export interface RecipeLineIn { stock_item_id: string; quantity: number; unit: Unit; wastage_percent?: number; note?: string | null }
export interface RecipeIn { base: RecipeLineIn[]; variants: Record<string, RecipeLineIn[]>; add_ons: Record<string, RecipeLineIn[]> }
export interface PurchaseIn { supplier_id?: string | null; bill_no?: string | null; purchase_date?: string; note?: string | null; client_ref?: string; lines: Array<{ item_id: string; quantity: number; unit?: Unit; total_paise: number }> }
export interface SupplierIn { name: string; phone?: string | null; email?: string | null; gstin?: string | null; address?: string | null; note?: string | null }

export const makeStockApi = (outletId: string | null) => {
  const o = { outletId };
  return {
    summary: () => coreRequest<Summary>("/stock/summary", o),
    groups: () => coreRequest<{ data: string[] }>("/stock/groups", o),
    items: (q: { page?: number; limit?: number; search?: string; group?: string; level?: string; include_inactive?: boolean } = {}) => coreRequest<Paged<StockItem>>("/stock/items", { ...o, query: { limit: 50, ...q } }),
    item: (id: string) => coreRequest<StockItemDetail>(`/stock/items/${id}`, o),
    addItem: (b: ItemBody) => coreRequest<StockItemDetail>("/stock/items", { ...o, method: "POST", body: b }),
    editItem: (id: string, b: ItemPatch) => coreRequest<StockItemDetail>(`/stock/items/${id}`, { ...o, method: "PATCH", body: b }),
    outletLevel: (id: string, reorder_level: number | null) => coreRequest<StockItemDetail>(`/stock/items/${id}/outlet-level`, { ...o, method: "PUT", body: { reorder_level } }),
    ledger: (q: { page?: number; limit?: number; item_id?: string; kind?: string; from?: string; to?: string } = {}) => coreRequest<Paged<LedgerRow>>("/stock/ledger", { ...o, query: { limit: 30, ...q } }),
    adjust: (b: { item_id: string; mode: "add" | "remove" | "set"; quantity: number; unit?: Unit; reason: AdjustReason; note?: string | null }) => coreRequest<StockItemDetail>("/stock/adjust", { ...o, method: "POST", body: b }),
    waste: (b: { item_id: string; quantity: number; unit?: Unit; reason: WasteReason; note?: string | null }) => coreRequest<StockItemDetail>("/stock/waste", { ...o, method: "POST", body: b }),
    wasteDish: (b: { product_id: string; variant_id?: string | null; modifier_ids?: string[]; portions: number; reason: WasteReason; note?: string | null }) => coreRequest<{ items: number }>("/stock/waste/dish", { ...o, method: "POST", body: b }),
    suppliers: (include_inactive = false) => coreRequest<{ data: Supplier[] }>("/stock/suppliers", { ...o, query: { include_inactive } }),
    addSupplier: (b: SupplierIn) => coreRequest<Supplier>("/stock/suppliers", { ...o, method: "POST", body: b }),
    editSupplier: (id: string, b: Partial<SupplierIn> & { is_active?: boolean }) => coreRequest<Supplier>(`/stock/suppliers/${id}`, { ...o, method: "PATCH", body: b }),
    purchases: (q: { page?: number; limit?: number; supplier_id?: string; status?: string; from?: string; to?: string } = {}) => coreRequest<Paged<PurchaseRow>>("/stock/purchases", { ...o, query: { limit: 20, ...q } }),
    purchase: (id: string) => coreRequest<Purchase>(`/stock/purchases/${id}`, o),
    addPurchase: (b: PurchaseIn) => coreRequest<Purchase>("/stock/purchases", { ...o, method: "POST", body: b }),
    voidPurchase: (id: string, reason: string) => coreRequest<Purchase>(`/stock/purchases/${id}/void`, { ...o, method: "POST", body: { reason } }),
    counts: (q: { page?: number; limit?: number; status?: string } = {}) => coreRequest<Paged<CountRow>>("/stock/counts", { ...o, query: { limit: 20, ...q } }),
    count: (id: string) => coreRequest<Count>(`/stock/counts/${id}`, o),
    startCount: (b: { title: string; note?: string | null }) => coreRequest<Count>("/stock/counts", { ...o, method: "POST", body: b }),
    saveCountLines: (id: string, lines: Array<{ item_id: string; counted: number; unit?: Unit }>) => coreRequest<Count>(`/stock/counts/${id}/lines`, { ...o, method: "PUT", body: { lines } }),
    removeCountLine: (id: string, itemId: string) => coreRequest<Count>(`/stock/counts/${id}/lines/${itemId}`, { ...o, method: "DELETE" }),
    postCount: (id: string) => coreRequest<Count>(`/stock/counts/${id}/post`, { ...o, method: "POST" }),
    cancelCount: (id: string) => coreRequest<Count>(`/stock/counts/${id}/cancel`, { ...o, method: "POST" }),
    settings: () => coreRequest<{ negative_stock: "allow" | "block"; version: number }>("/stock/settings", o),
    saveSettings: (negative_stock: "allow" | "block") => coreRequest<{ negative_stock: "allow" | "block"; version: number }>("/stock/settings", { ...o, method: "PUT", body: { negative_stock } }),
    report: (from: string, to: string) => coreRequest<Report>("/stock/reports", { ...o, query: { from, to } }),
    recipes: (q: { search?: string; only?: "missing" | "with" } = {}) => coreRequest<Coverage>("/stock/recipes", { ...o, query: q as Record<string, unknown> }),
    recipe: (productId: string) => coreRequest<Recipe>(`/stock/recipes/${productId}`, o),
    saveRecipe: (productId: string, b: RecipeIn) => coreRequest<Recipe>(`/stock/recipes/${productId}`, { ...o, method: "PUT", body: b }),
  };
};
export type StockApi = ReturnType<typeof makeStockApi>;
