import { chatErrorMessage } from "../../../lib/chat-error";
import { createHmac } from "node:crypto";
import { cookies } from "next/headers";
import { backend, turn, type Pending } from "../../../lib/agent";
export const maxDuration = 120;
export async function POST(req: Request) {
  const jar = await cookies(),
    token = jar.get("session")?.value;
  if (!token) return new Response("Login required", { status: 401 });
  const { messages, pending, basicMode } = await req.json();
  if (
    !Array.isArray(messages) ||
    messages.length > 100 ||
    JSON.stringify(messages).length > 50000
  )
    return new Response("Conversation too long", { status: 400 });
  const sign = (p: Pending) =>
    createHmac("sha256", token).update(JSON.stringify(p)).digest("hex");
  const verified =
    pending?.state && sign(pending.state) === pending.signature
      ? pending.state
      : null;
  const usual = await fetch(backend() + "/api/me/usual", {
    headers: { authorization: "Bearer " + token },
  }).then((r) => r.json());
  return new Response(
    new ReadableStream({
      async start(controller) {
        const send = (e: unknown) =>
          controller.enqueue(
            new TextEncoder().encode(JSON.stringify(e) + "\n"),
          );
        try {
          const next = await turn(
            token,
            [
              {
                role: "assistant",
                content: "Previous order data: " + JSON.stringify(usual),
              },
              ...messages,
            ],
            verified,
            send,
            basicMode === true,
          );
          send({
            type: "pending",
            value: next ? { state: next, signature: sign(next) } : null,
          });
        } catch (e) {
          send({ type: "error", text: chatErrorMessage(e) });
        } finally {
          controller.close();
        }
      },
    }),
    { headers: { "content-type": "application/x-ndjson" } },
  );
}
