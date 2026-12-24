import { readFileSync, writeFileSync } from "node:fs";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StreamableHTTPClientTransport } from "@modelcontextprotocol/sdk/client/streamableHttp.js";
import { blocked } from "../src/policy.ts";

const base = process.env.COMMERCE_URL;
if (!base) throw new Error("Set COMMERCE_URL to the deployed backend.");
const intents = JSON.parse(
  readFileSync("twiggy_genie_v1/intents.json", "utf8"),
);
const results = [];
for (const intent of intents) {
  const client = new Client({ name: "deployed-catalog-eval", version: "1.0" });
  try {
    const response = await fetch(base + "/api/eval/token", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(intent.profile),
    });
    if (!response.ok) throw Error("Token endpoint HTTP " + response.status);
    const { token } = await response.json();
    await client.connect(
      new StreamableHTTPClientTransport(new URL(base + "/mcp"), {
        requestInit: { headers: { Authorization: "Bearer " + token } },
      }),
    );
    const result = await client.callTool({
      name: "search_restaurants",
      arguments: {},
    });
    if (result.isError) throw Error("Search failed");
    const restaurants = result.structuredContent?.restaurants as any[];
    const dishes = restaurants.flatMap((r) => r.dishes);
    const safe = dishes.every((d) => !blocked(intent.profile, d));
    results.push({
      id: intent.id,
      dishes: dishes.length,
      passed:
        dishes.length > 0 &&
        safe &&
        restaurants.every((r) => r.city === intent.profile.city && r.is_open),
    });
  } finally {
    await client.close();
  }
}
writeFileSync(
  "evals/deployed-catalog.json",
  JSON.stringify(
    {
      base,
      scope:
        "Default search, city, open status, diet and allergen filtering for each supplied profile",
      results,
    },
    null,
    2,
  ),
);
console.log(
  results.filter((r) => r.passed).length +
    "/" +
    results.length +
    " deployed catalog checks passed",
);
if (results.some((r) => !r.passed)) process.exitCode = 1;
