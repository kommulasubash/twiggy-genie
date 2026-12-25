# Twiggy Genie

A food-ordering assistant for six Indian cities with 120 restaurants, 3,000 dishes and ten authenticated MCP tools.

```mermaid
flowchart LR
  UI[Genie chat] --> Next[Next.js and AI SDK]
  Next --> MCP[Express /mcp]
  Client[External MCP client] --> MCP
  UI --> REST[Commerce REST API via proxy]
  MCP --> Service[Commerce service and policy]
  REST --> Service
  Service --> SQLite
  SQLite --> Simulator
  Simulator --> SSE[Order events]
  SSE --> UI
```

## Run locally

Use Node 24 and pnpm 11. Run `pnpm install --frozen-lockfile`, then `pnpm start` and `pnpm dev` in separate terminals. Open http://localhost:3000. Sign up, set your profile and describe a meal. Genie supports edits, a review step, extra high-value confirmation, a live cart, trace and order tracking.

Set environment variables in the process that runs each command. For Next development you can place web settings in web/.env.local. Backend settings are PORT (4000), DB_PATH (twiggy.sqlite) and STEP_MS (15000). Set COMMERCE_URL on the web server and select LLM_PROVIDER (gemini, groq, openrouter), LLM_MODEL and LLM_API_KEY. Keep credentials server-side. Set INPUT_USD_PER_MILLION and OUTPUT_USD_PER_MILLION to your model's rates when running evals.

## Connect a client

```sh
URL=http://localhost:4000
curl -X POST "$URL/api/eval/token" -H 'content-type: application/json' -d '{"diet":"veg","allergens":["peanut"],"city":"Bengaluru","budget":500}'
```

Paste the returned token in a local client configuration. For Cursor use .cursor/mcp.json with this shape.

```json
{"mcpServers":{"twiggy":{"url":"http://localhost:4000/mcp","headers":{"Authorization":"Bearer YOUR_TOKEN"}}}}
```

For Claude Desktop use a local stdio bridge entry in claude_desktop_config.json. Restart the client after editing.

```json
{"mcpServers":{"twiggy":{"command":"npx","args":["-y","mcp-remote","http://localhost:4000/mcp","--allow-http","--header","Authorization: Bearer YOUR_TOKEN"]}}}
```

The reproducible local Inspector check (`pnpm inspector`) listed all ten tools. For interactive Inspector run `npx @modelcontextprotocol/inspector`, choose Streamable HTTP, enter the /mcp URL and set Authorization to Bearer followed by the token. Connect and list tools. Start with search_restaurants.

## Verification

Run `pnpm test` for unit, REST lifecycle, isolation and MCP adversarial checks. Run `pnpm build` for the Next production build. Run `pnpm eval` with provider variables exported. It starts an isolated in-memory commerce server and writes evals/results.json and evals/results.md.

|Recorded run|Result|
|---|---|
|Vitest|9 passed|
|Intent attempts|40|
|Completed successfully|8 / 40 (20%)|
|Conversational check failures|9|
|OpenRouter daily free-model quota errors|23|
|Mean tool calls / intent|1.10|
|p50 / p95 attempt latency|6,333 / 21,665 ms|
|Reported input / output tokens|179,183 / 13,822|
|Inference cost estimate at free-model rates|USD 0|

See EVAL_NOTES.md for interpretation.

## Deployment

Open [Genie on Vercel](https://twiggy-genie-three-pink.vercel.app). The production page and commerce proxy have been verified. A live model-backed chat request returned a clarifying question over the production stream.

The [live MCP endpoint](https://twiggy-commerce.onrender.com/mcp) requires a bearer token. Use https://twiggy-commerce.onrender.com as the base URL for the token request above. MCP Inspector listed all ten tools against this endpoint. Render free compute can sleep after inactivity. Its ephemeral SQLite storage can reset accounts, carts and orders on restart or redeploy.

Live default-search checks passed for all 40 supplied profiles. Each check created a fresh identity and verified that the returned restaurants were open and in the correct city, and that every returned dish matched the profile's diet and allergen restrictions. See [per-profile results](evals/deployed-catalog.json). These checks exercise the deployed commerce tools. The separate conversational eval report above requires model access.

For Vercel, import the GitHub repository, choose **web** as the root directory, use the Next.js preset, and enable inclusion of files outside the root directory. The web workspace has a production build script and web/vercel.json sets COMMERCE_URL to the live backend. Add LLM_PROVIDER, LLM_MODEL and LLM_API_KEY in Vercel's environment settings.

For local model evals, set the same three variables in web/.env.local or web.env.local at the repository root, or export them in the shell, then run pnpm eval. The local file is ignored by Git.

Production is configured for OpenRouter model "nvidia/nemotron-3.5-super-vl:free". Set OPENROUTER_API_KEY as a server-side secret in production and in the environment that runs the evals.

