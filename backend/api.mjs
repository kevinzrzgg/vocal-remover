import { authRoute } from "./auth.mjs";
import { payRoute } from "./pay.mjs";
import { contactRoute } from "./contact.mjs";
import { eventsRoute, countResultsThisWeek } from "./events.mjs";

const json = (body, status = 200, headers = {}) =>
  new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store", ...headers } });

export async function handleApi(request, env) {
  const url = new URL(request.url);
  const p = url.pathname;
  const ip = request.headers.get("cf-connecting-ip") || "local";
  const rl = async (key, max, windowSec) => {
    try {
      const bucket = Math.floor(Date.now() / 1000 / windowSec);
      if (env.RATE_LIMIT) {
        const k = `${key}:${ip}:${bucket}`;
        const n = Number((await env.RATE_LIMIT.get(k)) || 0) + 1;
        await env.RATE_LIMIT.put(k, String(n), { expirationTtl: windowSec * 2 });
        if (n > max) return json({ error: "rate_limited" }, 429, { "retry-after": String(windowSec) });
        return null;
      }
      if (!env.DB) return null;
      const k = `${key}:${ip}:${bucket}`;
      await env.DB.prepare("INSERT INTO rate_hits (k, n, created_at) VALUES (?, 1, ?) ON CONFLICT(k) DO UPDATE SET n = n + 1").bind(k, bucket).run();
      if (bucket % 60 === 0) await env.DB.prepare("DELETE FROM rate_hits WHERE created_at < ?").bind(bucket - 120).run();
      const row = await env.DB.prepare("SELECT n FROM rate_hits WHERE k = ?").bind(k).first();
      if (row && row.n > max) return json({ error: "rate_limited" }, 429, { "retry-after": String(windowSec) });
    } catch {}
    return null;
  };
  try {
    if (p.startsWith("/api/auth/")) {
      const limited = await rl("auth", 10, 60);
      if (limited) return limited;
      return authRoute(request, env, url, p);
    }
    if (p.startsWith("/api/pay/")) {
      if (p !== "/api/pay/webhook") {
        const limited = await rl("pay", 30, 60);
        if (limited) return limited;
      }
      return payRoute(request, env, url, p);
    }
    if (p === "/api/_site/events" && request.method === "POST") return eventsRoute(request, env);
    if (p === "/api/_site/results-week" && request.method === "GET") {
      const n = await countResultsThisWeek(env);
      return json({ results: n });
    }
    if (p === "/api/_site/contact") {
      const limited = await rl("contact", 5, 60);
      if (limited) return limited;
      return contactRoute(request, env);
    }
    return json({ error: "not_found" }, 404);
  } catch (err) {
    return json({ error: "server_error" }, 500);
  }
}
