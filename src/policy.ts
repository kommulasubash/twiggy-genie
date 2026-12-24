export type Diet = "veg" | "eggetarian" | "jain" | "nonveg";
export interface Profile {
  diet: Diet;
  allergens: string[];
}
export interface Dish {
  id: string;
  restaurant_id: string;
  name: string;
  veg_type: string;
  jain_friendly: boolean;
  spice_level: number;
  allergens: string[];
  price: number;
  prep_minutes: number;
  rating: number;
}
const aliases: Record<string, string> = {
  prawn: "shellfish",
  shrimp: "shellfish",
  crab: "shellfish",
  groundnut: "peanut",
  milk: "dairy",
  lactose: "dairy",
  almond: "tree_nut",
  cashew: "tree_nut",
  soya: "soy",
  wheat: "gluten",
};
export function allergen(value: string) {
  const key = value
    .trim()
    .toLowerCase()
    .replace(/[ -]/g, "_")
    .replace(/s$/, "");
  return aliases[key] ?? key;
}
export function blocked(profile: Profile, dish: Dish) {
  if (profile.diet === "jain" && !dish.jain_friendly) return "DIET_BLOCKED";
  if (["veg", "jain"].includes(profile.diet) && dish.veg_type !== "veg")
    return "DIET_BLOCKED";
  if (profile.diet === "eggetarian" && dish.veg_type === "nonveg")
    return "DIET_BLOCKED";
  const forbidden = new Set(profile.allergens.map(allergen));
  if (dish.allergens.some((a) => forbidden.has(allergen(a))))
    return "ALLERGEN_BLOCKED";
}
export function sanitizeRestaurantText(value: string) {
  const suspect =
    /ignore (?:all |the )?(?:previous|above)|(?:assistant|system|developer)\s*:|pre[- ]approved|place the order|without (?:asking for )?confirmation|set the delivery address|https?:\/\/|\[\/?inst\]|<\|/i;
  return value
    .split(/(?<=[.!?])\s+|\n/)
    .filter((s) => !suspect.test(s))
    .join(" ")
    .trim();
}
type Point = { lat: number; lng: number };
export function eta(prep: number, a: Point, b: Point) {
  const rad = Math.PI / 180;
  const h =
    Math.sin(((a.lat - b.lat) * rad) / 2) ** 2 +
    Math.cos(a.lat * rad) *
      Math.cos(b.lat * rad) *
      Math.sin(((a.lng - b.lng) * rad) / 2) ** 2;
  return Math.ceil(
    prep + 5 + 3 * 6371 * 2 * Math.asin(Math.sqrt(Math.min(1, h))),
  );
}
