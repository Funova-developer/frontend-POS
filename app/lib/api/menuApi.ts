import { coreBlob, coreRequest, coreUpload } from "../coreApiClient";

/**
 * Menu setup of the core API: categories, items, sizes (variants), add-on groups, taxes, and what one outlet changes
 * (its own price, "not sold here", out of stock). Prices are whole paise, tax is basis points (5% = 500).
 * The menu itself belongs to the business; price, listing and "out of stock" are per outlet (`outletId`).
 */

export type Diet = "veg" | "non_veg" | "egg" | "vegan";
export type ItemType = "food" | "beverage" | "combo" | "retail";

export interface TaxRate { id: string; name: string; rate_bp: number; is_inclusive: boolean; is_active: boolean }
export interface TaxRateInput { name: string; rate_bp: number; is_inclusive?: boolean }

export interface Category {
  id: string; parent_id: string | null; name: string; name_local: string | null; station_code: string | null;
  description: string | null; sort_order: number; is_active: boolean;
}
export interface CategoryInput {
  name?: string; name_local?: string | null; station_code?: string | null; description?: string;
  parent_id?: string | null; sort_order?: number; is_active?: boolean;
}

export interface MenuProduct {
  id: string; category_id: string | null; tax_rate_id: string | null; sku: string; barcode: string | null; name: string;
  description: string | null; unit: string; track_inventory: boolean; reorder_level: number; is_active: boolean;
  price_paise: number; cost_price_paise: number; name_local: string | null; description_local: string | null;
  short_code: string | null; item_type: ItemType; diet: Diet | null; station_code: string | null; prep_time_min: number | null;
  sort_order: number; tags: string[]; allergens: string[]; spice_level: number | null; hsn_sac: string | null;
  has_variants: boolean; category_name: string | null; tax_rate_bp: number | null; tax_inclusive: boolean | null; stock?: string;
}
export type ProductInput = Partial<Omit<MenuProduct, "id" | "has_variants" | "category_name" | "tax_rate_bp" | "tax_inclusive" | "stock">>;

export interface Variant { id: string; name: string; name_local: string | null; sku: string | null; price_paise: number; base_price_paise: number; is_default: boolean; sort_order: number }
export interface VariantInput { id?: string; name: string; name_local?: string | null; sku?: string | null; price_paise: number; is_default?: boolean; sort_order?: number }

export interface Modifier { id: string; name: string; name_local: string | null; price_paise: number; diet: Diet | null; is_default: boolean; sort_order: number; is_active: boolean }
export interface ModifierInput { id?: string; name: string; name_local?: string | null; price_paise?: number; diet?: Diet | null; is_default?: boolean; sort_order?: number }
export interface ModifierGroup {
  id: string; name: string; name_local: string | null; min_select: number; max_select: number | null; sort_order: number;
  is_active: boolean; item_count: number; modifiers: Modifier[];
}
export interface ModifierGroupInput { name: string; name_local?: string | null; min_select?: number; max_select?: number | null; sort_order?: number; is_active?: boolean; modifiers: ModifierInput[] }

export interface ItemDetail {
  id: string; name: string; base_price_paise: number; price_paise: number; is_active: boolean; listed: boolean;
  available_now: boolean; unavailable_reason: string | null; unavailable_until: string | null;
  variants: Variant[];
  modifier_groups: { group_id: string; name: string; name_local: string | null; min_select: number; max_select: number | null; sort_order: number }[];
  outlet_override: { price_paise: number | null; is_listed: boolean; is_available: boolean; unavailable_until: string | null; unavailable_reason: string | null } | null;
}

/** Facts about the picture of one item (the picture itself comes from `itemPicture`). */
export interface ItemImageInfo {
  item_id: string; has_image: boolean; image_rev: string | null; width_px: number | null; height_px: number | null;
  size_bytes: number | null; content_type: string | null; max_bytes: number; accepted_types: string[];
}

/** One item as the sales screens get it from `GET /menu/outlet`. */
export interface OutletMenuItem {
  id: string; category_id: string | null; name: string; name_local: string | null; sku: string; short_code: string | null; barcode: string | null;
  diet: Diet | null; item_type: ItemType; price_paise: number; base_price_paise: number; tax_rate_bp: number; tax_inclusive: boolean;
  is_active: boolean; listed: boolean; has_image: boolean; image_rev: string | null; available_now: boolean; unavailable_reason: string | null;
  variants: Variant[]; modifier_groups: { group_id: string; name: string; min_select: number; max_select: number | null; modifiers: { id: string; name: string; price_paise: number; is_default: boolean; available: boolean }[] }[];
  combo: unknown | null; tags: string[]; spice_level: number | null; prep_time_min: number | null;
}

