import type { Menu, MenuItem } from "./api/guestApi";

/** A small made-up menu for the Look studio preview and nothing else. It never reaches a guest. */
const item = (id: string, category_id: string, name: string, price: number, diet: MenuItem["diet"], extra: Partial<MenuItem> = {}): MenuItem => ({
  id, category_id, name, name_local: null, description: null, description_local: null, item_type: "regular", diet, tags: [], allergens: [], spice_level: null, prep_time_min: null,
  sort_order: 0, price_paise: price * 100, tax_inclusive: true, available_now: true, unavailable_reason: null, variants: [], modifier_groups: [], combo: null, ...extra,
});

export const SAMPLE_MENU: Menu = {
  revision: "sample", currency: "INR", show_prices: true, generated_at: "2026-01-01T00:00:00Z", popular_ids: ["i1", "i3"],
  kitchen: { level: "normal", expected_wait_minutes: 15, message: null },
  categories: [
    { id: "c1", parent_id: null, name: "Starters", name_local: "स्टार्टर", sort_order: 1, available_now: true },
    { id: "c2", parent_id: null, name: "Main course", name_local: "मेन कोर्स", sort_order: 2, available_now: true },
    { id: "c3", parent_id: null, name: "Drinks", name_local: "ड्रिंक्स", sort_order: 3, available_now: true },
  ],
  items: [
    item("i1", "c1", "Paneer tikka", 240, "veg", { name_local: "पनीर टिक्का", description: "Charcoal grilled cottage cheese with mint chutney.", prep_time_min: 15 }),
    item("i2", "c1", "Chicken seekh kebab", 280, "non_veg", { description: "Minced chicken, green chilli and fresh coriander.", sort_order: 1 }),
    item("i3", "c2", "Dal makhani", 260, "veg", { name_local: "दाल मखनी", description: "Slow cooked black lentils finished with butter.", sort_order: 0, variants: [{ id: "v1", name: "Half", name_local: null, price_paise: 18000, is_default: true }, { id: "v2", name: "Full", name_local: null, price_paise: 26000, is_default: false }] }),
    item("i4", "c2", "Butter chicken", 340, "non_veg", { description: "Tandoori chicken in a creamy tomato gravy.", sort_order: 1 }),
    item("i5", "c2", "Veg biryani", 220, "veg", { description: "Fragrant basmati rice with vegetables.", sort_order: 2, available_now: false, unavailable_reason: "Finished" }),
    item("i6", "c3", "Fresh lime soda", 90, "vegan", { name_local: "नींबू सोडा", description: "Sweet, salted or mixed.", prep_time_min: 3 }),
  ],
};
