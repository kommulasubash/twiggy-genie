export function chatErrorMessage(error: unknown): string {
  if (/free-models-per-day/i.test(String(error))) {
    const cause = error as {
      responseHeaders?: Record<string, string>;
      lastError?: { responseHeaders?: Record<string, string> };
    };
    const raw = (cause?.responseHeaders ?? cause?.lastError?.responseHeaders)?.[
      "x-ratelimit-reset"
    ];
    const time = Number(raw);
    const reset = time < 1e12 ? time * 1000 : time;
    if (
      Number.isFinite(reset) &&
      reset > Date.now() &&
      reset < Date.now() + 2 * 86400000
    ) {
      const when = new Intl.DateTimeFormat("en-IN", {
        timeZone: "Asia/Kolkata",
        month: "short",
        day: "numeric",
        hour: "numeric",
        minute: "2-digit",
      }).format(reset);
      return (
        "Genie has reached its daily chat limit. Please try again after " +
        when +
        " India time."
      );
    }
    return "Genie has reached its daily chat limit. Please try again after the quota resets.";
  }
  return "Genie couldn't finish this request. Check your cart before trying again.";
}
