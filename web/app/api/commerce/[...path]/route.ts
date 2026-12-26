import { cookies } from "next/headers";
import { NextResponse } from "next/server";
export const maxDuration = 120;
export async function GET(
  req: Request,
  ctx: { params: Promise<{ path: string[] }> },
) {
  return proxy(req, ctx);
}
export const POST = GET,
  PUT = GET;
async function proxy(
  req: Request,
  ctx: { params: Promise<{ path: string[] }> },
) {
  const path = (await ctx.params).path.join("/"),
    jar = await cookies();
  if (
    !/^(auth\/(login|signup)|me|cart|orders\/[0-9a-f]{32}\/stream)$/.test(path)
  )
    return new Response(null, { status: 404 });
  const res = await fetch(
    (process.env.COMMERCE_URL ?? "http://127.0.0.1:4000") + "/api/" + path,
    {
      method: req.method,
      headers: {
        "content-type": "application/json",
        authorization: "Bearer " + (jar.get("session")?.value ?? ""),
      },
      body: req.method === "GET" ? undefined : await req.text(),
      signal: req.signal,
    },
  );
  if (path.startsWith("auth/") && res.ok) {
    const data = await res.json();
    const out = NextResponse.json({ ok: true });
    out.cookies.set("session", data.token, {
      httpOnly: true,
      sameSite: "strict",
      secure: process.env.NODE_ENV === "production",
      path: "/",
    });
    return out;
  }
  return new Response(res.body, {
    status: res.status,
    headers: {
      "content-type": res.headers.get("content-type") ?? "application/json",
      "cache-control": "no-store",
    },
  });
}

