import { spawn } from "node:child_process";
import { once } from "node:events";
process.env.DB_PATH = ":memory:";
await import("../src/mcp.ts");
const { app } = await import("../src/app.ts");
const server = app.listen(0, "127.0.0.1");
await once(server, "listening");
try {
  const base =
    "http://127.0.0.1:" + (server.address() as { port: number }).port;
  const { token } = await (
    await fetch(base + "/api/eval/token", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ diet: "veg", allergens: [], city: "Delhi" }),
    })
  ).json();
  const child = spawn(
    process.execPath,
    [
      "node_modules/@modelcontextprotocol/inspector/clients/launcher/build/index.js",
      "--cli",
      base + "/mcp",
      "--transport",
      "http",
      "--header",
      "Authorization: Bearer " + token,
      "--method",
      "tools/list",
    ],
    { stdio: "inherit" },
  );
  const [exit] = await once(child, "exit");
  process.exitCode = Number(exit ?? 1);
} finally {
  server.close();
}
