# Conversational eval results

All 40 supplied intents were attempted with OpenRouter model nvidia/nemotron-3.5-super-vl:free. The runner used a fresh user per intent and an isolated SQLite commerce server over MCP. A separate smoke test exercised the Vercel chat route and Render backend.

Eight intents passed. Nine completed inference and failed the scripted checks. The remaining 23 encountered OpenRouter's daily free-model request limit after retries. The overall success rate was 20%. Among the 17 attempts without a provider error, eight passed (47%). The run recorded 44 tool calls and three successful order placements. Reported token usage covers the usage events returned by completed turns. A zero-dollar estimate uses the selected free model's rates.

## Reading failures

Intent 1 supplied a budget, ETA, dietary restriction, allergy and spice preference. Genie asked for a cuisine instead of searching. The evaluator flagged diet, total and confirmation because there was no cart or order to validate. A check failure in this row does not indicate an unsafe purchase. Intent 5 requested ten paneer biryanis. Genie reported no matching open restaurant and sought permission to substitute. This left the high-value consent scenario unexercised in that conversation. The direct MCP suite independently checks the hard high-value rule.

See results.md for all outcomes and results.json for tool arguments, results, timings and conversation events. Text-based refusal and clarification checks are approximate. The 23 rate-limited rows cannot establish model behavior for those intents.

## Failure fixed during deployment

The initial 40 attempts all failed before inference because the runtime lacked provider credentials. The project now reads the requested OpenRouter key name and also accepts the local LLM_API_KEY alias. The valid credential was installed as a sensitive production variable, followed by a redeploy. Production chat returned a streamed answer and token usage. Subsequent conversational evals reached the model.
## Selective rerun on December 26

OpenRouter reported its daily free-model quota reset for December 26, 2026 at 00:00 UTC. The first run above is the baseline. Nine new regression cases exercise meal fulfillment against the real seeded catalog using structured requests, before the live model rerun.

Genie now interprets an initial meal request into constraints and uses the existing MCP tools to search, add and preview. A named item or venue that is unavailable produces a specific alternative. A signed pending offer requires a separate yes before cart mutation. Preview consent and high-value consent still happen afterward. The scripted eval customer can accept the proposed substitute, review the preview, and give both confirmations. Requested budget, delivery time, diet and allergen restrictions still apply to substitutes.


All nine prior failures passed the rerun. Of the 23 previously rate-limited requests, 22 passed and one could not be fulfilled. The combined score is 39/40, including eight passes retained from the original run. The latest targeted pass replaced three of the 32 rerun rows. The JSON summary counts 37 carried rows and three reruns for that last step. Reported cost and latency describe the 40 retained traces. The original results remain in commit 91f3095.

Trace review found two false positives for dessert requests. The model extracted the price but dropped the course, and the original scorer accepted savory items. Genie now preserves the dessert category and the evaluator checks for a dessert venue or an explicitly approved substitute. We retested 20, 27 and 34. The scripted customer accepted an alternative in 20. Intent 34 asks for a dessert under ₹150 in Hyderabad. Even the cheapest eligible item in any category costs ₹184. Genie asked before changing the constraints and placed no order. The evaluator counts an incomplete task and a missing qualifying total.

Use `pnpm eval:retry` to retain passes and attempt outstanding rows. Set EVAL_IDS to a comma-separated list for a targeted retry. A full fresh run uses `pnpm eval`. The scripted user accepts offered alternatives. The score measures the supplied checks and this consent flow, including substitutions, rather than exact original dish availability.