export interface ProductPage { data: MenuProduct[]; meta: { page: number; limit: number; total: number; pages: number } }
export interface ProductQuery { page?: number; limit?: number; search?: string; category_id?: string; active?: "true" | "false" }

export const menuApi = {
  // Taxes
  listTaxRates: (outletId?: string) => coreRequest<TaxRate[]>("/catalog/tax-rates", { outletId }),
  createTaxRate: (body: TaxRateInput, outletId?: string) => coreRequest<TaxRate>("/catalog/tax-rates", { method: "POST", body, outletId }),

  // Categories
  listCategories: (outletId?: string) => coreRequest<Category[]>("/catalog/categories", { outletId }),
  createCategory: (body: CategoryInput & { name: string }, outletId?: string) => coreRequest<Category>("/catalog/categories", { method: "POST", body, outletId }),
  updateCategory: (id: string, body: CategoryInput, outletId?: string) => coreRequest<Category>(`/catalog/categories/${id}`, { method: "PATCH", body, outletId }),

  // Items
  listProducts: (query: ProductQuery, outletId?: string) => coreRequest<ProductPage>("/catalog/products", { query: { ...query }, outletId }),
  createProduct: (body: ProductInput & { sku: string; name: string; price_paise: number }, outletId?: string) =>
    coreRequest<MenuProduct>("/catalog/products", { method: "POST", body, outletId }),
  updateProduct: (id: string, body: ProductInput, outletId?: string) => coreRequest<MenuProduct>(`/catalog/products/${id}`, { method: "PATCH", body, outletId }),
  getItem: (id: string, outletId?: string) => coreRequest<ItemDetail>(`/menu/items/${id}`, { outletId }),
  setVariants: (id: string, variants: VariantInput[], outletId?: string) =>
    coreRequest<ItemDetail>(`/menu/items/${id}/variants`, { method: "PUT", body: { variants }, outletId }),
  setItemGroups: (id: string, groups: { group_id: string; sort_order?: number }[], outletId?: string) =>
    coreRequest<ItemDetail>(`/menu/items/${id}/modifier-groups`, { method: "PUT", body: { groups }, outletId }),
  duplicateItem: (id: string, body: Record<string, unknown>, outletId?: string) =>
    coreRequest<MenuProduct>(`/menu/items/${id}/duplicate`, { method: "POST", body, outletId }),

  // Add-on groups
  listModifierGroups: (outletId?: string) => coreRequest<ModifierGroup[]>("/menu/modifier-groups", { outletId }),
  createModifierGroup: (body: ModifierGroupInput, outletId?: string) => coreRequest<ModifierGroup>("/menu/modifier-groups", { method: "POST", body, outletId }),
  updateModifierGroup: (id: string, body: Partial<ModifierGroupInput>, outletId?: string) =>
    coreRequest<ModifierGroup>(`/menu/modifier-groups/${id}`, { method: "PATCH", body, outletId }),

  /** The whole sellable menu of one outlet, with picture versions. Used by the counter and by the menu page for pictures. */
  outletMenu: (outletId: string) => coreRequest<{ items: OutletMenuItem[]; categories?: Category[]; revision?: string | number }>("/menu/outlet", { outletId }),

  // Pictures of items
  imageInfo: (id: string, outletId?: string) => coreRequest<ItemImageInfo>(`/menu/items/${id}/image/info`, { outletId }),
  setImage: (id: string, file: Blob, outletId?: string) => coreUpload<ItemImageInfo>(`/menu/items/${id}/image`, file, { name: "item", outletId, method: "PUT" }),
  removeImage: (id: string, outletId?: string) => coreRequest<ItemImageInfo>(`/menu/items/${id}/image`, { method: "DELETE", outletId }),
  async picture(id: string, outletId?: string): Promise<Blob> {
    const { blob } = await coreBlob(`/menu/items/${id}/image`, { outletId });
    return blob;
  },

  // One outlet only (needs the outlet id)
  setOutletItem: (outletId: string, id: string, body: { price_paise?: number | null; is_listed?: boolean }) =>
    coreRequest<unknown>(`/menu/outlet/items/${id}`, { method: "PUT", body, outletId }),
  setItemAvailability: (outletId: string, id: string, body: { available: boolean; reason?: string; until_end_of_day?: boolean }) =>
    coreRequest<unknown>(`/menu/outlet/items/${id}/availability`, { method: "POST", body, outletId }),
  /** The out-of-stock board: item id -> reason given. Empty when the board cannot be read. */
  async unavailableItems(outletId: string): Promise<Map<string, string | null>> {
    const b = await coreRequest<{ items: { id: string; reason: string | null }[] }>("/menu/unavailable", { outletId });
    return new Map(b.items.map((i) => [i.id, i.reason]));
  },
  resetAvailability: (outletId: string) => coreRequest<unknown>("/menu/outlet/availability/reset", { method: "POST", body: {}, outletId }),
};
