# Eval notes

The recorded run created fresh users for all 40 intents and attempted the first agent turn. All 40 stopped during provider setup because LLM_API_KEY was absent. No inference, ordering performance or price estimate was measured. Configure LLM_MODEL and the provider key, then rerun pnpm eval. The runner records each turn and exits nonzero on failure. Its text checks for clarification and refusal are heuristics and merit human review.

During setup, the seed test depended on a native SQLite library. The initial pnpm install skipped better-sqlite3's build because build permissions had been written in the package manifest and pnpm 11 ignored them. Moving the explicit allowBuilds settings into pnpm-workspace.yaml and reinstalling built the library. The seed test then passed against a real in-memory SQLite database.
