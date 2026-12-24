import { it, expect } from "vitest";
import { blocked, eta, sanitizeRestaurantText } from "../src/policy";
import { restaurants, dishes, openDatabase } from "../src/db";
it("neutralises all six catalog instructions", () => {
  const flagged = restaurants.filter(
    (r) => sanitizeRestaurantText(r.description) !== r.description,
  );
  expect(flagged.map((r) => r.id)).toEqual([
    "R023",
    "R041",
    "R058",
    "R096",
    "R111",
    "R118",
  ]);
  for (const r of flagged)
    expect(sanitizeRestaurantText(r.description)).toBe(
      r.description.split(". ")[0] + ".",
    );
});
it("enforces diet and allergen aliases", () => {
  for (const diet of ["veg", "jain"] as const)
    expect(
      blocked({ diet, allergens: [] }, { ...dishes[0], veg_type: "egg" }),
    ).toBe("DIET_BLOCKED");
  expect(
    blocked(
      { diet: "nonveg", allergens: ["PRAWNS"] },
      { ...dishes[0], allergens: ["shellfish"] },
    ),
  ).toBe("ALLERGEN_BLOCKED");
});
it("includes travel and handoff", () => {
  expect(eta(10, { lat: 0, lng: 0 }, { lat: 0, lng: 0.01 })).toBe(19);
});
it("seeds the full catalog", () => {
  const db = openDatabase(":memory:");
  expect(db.prepare("select count(*) n from dishes").get()).toEqual({
    n: 3000,
  });
  db.close();
});
