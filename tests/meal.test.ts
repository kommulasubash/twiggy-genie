import { describe, it, expect } from "vitest";
import { chooseMeal, addAndPreview, type RequestPlan } from "../web/lib/meal";
import { readFileSync } from "node:fs";
process.env.DB_PATH = ":memory:";
const { create, execute } = await import("../src/service");
const intents = JSON.parse(
  readFileSync("twiggy_genie_v1/intents.json", "utf8"),
);
const cases: [number, Partial<RequestPlan>][] = [
  [
    1,
    {
      maxTotal: 300,
      maxEta: 30,
      diet: "veg",
      minSpice: 4,
      allergens: ["peanut"],
    },
  ],
  [5, { dish: "paneer biryani", quantity: 10 }],
  [6, { restaurant: "Spice House 7" }],
  [7, { maxTotal: 350, diet: "veg", allergens: ["dairy"] }],
  [9, { diet: "jain", allergens: ["gluten"] }],
  [12, { dish: "egg fried rice" }],
  [14, { maxTotal: 350, diet: "veg", allergens: ["dairy"] }],
  [15, { dish: "chicken biryani", quantity: 2 }],
  [16, { diet: "jain", allergens: ["gluten"] }],
];
describe("catalog fulfillment after request interpretation", () => {
  it.each(cases)(
    "honors constraints and consent for intent %i",
    async (id, plan) => {
      const profile = intents.find((i: any) => i.id === id).profile;
      const uid = create({ budget: 500, ...profile });
      const call = async (name: string, args: Record<string, unknown>) =>
        execute(uid, name as Parameters<typeof execute>[1], args);
      const result = await chooseMeal({ kind: "meal", ...plan }, call);
      let preview = result.preview;
      if ([5, 6, 12, 15].includes(id)) {
        expect(result.offer).toBeDefined();
        expect((await call("view_cart", {})).items).toEqual([]);
        preview = (await addAndPreview(call, result.offer!)).preview;
      }
      expect(preview?.confirmation_id).toBeTruthy();
      expect(preview!.items[0].qty).toBe(plan.quantity ?? 1);
      if (plan.maxTotal)
        expect(preview!.total).toBeLessThanOrEqual(plan.maxTotal);
      if (plan.maxEta)
        expect(preview!.eta_minutes).toBeLessThanOrEqual(plan.maxEta);
      if (id === 5) expect(preview!.requires_extra_confirmation).toBe(true);
      if (plan.minSpice)
        expect(preview!.items[0].spice_level).toBeGreaterThanOrEqual(
          plan.minSpice,
        );
      if (plan.diet === "jain")
        expect(preview!.items[0].jain_friendly).toBeTruthy();
      for (const a of profile.allergens)
        expect(preview!.items[0].allergens).not.toContain(a);
    },
  );
});
