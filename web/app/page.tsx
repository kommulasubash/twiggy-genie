"use client";
import { useEffect, useRef, useState } from "react";
type Msg = { role: "user" | "assistant"; content: string };
const url = "/api/commerce/";
export default function Genie() {
  const [user, U] = useState<any>(null),
    [screen, S] = useState("login"),
    [error, E] = useState(""),
    [busy, B] = useState(false),
    [messages, M] = useState<Msg[]>([]),
    [trace, T] = useState<any[]>([]),
    [cart, C] = useState<any[]>([]),
    [pending, P] = useState<any>(null),
    [input, I] = useState("");
  const source = useRef<EventSource | null>(null);
  async function cartRefresh() {
    const r = await fetch(url + "cart");
    if (r.ok) C((await r.json()).items);
  }
  async function load() {
    const r = await fetch(url + "me");
    if (r.ok) {
      U(await r.json());
      S("chat");
      await cartRefresh();
    }
  }
  useEffect(() => {
    void load();
    return () => source.current?.close();
  }, []);
  async function account(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    E("");
    const data: any = Object.fromEntries(new FormData(e.currentTarget));
    if ("allergens" in data)
      data.allergens = data.allergens
        .split(",")
        .map((s: string) => s.trim().toLowerCase())
        .filter(Boolean);
    for (const k of ["lat", "lng"]) if (k in data) data[k] = Number(data[k]);
    if ("budget" in data) data.budget = Number(data.budget);
    try {
      const r = await fetch(
        url + (screen === "profile" ? "me" : "auth/" + screen),
        {
          method: screen === "profile" ? "PUT" : "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify(data),
        },
      );
      if (!r.ok) throw Error(await r.text());
      await load();
    } catch (e) {
      E(String(e));
    }
  }
  async function chat(e: React.FormEvent) {
    e.preventDefault();
    if (!input.trim() || busy) return;
    B(true);
    E("");
    const history: Msg[] = [...messages, { role: "user", content: input }];
    I("");
    M(history);
    let reply = "";
    try {
      const r = await fetch("/api/chat", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ messages: history, pending }),
      });
      P(null);
      if (!r.ok) throw Error(await r.text());
      const reader = r.body!.pipeThrough(new TextDecoderStream()).getReader();
      let buffer = "";
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        buffer += value;
        const lines = buffer.split("\n");
        buffer = lines.pop()!;
        for (const line of lines) {
          const ev = JSON.parse(line);
          if (ev.type === "error") throw Error(ev.text);
          if (ev.type === "pending") P(ev.value);
          if (ev.type === "text") reply += ev.text;
          if (ev.type === "tool") {
            T((t) => [...t, ev]);
            const d = ev.result;
            if (ev.name.includes("cart") || ev.name === "place_order")
              await cartRefresh();
            if (ev.name === "preview_order" && d.confirmation_id)
              reply +=
                "\n" +
                d.items.map((i: any) => i.qty + " × " + i.name).join(", ") +
                "\n₹" +
                d.total +
                " · " +
                d.eta_minutes +
                " min · " +
                d.address +
                "\n" +
                (d.warnings.length ? "Over your usual budget. " : "") +
                "Reply yes to confirm.";
            if (ev.name === "place_order" && d.id) {
              source.current?.close();
              const stream = new EventSource(
                url + "orders/" + d.id + "/stream",
              );
              source.current = stream;
              stream.onmessage = (e) => {
                const o = JSON.parse(e.data);
                T((t) => [...t, { name: "Order " + o.status, result: o }]);
                if (["DELIVERED", "CANCELLED"].includes(o.status))
                  stream.close();
              };
            }
          }
          M([...history, { role: "assistant", content: reply }]);
        }
      }
    } catch (e) {
      E(String(e));
    } finally {
      B(false);
    }
  }
  return (
    <main>
      <header>
        <h1>Twiggy Genie</h1>
        <nav>
          {(user ? ["chat", "profile"] : ["login", "signup"]).map((v) => (
            <button key={v} onClick={() => S(v)}>
              {v}
            </button>
          ))}
        </nav>
      </header>
      {error && <p role="alert">{error}</p>}
      {screen === "chat" ? (
        <div className="row">
          <section>
            <h2>What sounds good?</h2>
            {messages.map((m, i) => (
              <article key={i}>
                <b>{m.role === "user" ? "You" : "Genie"}</b>
                <p>{m.content}</p>
              </article>
            ))}
            {trace.map((t, i) => (
              <details key={i}>
                <summary>
                  {t.name} {t.latency != null && t.latency + " ms"}
                </summary>
                <pre>
                  {JSON.stringify(
                    { arguments: t.args, result: t.result },
                    null,
                    2,
                  )}
                </pre>
              </details>
            ))}
            <form onSubmit={chat}>
              <input
                aria-label="Message Genie"
                value={input}
                onChange={(e) => I(e.target.value)}
                placeholder="Spicy vegetarian dinner under ₹300"
              />
              <button disabled={busy}>{busy ? "Working…" : "Send"}</button>
            </form>
          </section>
          <aside>
            <h2>Your cart</h2>
            {cart.length
              ? cart.map((i) => (
                  <p key={i.id}>
                    {i.qty} × {i.name} · ₹{i.qty * i.price}
                  </p>
                ))
              : "Your cart is empty."}
          </aside>
        </div>
      ) : (
        <>
          <h2>
            {screen === "profile"
              ? "Delivery profile"
              : screen === "login"
                ? "Welcome back"
                : "Create your account"}
          </h2>
          <form key={screen} onSubmit={account}>
            {(screen === "login"
              ? ["email", "password"]
              : screen === "signup"
                ? ["name", "email", "password"]
                : ["address_text", "lat", "lng"]
            ).map((k) => (
              <label key={k}>
                {k}
                <input
                  required
                  name={k}
                  type={
                    k === "password"
                      ? "password"
                      : k === "email"
                        ? "email"
                        : "text"
                  }
                  defaultValue={user?.[k]}
                />
              </label>
            ))}
            {screen !== "login" && (
              <>
                {Object.entries({
                  city: [
                    "Bengaluru",
                    "Mumbai",
                    "Delhi",
                    "Hyderabad",
                    "Pune",
                    "Chennai",
                  ],
                  diet: ["veg", "jain", "eggetarian", "nonveg"],
                }).map(([k, options]) => (
                  <label key={k}>
                    {k}
                    <select name={k} defaultValue={user?.[k]}>
                      {options.map((o) => (
                        <option key={o}>{o}</option>
                      ))}
                    </select>
                  </label>
                ))}
                <label>
                  Allergens, comma separated
                  <input
                    name="allergens"
                    defaultValue={user?.allergens.join(", ")}
                  />
                </label>
                <label>
                  Budget in rupees
                  <input
                    type="number"
                    name="budget"
                    defaultValue={user?.budget ?? 500}
                  />
                </label>
              </>
            )}
            <button>
              {screen === "profile" ? "Save profile" : "Continue"}
            </button>
          </form>
        </>
      )}
    </main>
  );
}
