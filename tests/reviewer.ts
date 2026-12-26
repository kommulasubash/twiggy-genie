import { randomUUID } from "node:crypto";
const base = process.env.COMMERCE_URL || "http://127.0.0.1:4000";
const origin = new URL(base);
if (
  origin.protocol !== "https:" &&
  !["localhost", "127.0.0.1"].includes(origin.hostname)
)
  throw Error("Use HTTPS for remote tests.");
for (const [diet, city, allergens] of [
  ["veg", "Bengaluru", ["peanut"]],
  ["jain", "Delhi", ["gluten"]],
] as const) {
  const credentials = {
    email: "review-" + randomUUID() + "@example.test",
    password: randomUUID(),
  };
  for (const action of ["signup", "login"]) {
    const response = await fetch(new URL("/api/auth/" + action, origin), {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(
        action === "signup"
          ? {
              ...credentials,
              name: "Reviewer",
              diet,
              city,
              allergens,
              budget: 500,
            }
          : credentials,
      ),
    });
    if (!response.ok || !(await response.json()).token)
      throw Error(
        action + " failed for " + diet + " (HTTP " + response.status + ")",
      );
  }
  console.log(city, diet, credentials.email, credentials.password);
}
