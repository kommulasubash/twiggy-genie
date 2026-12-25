import { z } from "zod";
import { blocked, type Dish } from "../../src/policy";

export const requestSchema = z.object({
  kind: z.enum(["meal", "clarify", "other"]),
  dish: z
    .string()
    .optional()
    .describe("Explicit named dish only, singular, without quantity"),
  restaurant: z.string().optional(),
  cuisine: z
    .string()
    .optional()
    .describe("Culinary tradition only; never use a diet as a cuisine"),
  diet: z.enum(["veg", "nonveg", "jain", "eggetarian"]).optional(),
  allergens: z.array(z.string()).optional(),
  quantity: z.number().int().min(1).max(20).optional(),
  maxTotal: z
    .number()
    .positive()
    .optional()
    .describe("Requested total rupee ceiling"),
  maxEta: z.number().positive().optional(),
  minSpice: z.number().int().min(1).max(5).optional(),
});
export type RequestPlan = z.infer<typeof requestSchema>;
type Call = (
  name: string,
  args: Record<string, unknown>,
) => Promise<Record<string, any>>;
export type Offer = { dish_id: string; quantity: number; name: string };
export async function addAndPreview(call: Call, offer: Offer) {
  const added = await call("add_to_cart", {
    dish_id: offer.dish_id,
    quantity: offer.quantity,
  });
  if (!added.items)
    return { text: added.message ?? "I couldn't update your cart." };
  const p = await call("preview_order", {});
  if (!p.confirmation_id)
    return { text: p.message ?? "I couldn't preview your cart." };
  return { preview: p };
}
export async function chooseMeal(plan: RequestPlan, call: Call) {
  const qty = plan.quantity ?? 1;
  const filters = {
    ...(plan.maxTotal ? { max_price: Math.floor(plan.maxTotal / qty) } : {}),
    ...(plan.maxEta ? { max_eta_minutes: plan.maxEta } : {}),
    ...(plan.minSpice ? { spice_min: plan.minSpice } : {}),
    ...(["veg", "jain"].includes(plan.diet ?? "") ? { veg_only: true } : {}),
    limit: 120,
  };
  type Candidate = { dish: Dish & { eta_minutes: number }; restaurant: string };
  async function search(query?: string, cuisine?: string, restaurant?: string) {
    const data = await call("search_restaurants", {
      ...filters,
      ...(query ? { query } : {}),
      ...(cuisine ? { cuisine } : {}),
    });
    if (!Array.isArray(data.restaurants))
      throw Error(data.message ?? "Search failed");
    const options: Candidate[] = data.restaurants
      .filter(
        (r: any) =>
          !restaurant || r.name.toLowerCase() === restaurant.toLowerCase(),
      )
      .flatMap((r: any) =>
        r.dishes.map((dish: Dish) => ({ dish, restaurant: r.name })),
      );
    return options
      .filter(
        ({ dish }) =>
          !blocked(
            { diet: plan.diet ?? "nonveg", allergens: plan.allergens ?? [] },
            dish,
          ),
      )
      .sort(
        (a, b) => b.dish.rating - a.dish.rating || a.dish.price - b.dish.price,
      );
  }
  const named = plan.dish?.trim();
  let candidates = await search(named, plan.cuisine, plan.restaurant);
  if (named)
    candidates = candidates.filter(({ dish }) =>
      dish.name.toLowerCase().includes(named.toLowerCase()),
    );
  let alternative = false;
  if (!candidates.length && (named || plan.restaurant || plan.cuisine)) {
    alternative = true;
    // Prefer an option from the requested restaurant before broadening the venue.
    for (const word of named?.split(/\s+/) ?? []) {
      if (word.length < 3) continue;
      candidates = await search(word, plan.cuisine, plan.restaurant);
      if (candidates.length) break;
    }
    if (!candidates.length)
      candidates = await search(undefined, plan.cuisine, plan.restaurant);
    if (!candidates.length) candidates = await search();
  }
  if (!candidates.length)
    return {
      text: "I couldn't find a safe match within those constraints. Would you like to change your budget or delivery time?",
    };
  const { dish, restaurant } = candidates[0],
    offer = { dish_id: dish.id, quantity: qty, name: dish.name };
  if (alternative)
    return {
      offer,
      text:
        "I couldn't match that request to a safe available option. Instead, I can add " +
        qty +
        " × " +
        dish.name +
        " from " +
        restaurant +
        " for ₹" +
        qty * dish.price +
        ". Reply yes to add this substitute and review the cart.",
    };
  return addAndPreview(call, offer);
}
