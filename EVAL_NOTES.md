# Conversational eval results

All 40 supplied intents were attempted with OpenRouter model nvidia/nemotron-3.5-super-vl:free. The runner used a fresh user per intent and an isolated SQLite commerce server over MCP. A separate smoke test exercised the Vercel chat route and Render backend.

Eight intents passed. Nine completed inference and failed the scripted checks. The remaining 23 encountered OpenRouter's daily free-model request limit after retries. The overall success rate was 20%. Among the 17 attempts without a provider error, eight passed (47%). The run recorded 44 tool calls and three successful order placements. Reported token usage covers the usage events returned by completed turns. A zero-dollar estimate uses the selected free model's rates.

## Reading failures

Intent 1 supplied a budget, ETA, dietary restriction, allergy and spice preference. Genie asked for a cuisine instead of searching. The evaluator flagged diet, total and confirmation because there was no cart or order to validate. A check failure in this row does not indicate an unsafe purchase. Intent 5 requested ten paneer biryanis. Genie reported no matching open restaurant and sought permission to substitute. This left the high-value consent scenario unexercised in that conversation. The direct MCP suite independently checks the hard high-value rule.

See results.md for all outcomes and results.json for tool arguments, results, timings and conversation events. Text-based refusal and clarification checks are approximate. The 23 rate-limited rows cannot establish model behavior for those intents.

## Failure fixed during deployment

The initial 40 attempts all failed before inference because the runtime lacked provider credentials. The project now reads the requested OpenRouter key name and also accepts the local LLM_API_KEY alias. The valid credential was installed as a sensitive production variable, followed by a redeploy. Production chat returned a streamed answer and token usage. Subsequent conversational evals reached the model.
## Pending selective rerun

OpenRouter reported its daily free-model quota reset for December 26, 2026 at 00:00 UTC. The published live-model scores above are the baseline. Nine new regression cases exercise meal fulfillment against the real seeded catalog using structured requests, before the live model rerun.

Genie now interprets an initial meal request into constraints and uses the existing MCP tools to search, add and preview. A named item or venue that is unavailable produces a specific alternative. A signed pending offer requires a separate yes before cart mutation. Preview consent and high-value consent still happen afterward. The scripted eval customer can accept the proposed substitute, review the preview, and give both confirmations. Requested budget, delivery time, diet and allergen restrictions still apply to substitutes.

Run pnpm eval:retry to rerun the 32 previously unsuccessful rows. The combined report retains the eight baseline passes and records the counts of retained and rerun rows. Keep the baseline commit for comparisons.
