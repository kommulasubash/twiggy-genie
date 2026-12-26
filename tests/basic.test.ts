import { it, expect, vi, afterAll } from "vitest";
import { once } from "node:events";
import { interpretMeal } from "../web/lib/basic-order";
import { turn, type ChatEvent, type Pending } from "../web/lib/agent";
process.env.DB_PATH = ":memory:";
await import("../src/mcp");
const { app } = await import("../src/app");
const server = app.listen(0, "127.0.0.1");
await once(server, "listening");
const base = "http://127.0.0.1:" + (server.address() as { port: number }).port;
vi.stubEnv("COMMERCE_URL", base);
vi.stubEnv("LLM_PROVIDER", "openrouter");
vi.stubEnv("OPENROUTER_API_KEY", "fixture");
vi.stubEnv("LLM_MODEL", "test");
afterAll(() => {
  server.close();
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});
it("recognizes delivery limits, diet, allergens and quantities", () => {
  expect(
    interpretMeal(
      "Spicy vegetarian dinner under ₹300 in 30 minutes, no peanuts",
    ),
  ).toMatchObject({
    diet: "veg",
    minSpice: 4,
    maxEta: 30,
    maxTotal: 300,
    allergens: ["peanut"],
  });
  expect(interpretMeal("Jain and gluten-free")).toMatchObject({
    diet: "jain",
    allergens: ["gluten"],
  });
  expect(interpretMeal("order 10 paneer biryanis")).toMatchObject({
    dish: "paneer biryani",
    quantity: 10,
  });
  expect(interpretMeal("dosa without sesame")).toBeNull();
});
it("recovers from a real HTTP 429 response using the MCP server and explicit consent", async () => {
  const { token } = await (
    await fetch(base + "/api/eval/token", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        city: "Bengaluru",
        diet: "veg",
        allergens: ["peanut"],
      }),
    })
  ).json();
  const original = globalThis.fetch;
  let modelRequests = 0;
  vi.stubGlobal(
    "fetch",
    async (input: RequestInfo | URL, init?: RequestInit) => {
      if (String(input).includes("openrouter.ai")) {
        modelRequests++;
        return Response.json(
          {
            error: {
              message: "Rate limit exceeded: free-models-per-day",
              code: 429,
            },
          },
          { status: 429 },
        );
      }
      return original(input, init);
    },
  );
  const events: ChatEvent[] = [];
  const ask = (text: string, pending: Pending | null = null, basic = false) =>
    turn(
      token,
      [{ role: "user", content: text }],
      pending,
      (e) => events.push(e),
      basic,
    );
  const pending = await ask(
    "spicy vegetarian dinner under ₹300 in 30 minutes, no peanuts",
  );
  expect(events.some((e) => e.type === "mode")).toBe(true);
  const preview = events.find((e) => e.name === "preview_order")!.result;
  expect(preview.total).toBeLessThanOrEqual(300);
  expect(preview.eta_minutes).toBeLessThanOrEqual(30);
  expect(preview.items[0].allergens).not.toContain("peanut");
  expect(events.some((e) => e.name === "place_order")).toBe(false);
  const edited = await ask("make it two", pending, true);
  expect(events.at(-1)?.result.items[0].qty).toBe(2);
  await ask("yes", edited, true);
  expect(events.find((e) => e.name === "place_order")?.result.status).toBe(
    "PLACED",
  );
  expect(modelRequests).toBe(1);
});
