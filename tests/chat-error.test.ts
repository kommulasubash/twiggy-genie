import { it, expect } from "vitest";
import { chatErrorMessage } from "../web/lib/chat-error";
it("shows the daily reset without leaking the upstream billing message", () => {
  const e = Object.assign(
    new Error(
      "Rate limit exceeded: free-models-per-day. Add credits at https://example.test",
    ),
    { responseHeaders: { "x-ratelimit-reset": String(Date.now() + 3600000) } },
  );
  expect(chatErrorMessage(e)).toMatch(/daily chat limit.*India time/);
  expect(chatErrorMessage(e)).not.toMatch(/credits|https|APICallError/);
});
it("does not invent a reset time or expose internal errors", () => {
  expect(chatErrorMessage(Error("free-models-per-day"))).toMatch(
    /after the quota resets/,
  );
  expect(chatErrorMessage(Error("secret internal detail"))).not.toContain(
    "secret",
  );
});
