// Stripe checkout, webhook and portal for the site's paid tiers.
import { json, currentUser } from "./auth.mjs";
import { recordEvent } from "./events.mjs";

// The tiers the pricing page sells: id → { usd, period }. Sales run only
// while public sales are allowed; a tier with no live price id answers
// payment_not_connected rather than charging something else.
// Keyed by the product id the pricing page links to. The contract's tier
// name (practice, batch, week) plus a period resolves to the same entries.
export const TIERS = {
  practice: { tier: "practice", usd: 3.99, period: "month", label: "Practice" },
  "practice-yearly": { tier: "practice", usd: 39.99, period: "year", label: "Practice, yearly" },
  batch: { tier: "batch", usd: 5.99, period: "month", label: "Batch" },
  "batch-yearly": { tier: "batch", usd: 59.99, period: "year", label: "Batch, yearly" },
  "pass-7day": { tier: "week", usd: 2.99, period: "once", label: "7-Day Pass" },
};
const CONTRACT_TIERS = { practice: ["practice", "practice-yearly"], batch: ["batch", "batch-yearly"], week: ["pass-7day"] };

// Limits per tier, from the pricing contract's table. "once" is the 7-day pass.
export function limitsFor(tierId) {
  const t = TIERS[tierId]?.tier || "free";
  if (t === "practice") return { files_per_batch: 10, enhanced_files_per_month: 60, loop_sessions_per_month: 0, speed_sessions_per_month: 0, period: TIERS[tierId].period };
  if (t === "batch") return { files_per_batch: 20, enhanced_files_per_month: 240, loop_sessions_per_month: 0, speed_sessions_per_month: 0, period: TIERS[tierId].period };
  if (t === "week") return { files_per_batch: 1, enhanced_files_per_pass: 20, loop_sessions_per_month: 0, speed_sessions_per_month: 0, period: "once" };
  return { files_per_batch: 1, enhanced_files_per_month: 0, loop_sessions_per_month: 0, speed_sessions_per_month: 0, period: "free" };
}

export function resolveProduct(url) {
  const q = url.searchParams;
  const plan = q.get("plan");
  if (plan && TIERS[plan]) return plan;
  const tier = q.get("tier");
  const period = q.get("period") || "month";
  const id = (CONTRACT_TIERS[tier] || []).find((p) => TIERS[p].period === (period === "year" ? "year" : period === "once" ? "once" : "month"));
  return id || null;
}

export function stripeKey(env) {
  const live = env.SHIPSITE_ENVIRONMENT === "production";
  const key = live ? env.PAYMENT_SECRET_KEY : env.PAYMENT_TEST_SECRET_KEY || env.PAYMENT_SECRET_KEY;
  return { key, mode: key && /^sk_live_|rk_live_/.test(key) ? "live" : "test" };
}

