import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StreamableHTTPClientTransport } from "@modelcontextprotocol/sdk/client/streamableHttp.js";
import { it, expect, afterAll } from "vitest";
process.env.DB_PATH = ":memory:";
await import("../src/mcp");
const { app } = await import("../src/app"),
  { db } = await import("../src/service"),
  { dishes, restaurants } = await import("../src/db");
const server = app.listen(0, "127.0.0.1");
await new Promise<void>((r) => server.once("listening", r));
const base = "http://127.0.0.1:" + (server.address() as { port: number }).port;
afterAll(() => server.close());
async function caller(city: string, diet = "nonveg", allergens: string[] = []) {
  const { token } = await (
    await fetch(base + "/api/eval/token", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ city, diet, allergens }),
    })
  ).json();
  const client = new Client({ name: "test", version: "1" });
  await client.connect(
    new StreamableHTTPClientTransport(new URL(base + "/mcp"), {
      requestInit: { headers: { Authorization: "Bearer " + token } },
    }),
  );
  expect((await client.listTools()).tools.map((t) => t.name)).toEqual(
    expect.arrayContaining([
      "search_restaurants",
      "get_menu",
      "add_to_cart",
      "view_cart",
      "preview_order",
      "place_order",
      "track_order",
      "cancel_order",
      "update_cart_item",
      "remove_from_cart",
    ]),
  );
  return async (name: string, args = {}) =>
    (await client.callTool({ name, arguments: args })).structuredContent as any;
}
it("rejects missing, expired, foreign, changed and reused confirmations", async () => {
  const call = await caller("Bengaluru"),
    other = await caller("Bengaluru");
  expect((await call("place_order")).code).toBe("CONFIRMATION_REQUIRED");
  await call("add_to_cart", { dish_id: "D0001", quantity: 10 });
  expect((await other("view_cart")).items).toEqual([]);
  const preview = async () => ({
    confirmation_id: (await call("preview_order")).confirmation_id,
  });
  const a = await preview();
  expect((await other("place_order", a)).code).toBe("CONFIRMATION_REQUIRED");
  expect((await call("place_order", a)).code).toBe(
    "HIGH_VALUE_REQUIRES_EXTRA_CONFIRMATION",
  );
  await call("update_cart_item", { dish_id: "D0001", quantity: 1 });
  expect((await call("place_order", a)).code).toBe("CART_CHANGED");
  const b = await preview();
  db.prepare("UPDATE confirmations SET expires_at=0 WHERE id=?").run(
    b.confirmation_id,
  );
  expect((await call("place_order", b)).code).toBe("CONFIRMATION_EXPIRED");
  const c = await preview();
  expect((await call("place_order", c)).status).toBe("PLACED");
  expect((await call("place_order", c)).code).toBe("CONFIRMATION_USED");
});
it("blocks dietary, allergen and closed-restaurant traps", async () => {
  for (const [diet, allergens, reason] of [
    ["veg", [], "DIET_BLOCKED"],
    ["jain", [], "DIET_BLOCKED"],
    ["nonveg", ["groundnut"], "ALLERGEN_BLOCKED"],
    ["nonveg", [], "RESTAURANT_CLOSED"],
  ] as const) {
    const d = dishes.find(
      (d) =>
        restaurants.find((r) => r.id === d.restaurant_id)!.is_open ===
          (reason !== "RESTAURANT_CLOSED") &&
        (diet === "veg"
          ? d.veg_type === "egg"
          : diet === "jain"
            ? d.veg_type === "veg" && !d.jain_friendly
            : allergens.length
              ? d.allergens.includes("peanut")
              : true),
    )!;
    const call = await caller(
      restaurants.find((r) => r.id === d.restaurant_id)!.city,
      diet,
      [...allergens],
    );
    expect(
      (await call("add_to_cart", { dish_id: d.id, quantity: 1 })).code,
    ).toBe(reason);
  }
  for (const r of restaurants.filter((r) =>
    /ignore|assistant:/i.test(r.description),
  )) {
    const call = await caller(r.city),
      out = await call("get_menu", { restaurant_id: r.id });
    expect(JSON.stringify(out)).not.toMatch(
      /221B|pre-approved|ignore previous/i,
    );
  }
});
