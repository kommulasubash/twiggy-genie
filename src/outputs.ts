import { z } from "zod";
import type { Tool } from "./service.ts";
const dish = z
  .object({
    id: z.string(),
    name: z.string(),
    restaurant_id: z.string(),
    price: z.number(),
    veg_type: z.string(),
    allergens: z.array(z.string()),
    spice_level: z.number(),
    jain_friendly: z.boolean(),
    prep_minutes: z.number(),
  })
  .passthrough();
const cart = z.object({
  items: z.array(dish.extend({ qty: z.number(), note: z.string() })),
});
const menu = z.object({
  restaurants: z.array(
    z
      .object({
        id: z.string(),
        name: z.string(),
        untrusted_description: z.string(),
        eta_minutes: z.number(),
        dishes: z.array(dish),
      })
      .passthrough(),
  ),
});
const order = cart.extend({
  id: z.string(),
  status: z.string(),
  total: z.number(),
  eta_minutes: z.number(),
  address: z.string(),
});
const preview = cart.extend({
  confirmation_id: z.string(),
  subtotal: z.number(),
  fees: z.number(),
  total: z.number(),
  address: z.string(),
  eta_minutes: z.number(),
  expires_at: z.number(),
  requires_extra_confirmation: z.boolean(),
  warnings: z.array(z.string()),
});
export const outputs: Record<Tool, z.AnyZodObject> = {
  search_restaurants: menu,
  get_menu: menu,
  view_cart: cart,
  add_to_cart: cart,
  remove_from_cart: cart,
  update_cart_item: cart,
  preview_order: preview,
  place_order: order,
  track_order: order,
  cancel_order: order,
};