async function stripe(env, path, form) {
  const { key } = stripeKey(env);
  return fetch(`https://api.stripe.com/v1/${path}`, { method: "POST", headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/x-www-form-urlencoded" }, body: new URLSearchParams(form || {}) });
}

export async function payStatus(env) {
  const { key, mode } = stripeKey(env);
  return json({ keysBound: Boolean(key), mode });
}

export function publicPlan(env) {
  return env.PUBLIC_SALES_ALLOWED === "true" || env.SHIPSITE_PUBLIC_SALES === "true";
}

export async function payPlan(request, env) {
  const plans = Object.fromEntries(Object.keys(TIERS).map((id) => [id, { ...limitsFor(id), price: TIERS[id].usd }]));
  plans.free = limitsFor("free");
  const free = { plan: "free", tier: "free", limits: plans.free, renews_at: null, plans, selling: publicPlan(env) };
  const user = await currentUser(request, env);
  if (!user?.customerId) return json(free);
  const now = Math.floor(Date.now() / 1000);
  const sub = await env.DB.prepare("SELECT tier_id, status, current_period_end FROM subscriptions WHERE customer_id = ? AND status = 'active' ORDER BY updated_at DESC LIMIT 1").bind(user.customerId).first();
  if (!sub || !TIERS[sub.tier_id]) return json(free);
  if (sub.tier_id === "pass-7day") {
    const row = await env.DB.prepare("SELECT created_at FROM orders WHERE customer_id = ? AND tier_id = 'pass-7day' AND status = 'paid' ORDER BY created_at DESC LIMIT 1").bind(user.customerId).first();
    const end = (row?.created_at || 0) + 7 * 86400;
    if (!row || end < now) return json(free);
    return json({ plan: "week", tier: "week", product: sub.tier_id, limits: plans["pass-7day"], renews_at: null, ends_at: end, plans, selling: publicPlan(env) });
  }
  return json({ plan: TIERS[sub.tier_id].tier, tier: TIERS[sub.tier_id].tier, product: sub.tier_id, limits: plans[sub.tier_id], renews_at: sub.current_period_end || null, plans, selling: publicPlan(env) });
}

export async function payCheckout(request, env) {
  const { key } = stripeKey(env);
  const url = new URL(request.url);
  const tierId = resolveProduct(url);
  const tier = TIERS[tierId];
  if (!key) return json({ error: "payment_not_connected" }, 503);
  if (!publicPlan(env)) return json({ error: "sales_paused" }, 403);
  if (!tier) return json({ error: "unknown_plan" }, 400);
  const user = await currentUser(request, env);
  if (!user) return new Response(null, { status: 302, headers: { Location: `/signin/?returnTo=${encodeURIComponent(`/api/pay/checkout?plan=${tierId}`)}`, "Cache-Control": "no-store" } });
  const live = stripeKey(env).mode === "live";
  const priceId = (env.PRICE_IDS && JSON.parse(env.PRICE_IDS)[`${tierId}:${live ? "live" : "test"}`]) || null;
  const origin = request.url.split("/api/")[0];
  const params = {
    mode: tier.period === "once" ? "payment" : "subscription",
    success_url: `${origin}/api/pay/return?session_id={CHECKOUT_SESSION_ID}`,
    cancel_url: `${origin}/pricing/`,
    customer_email: user.email || undefined,
    client_reference_id: tierId,
    "metadata[shipsite_project_id]": env.SHIPSITE_PROJECT_ID || "",
    "metadata[shipsite_tier_id]": tierId,
    "metadata[shipsite_period]": tier.period,
    "subscription_data[metadata][shipsite_project_id]": env.SHIPSITE_PROJECT_ID || "",
    "subscription_data[metadata][shipsite_tier_id]": tierId,
  };
  if (priceId) params.price = priceId;
  else if (tier.period !== "once") {
    params["line_items[0][price_data][currency]"] = "usd";
    params["line_items[0][price_data][unit_amount]"] = String(Math.round(tier.usd * 100));
    params["line_items[0][price_data][recurring][interval]"] = tier.period;
    params["line_items[0][quantity]"] = "1";
  } else {
    params["line_items[0][price_data][currency]"] = "usd";
    params["line_items[0][price_data][unit_amount]"] = String(Math.round(tier.usd * 100));
    params["line_items[0][quantity]"] = "1";
  }
  const res = await stripe(env, "checkout/sessions", params);
  const body = await res.json();
  if (!body.url) return json({ error: "checkout_failed", detail: body.error?.message }, 502);
  await env.DB.prepare("INSERT INTO orders (id, customer_id, email, tier_id, period, amount_usd, status, provider_ref, created_at) VALUES (?, ?, ?, ?, ?, ?, 'pending', ?, ?)").bind(`ord_${Date.now()}`, body.customer || user.customerId || "", user.email || "", tierId, tier.period, tier.usd, body.id, Math.floor(Date.now() / 1000)).run();
  try {
    await recordEvent(env, {
      name: "checkout_started",
      path: "/api/pay/checkout",
      props: { plan_id: tierId, offer_id: priceId || null, session_id: body.id || null },
    });
  } catch { /* measurement never blocks checkout */ }
  const buyer = buyerId(request);
  return new Response(null, { status: 303, headers: { Location: body.url, "Cache-Control": "no-store", ...(buyer ? {} : { "Set-Cookie": `shipsite_buyer=${encodeURIComponent(body.customer || user.customerId || "")}; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=34560000` }) } });
}

/** The guest buyer's cookie: identifies the Stripe customer after a checkout. */
export function buyerId(request) {
  const m = /(?:^|;\s*)shipsite_buyer=([^;]*)/.exec(request.headers.get("Cookie") || "");
  try { return m ? decodeURIComponent(m[1]) : ""; } catch { return ""; }
}

export async function payReturn(request, env) {
  const user = await currentUser(request, env);
  const sid = new URL(request.url).searchParams.get("session_id");
  if (user && sid) {
    const res = await stripe(env, `checkout/sessions/${encodeURIComponent(sid)}`, {});
    const s = await res.json();
    if (s.id) await syncFromProvider(env, s.customer, s.metadata?.shipsite_tier_id || s.metadata?.tier_id, s.metadata?.shipsite_period || (s.mode === "subscription" ? "month" : "once"), s.subscription || s.id);
  }
  return new Response(null, { status: 303, headers: { Location: "/?paid=1", "Cache-Control": "no-store" } });
}

export async function syncFromProvider(env, customerId, tierId, period, ref) {
  if (!customerId || !tierId) return;
  const now = Math.floor(Date.now() / 1000);
  await env.DB.prepare("UPDATE subscriptions SET status = 'active', current_period_end = NULL, updated_at = ? WHERE customer_id = ? AND tier_id = ?").bind(now, customerId, tierId).run();
  const hit = await env.DB.prepare("SELECT id FROM subscriptions WHERE customer_id = ? AND tier_id = ?").bind(customerId, tierId).first();
  if (!hit) await env.DB.prepare("INSERT INTO subscriptions (id, customer_id, tier_id, period, status, provider_ref, updated_at) VALUES (?, ?, ?, ?, 'active', ?, ?)").bind(`sub_${now}_${customerId.slice(-6)}`, customerId, tierId, period, ref || null, now).run();
}

export async function payWebhook(request, env) {
  const { key } = stripeKey(env);
  const secret = env.PAYMENT_WEBHOOK_SECRET;
  if (!key || !secret) return json({ error: "payment_not_connected" }, 503);
  const sig = request.headers.get("stripe-signature");
  if (!sig) return json({ error: "invalid_signature" }, 400);
  const raw = await request.text();
  const valid = await verifyStripeSignature(raw, sig, secret);
  if (!valid) return json({ error: "invalid_signature" }, 400);
  const event = JSON.parse(raw);
  const d = event.data?.object || {};
  const tierId = d.metadata?.shipsite_tier_id || (d.metadata?.tier_id);
  if (event.type === "checkout.session.completed") {
    const tier = TIERS[tierId];
    await syncFromProvider(env, d.customer, tierId, d.mode === "subscription" ? "month" : "once", d.subscription || d.id);
    await env.DB.prepare("UPDATE orders SET status = 'paid' WHERE provider_ref = ?").bind(d.id).run();
    await env.DB.prepare("INSERT INTO orders (id, customer_id, email, tier_id, period, amount_usd, status, provider_ref, created_at) VALUES (?, ?, ?, ?, ?, ?, 'paid', ?, ?)").bind(`evt_${event.id}`, d.customer || "", d.customer_details?.email || "", tierId || "unknown", d.mode === "subscription" ? "month" : "once", (d.amount_total || 0) / 100, d.id, Math.floor(Date.now() / 1000)).run();
    void tier;
    try {
      await recordEvent(env, {
        name: "purchase",
        path: "/pricing/",
        props: {
          plan_id: tierId || d.metadata?.shipsite_tier_id || null,
          offer_id: d.metadata?.shipsite_offer_id || null,
          amount_usd: (d.amount_total || 0) / 100,
          session_id: d.id,
        },
      });
    } catch { /* measurement never blocks the webhook */ }
  } else if (event.type === "customer.subscription.deleted" || event.type === "customer.subscription.updated") {
    const status = event.type.endsWith("deleted") || d.status !== "active" ? "canceled" : "active";
    await env.DB.prepare("UPDATE subscriptions SET status = ?, current_period_end = ?, updated_at = ? WHERE provider_ref = ?").bind(status, d.current_period_end || null, Math.floor(Date.now() / 1000), d.id).run();
  } else if (event.type === "charge.refunded") {
    const pi = await fetch(`https://api.stripe.com/v1/payment_intents/${encodeURIComponent(d.payment_intent)}`, { headers: { Authorization: `Bearer ${key}` } }).then((r) => r.json());
    await env.DB.prepare("INSERT INTO orders (id, customer_id, email, tier_id, period, amount_usd, status, provider_ref, created_at) VALUES (?, ?, ?, ?, 'once', ?, 'refunded', ?, ?)").bind(`ref_${event.id}`, d.customer || "", pi.charges?.data?.[0]?.billing_details?.email || null, pi.metadata?.shipsite_tier_id || "unknown", -Math.abs((d.amount_refunded || 0) / 100), d.id, Math.floor(Date.now() / 1000)).run();
  }
  return json({ received: true });
}

async function verifyStripeSignature(raw, header, secret) {
  const [t, v1] = header.split(",").map((p) => p.split("=")[1]);
  const key = await crypto.subtle.importKey("raw", new TextEncoder().encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const mac = await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(`${t}.${raw}`));
  const got = new Uint8Array(mac).toHex();
  return got === v1 && Math.abs(Date.now() / 1000 - Number(t)) < 3600;
}

export async function payPortal(request, env) {
  const { key } = stripeKey(env);
  if (!key) return json({ error: "payment_not_connected" }, 503);
  const user = await currentUser(request, env);
  const customerId = user?.customerId || buyerId(request);
  if (!customerId) return json({ error: "no_subscription" }, 404);
  const origin = request.url.split("/api/")[0];
  const res = await stripe(env, "billing_portal/sessions", { customer: customerId, return_url: `${origin}/pricing/` });
  const body = await res.json();
  if (!body.url) return json({ error: "portal_failed" }, 502);
  return new Response(null, { status: 303, headers: { Location: body.url } });
}

export async function payRoute(request, env, url, p) {
  if (p === "/api/pay/status") return payStatus(env);
  if (p === "/api/pay/plan") return payPlan(request, env);
  if (p === "/api/pay/checkout") return payCheckout(request, env);
  if (p === "/api/pay/return") return payReturn(request, env);
  if (p === "/api/pay/webhook") return payWebhook(request, env);
  if (p === "/api/pay/portal") return payPortal(request, env);
  return json({ error: "not_found" }, 404);
}
