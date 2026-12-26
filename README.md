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

Copy the web settings from [.env.example](.env.example) to web/.env.local. Fill in a model name and provider key. Keep PORT, DB_PATH and STEP_MS in the backend shell. Backend settings are PORT (4000), DB_PATH (twiggy.sqlite) and STEP_MS (15000). Set COMMERCE_URL on the web server and select LLM_PROVIDER (gemini, groq, openrouter), LLM_MODEL and LLM_API_KEY. Keep credentials server-side. Set INPUT_USD_PER_MILLION and OUTPUT_USD_PER_MILLION to your model's rates when running evals.

## Reviewer access and test logins

Open [Genie](https://twiggy-genie-three-pink.vercel.app) in a private window. Select **Create account** and use a unique test email, a password of at least eight characters and a synthetic profile. Email verification is unnecessary. Sign in with the same details from another private window to check session isolation. Use fictional addresses only. Orders are simulated.

For two ready-to-use logins, run the following in PowerShell after installing dependencies. The script creates a Bengaluru vegetarian account with a peanut allergy and a Delhi Jain account with a gluten allergy, verifies both logins, then prints their generated email addresses and passwords to your terminal. Keep the output private. Run it again if the free server has reset.

```powershell
$env:COMMERCE_URL = 'https://twiggy-commerce.onrender.com'
pnpm test-logins
```

For local accounts use http://127.0.0.1:4000 instead. The eval token endpoint below creates a separate bearer-only identity.

## Feature status

| Area | Status |
|---|---|
| Account access | Signup, login, address and dietary preferences are live. |
| Commerce | City search, menus, single-restaurant carts, checkout, cancellation and simulated delivery are implemented. |
| MCP | Ten tools are available over authenticated Streamable HTTP. |
| Genie | Structured initial selection, streamed chat, live cart, expandable tool calls, explicit confirmation, alternative approval, last-order context and order events are implemented. |
| Limitations | OpenRouter free requests have a daily quota. Render can sleep and lose local state. Voice and shared group orders are out of scope for this release. |

## API contract

Use the commerce origin for these paths. Send a bearer token after signup, login or eval-token creation.

| Method | Path |
|---|---|
| POST | `/api/auth/signup`, `/api/auth/login`, `/api/eval/token` |
| GET, PUT | `/api/me` |
| GET | `/api/me/usual`, `/api/restaurants`, `/api/restaurants/:id/menu` |
| GET, POST | `/api/cart` |
| PATCH, DELETE | `/api/cart/:id` (dish ID) |
| POST | `/api/orders/preview`, `/api/orders`, `/api/orders/:id/cancel` |
| GET | `/api/orders/:id`, `/api/orders/:id/stream` (SSE) |
| POST | `/mcp` (Streamable HTTP) |

Required tools are `search_restaurants`, `get_menu`, `add_to_cart`, `view_cart`, `preview_order`, `place_order`, `track_order` and `cancel_order`. The two additional tools are `update_cart_item` and `remove_from_cart`.

## AI usage log

| Stage | AI use | Validation |
|---|---|---|
| Development | OpenAI Codex implemented the TypeScript service, MCP adapter, Next.js interface, tests and docs from the supplied brief and dataset. | Vitest, production builds, MCP Inspector, private browser checks and deployed API checks. |
| Runtime | The Vercel AI SDK calls OpenRouter for request interpretation and multi-turn tool selection. The initial meal plan drives a deterministic search and preview sequence. | The shared service validates saved diet, allergens, availability, cart state and confirmations on the server. |
| Evaluation | Codex reviewed failed traces and implemented constraint handling and explicit substitute approval. Scripted customers accept offered substitutes and answer yes at review. | [Evaluation notes](EVAL_NOTES.md), [outcomes](evals/results.md) and [tool traces](evals/results.json). |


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
|Vitest|22 passed|
|Intent attempts|40|
|Completed successfully|39 / 40 (97.5%)|
|Conversational check failures|1|
|OpenRouter daily free-model quota errors|0|
|Mean tool calls / intent|4.10|
|p50 / p95 attempt latency|2,893 / 21,665 ms|
|Reported input / output tokens|112,987 / 12,016|
|Inference cost estimate at free-model rates|USD 0|

The combined report retains eight earlier passes and reruns 32 intents, including three additional dessert checks after a fix. Intent 34 remained incomplete because no eligible item fit the ₹150 ceiling in Hyderabad. See [evaluation notes](EVAL_NOTES.md) for the scoring rules and limitations.

## Deployment

Open [Genie on Vercel](https://twiggy-genie-three-pink.vercel.app). The production page and commerce proxy have been verified. A live model-backed chat request returned a clarifying question over the production stream.

The [live MCP endpoint](https://twiggy-commerce.onrender.com/mcp) requires a bearer token. Use https://twiggy-commerce.onrender.com as the base URL for the token request above. MCP Inspector listed all ten tools against this endpoint. Render free compute can sleep after inactivity. Its ephemeral SQLite storage can reset accounts, carts and orders on restart or redeploy.

Live default-search checks passed for all 40 supplied profiles. Each check created a fresh identity and verified that the returned restaurants were open and in the correct city, and that every returned dish matched the profile's diet and allergen restrictions. See [per-profile results](evals/deployed-catalog.json). These checks exercise the deployed commerce tools. The separate conversational eval report above requires model access.

For Vercel, import the GitHub repository, choose **web** as the root directory, use the Next.js preset, and enable inclusion of files outside the root directory. The web workspace has a production build script and web/vercel.json sets COMMERCE_URL to the live backend. Add LLM_PROVIDER, LLM_MODEL and LLM_API_KEY in Vercel's environment settings.

For local model evals, set the same three variables in web/.env.local or web.env.local at the repository root, or export them in the shell, then run pnpm eval. The local file is ignored by Git.

Production is configured for OpenRouter model "nvidia/nemotron-3.5-super-vl:free". Set OPENROUTER_API_KEY as a server-side secret in production and in the environment that runs the evals.


## Ordering during a model outage

Select **Basic ordering without AI** in chat to use the free rules-based path. Genie also switches to this mode if model access fails before a cart change or streamed reply. It recognizes common dishes, cuisines, quantities, Indian rupee budgets, ETA, spice and dietary filters. Try “spicy vegetarian dinner under ₹300 in 30 minutes, no peanuts”, “make it two”, “preview”, “clear cart” or “track” followed by the order ID. Reply “yes” only after reviewing the preview. Basic mode uses the same authenticated MCP tools, signed offers, extra high-value consent and order tracking. Complex edits and unrecognized exclusions may require a simpler request or a profile update. It still requires Vercel and Render to be reachable.

