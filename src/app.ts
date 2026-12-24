import express from "express";
import { rateLimit } from "express-rate-limit";
import bcrypt from "bcryptjs";
import { z } from "zod";
import {
  bus,
  create,
  db,
  execute,
  fail,
  hash,
  prefs,
  profile,
  token,
  user,
  type Tool,
} from "./service.ts";
export const app = express();
app.use(
  rateLimit({
    windowMs: 60000,
    limit: Number(process.env.RATE_LIMIT_PER_MINUTE ?? 240),
  }),
  express.json({ limit: "32kb" }),
);
app.post("/api/eval/token", (req, res) =>
  res.json({ token: token(create(profile.parse(req.body)), "eval") }),
);
const credentials = z.object({
  email: z
    .string()
    .email()
    .max(254)
    .transform((s) => s.toLowerCase()),
  password: z.string().min(8).max(72),
});
app.post("/api/auth/signup", async (req, res) => {
  const { email, password, name, ...p } = credentials
    .extend({ ...profile.shape, name: z.string().max(100) })
    .strict()
    .parse(req.body);
  const encoded = await bcrypt.hash(password, 12);
  if (db.prepare("SELECT 1 FROM users WHERE email=?").get(email))
    fail("EMAIL_TAKEN");
  res.json({ token: token(create(p, email, encoded, name), "session") });
});
app.post("/api/auth/login", async (req, res) => {
  const a = credentials.strict().parse(req.body),
    u = db
      .prepare("SELECT id,password_hash FROM users WHERE email=?")
      .get(a.email) as any;
  if (!u || !(await bcrypt.compare(a.password, u.password_hash))) {
    res.sendStatus(401);
    return;
  }
  res.json({ token: token(u.id, "session") });
});
app.use((req, res, next) => {
  const t = req.get("authorization")?.match(/^Bearer ([a-f0-9]+)$/i)?.[1];
  const u =
    t &&
    (db
      .prepare("SELECT user_id FROM tokens WHERE token_hash=? AND expires_at>?")
      .get(hash(t), Date.now()) as any);
  if (!u) {
    res
      .status(401)
      .json({
        jsonrpc: "2.0",
        id: null,
        error: { code: -32001, message: "Bearer token required" },
      });
    return;
  }
  res.locals.uid = u.user_id;
  next();
});
app.get("/api/me", (_, res) => res.json(user(res.locals.uid)));
app.put("/api/me", (req, res) => {
  const p = prefs.strict().parse(req.body);
  db.transaction(() => {
    for (const [key, value] of Object.entries(p))
      db.prepare("UPDATE users SET " + key + "=? WHERE id=?").run(
        key === "allergens" ? JSON.stringify(value) : value,
        res.locals.uid,
      );
  })();
  res.json(user(res.locals.uid));
});
app.get("/api/me/usual", (_, res) => {
  const last = db
    .prepare(
      "SELECT restaurant_id,items FROM orders WHERE user_id=? AND status!='CANCELLED' ORDER BY created_at DESC LIMIT 1",
    )
    .get(res.locals.uid) as any;
  res.json({ usual: last ? { ...last, items: JSON.parse(last.items) } : null });
});
app.get("/api/restaurants", (req, res) => {
  const q = req.query;
  const args = Object.fromEntries(
    Object.entries({
      query: q.q,
      cuisine: q.cuisine,
      veg_only: q.veg === undefined ? undefined : q.veg === "true",
      max_price: q.maxPrice === undefined ? undefined : Number(q.maxPrice),
      min_rating: q.minRating === undefined ? undefined : Number(q.minRating),
      max_eta_minutes: q.maxEta === undefined ? undefined : Number(q.maxEta),
    }).filter(([, v]) => v !== undefined),
  );
  res.json(
    execute(
      res.locals.uid,
      "search_restaurants",
      args,
      "rest",
      q.city as string,
      q.openOnly !== "false",
    ),
  );
});
function route(
  method: "get" | "post" | "patch" | "delete",
  path: string,
  name: Tool,
  args: (r: express.Request) => unknown,
) {
  app[method]("/api/" + path, (r, s) =>
    s.json(execute(s.locals.uid, name, args(r), "rest")),
  );
}
route("get", "restaurants/:id/menu", "get_menu", (r) => ({
  restaurant_id: r.params.id,
  filters: { include_blocked: r.query.include_blocked === "true" },
}));
route("get", "cart", "view_cart", () => ({}));
route("post", "cart", "add_to_cart", (r) => r.body);
route("patch", "cart/:id", "update_cart_item", (r) => ({
  ...r.body,
  dish_id: r.params.id,
}));
route("delete", "cart/:id", "remove_from_cart", (r) => ({
  dish_id: r.params.id,
}));
route("post", "orders/preview", "preview_order", () => ({}));
route("post", "orders", "place_order", (r) => r.body);
route("get", "orders/:id", "track_order", (r) => ({ order_id: r.params.id }));
route("post", "orders/:id/cancel", "cancel_order", (r) => ({
  order_id: r.params.id,
}));
app.get("/api/orders/:id/stream", (r, s) => {
  const current = () =>
    execute(s.locals.uid, "track_order", { order_id: r.params.id });
  current();
  s.set({ "Content-Type": "text/event-stream", "Cache-Control": "no-cache" });
  s.flushHeaders();
  const send = () => {
    const o = current();
    s.write("data: " + JSON.stringify(o) + "\n\n");
    if (["CANCELLED", "DELIVERED"].includes(o.status)) s.end();
  };
  bus.on(r.params.id, send);
  s.on("close", () => bus.off(r.params.id, send));
  send();
});
export const errors: express.ErrorRequestHandler = (e, _r, s, _next) => {
  s.status(400).json({
    code: e instanceof z.ZodError ? "INVALID_INPUT" : (e.code ?? "BAD_REQUEST"),
    message: e.message,
    suggestions: [],
  });
};
