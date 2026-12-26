import { chooseMeal, type RequestPlan } from "./meal";
import { allergen } from "../../src/policy";

const prompt =
  "What dish, cuisine or budget would you like? Try “spicy vegetarian dinner under ₹300” or “dosa”.";
const allergens =
  /\b(?:peanuts?|groundnuts?|tree[ _-]nuts?|almonds?|cashews?|milk|dairy|gluten|wheat|eggs?|soy|soya|shellfish|prawns?|shrimp|crabs?)\b/gi;
const cuisines =
  /\b(south indian|north indian|chinese|italian|desserts?|healthy|seafood)\b/i;
const dishes =
  /\b((?:chicken |paneer |veg |egg |masala |prawn |butter |hyderabadi )?(?:chicken biryani|biryanis?|fried rice|dosa|idli|curry|pizza|pasta|noodles|burger|dal|khichdi|rice|samosa|chaat|pav bhaji|vada pav|paneer|chicken|roti|naan|thali|salad|rasmalai|ice cream))\b/i;
const counts: Record<string, number> = { one: 1, two: 2, three: 3, four: 4 };
function quantity(value: string) {
  return counts[value] ?? Number(value);
}

export function interpretMeal(text: string): RequestPlan | null {
  const plan: RequestPlan = { kind: "meal", allergens: [] };
  const exclusions =
    /\b(?:no|without|avoid|allergic to|allergy to)\s+([^,.;!?]+)/gi;
  const clean = text
    .toLowerCase()
    .replace(/\b([a-z]+(?: nuts?)?)[ -]free\b/g, "no $1,")
    .replace(/\s+(?=(?:under|below|within|in \d+ min|up to)\b)/g, ", ")
    .replace(exclusions, (_, list: string) => {
      const names = list.match(allergens) ?? [];
      if (
        !names.length ||
        list.replace(allergens, "").replace(/\b(and|or|please)\b|\s/g, "")
      )
        plan.kind = "clarify";
      plan.allergens!.push(...names.map(allergen));
      return "";
    });
  if (
    plan.kind === "clarify" ||
    /\b(except|exclude|allerg\w*|vegan|not|don't|less spicy|mild|swap|replace|cancel|remove|track|show|list|instead)\b/.test(
      clean,
    )
  )
    return null;
  const venue = clean.match(/\bfrom\s+([^,.;!?]+)/)?.[1]?.trim();
  if (venue) plan.restaurant = venue;
  const dish = clean.match(dishes)?.[1];
  if (dish) plan.dish = dish.replace(/biryanis$/, "biryani");
  const cuisine = clean.match(cuisines)?.[1];
  if (cuisine)
    plan.cuisine = cuisine.startsWith("dessert") ? "Desserts" : cuisine;
  if (/\bjain\b/.test(clean)) plan.diet = "jain";
  else if (/\beggetarian\b/.test(clean)) plan.diet = "eggetarian";
  else if (/\bveg(etarian)?\b/.test(clean) && !/non[ -]?veg/.test(clean))
    plan.diet = "veg";
  if (/\bspicy\b/.test(clean)) plan.minSpice = 4;
  const price = clean.match(
    /(?:under|below|within|up to|budget(?: of)?|max(?:imum)?|₹)\s*(?:₹|rs\.?)?\s*(\d+)(?!\d|\s*min)/,
  )?.[1];
  if (price) plan.maxTotal = Number(price);
  const eta = clean.match(/(\d+)\s*min/)?.[1];
  if (eta) plan.maxEta = Number(eta);
  const count = clean.match(
    /(?:^|\border |\bfor |\badd )(one|two|three|four|\d+)\b(?!\s*min)/,
  )?.[1];
  if (count) plan.quantity = quantity(count);
  if (
    (count && (!plan.quantity || plan.quantity > 20)) ||
    (price && !plan.maxTotal) ||
    (eta && !plan.maxEta)
  )
    return null;
  if (
    !plan.dish &&
    !plan.cuisine &&
    !plan.restaurant &&
    !plan.maxTotal &&
    !plan.diet &&
    !plan.minSpice &&
    !plan.maxEta
  )
    return null;
  return plan;
}
export async function basicOrder(
  input: string,
  call: Parameters<typeof chooseMeal>[1],
) {
  const text = input.toLowerCase().trim();
  const edit = text.match(
    /^(?:make it|change quantity to) (one|two|three|four|\d+)[.!]?$/,
  );
  const track = text.match(/^(track|cancel)(?: order)? ([a-f0-9]{32})[.!]?$/);
  if (track) {
    const order = await call(track[1] + "_order", { order_id: track[2] });
    return {
      text: order.status
        ? "Order " +
          order.id +
          " is " +
          order.status.replaceAll("_", " ").toLowerCase() +
          "."
        : order.message,
    };
  }
  if (/^(no|stop|cancel|yes)[.!]?$/.test(text))
    return { text: "No order placed. Type “preview” to review your cart." };
  const cart = await call("view_cart", {});
  if (!cart.items)
    return { text: "I couldn't read the cart. Please sign in again." };
  if (edit) {
    if (cart.items.length !== 1)
      return { text: "Which single dish would you like to order?" };
    const updated = await call("update_cart_item", {
      dish_id: cart.items[0].id,
      quantity: quantity(edit[1]),
    });
    if (!updated.items)
      return { text: updated.message ?? "Choose a quantity from 1 to 20." };
  }
  if (/^clear cart[.!]?$/.test(text)) {
    for (const item of cart.items) {
      const result = await call("remove_from_cart", { dish_id: item.id });
      if (!result.items)
        return { text: "Please check the cart before trying again." };
    }
    return { text: "Your cart is empty." };
  }
  if (
    edit ||
    /^(preview|checkout|review|view cart|cart)( order| cart)?[.!]?$/.test(text)
  ) {
    if (!cart.items.length) return { text: "Your cart is empty. " + prompt };
    const preview = await call("preview_order", {});
    return preview.confirmation_id ? { preview } : { text: preview.message };
  }
  if (cart.items.length)
    return {
      text: "Your cart has items. Try “preview”, “make it two” for a single dish, or “clear cart” before choosing a new meal.",
    };
  const plan = interpretMeal(text);
  if (!plan)
    return {
      text: "For dietary restrictions, check your profile first. " + prompt,
    };
  return chooseMeal(plan, call);
}
