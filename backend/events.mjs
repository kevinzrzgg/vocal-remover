/** Site analytics events: POST /api/_site/events accepts one or many events
 *  from the site's own pages (paywall shown, cta click, tool run) and keeps a
 *  minimal record in D1. Answers 204; never throws on bad input. */
export async function eventsRoute(request, env) {
  let body;
  try {
    body = await request.json();
  } catch {
    return new Response('{"error":"bad_request"}', { status: 400, headers: jsonHeaders() });
  }
  const list = Array.isArray(body) ? body : [body];
  const rows = [];
  for (const e of list.slice(0, 25)) {
    if (!e || typeof e !== "object" || typeof e.name !== "string" || !e.name) continue;
    rows.push({
      name: e.name.slice(0, 80),
      path: typeof e.path === "string" ? e.path.slice(0, 200) : null,
      props: e.props && typeof e.props === "object" ? JSON.stringify(e.props).slice(0, 1000) : null,
    });
  }
  if (rows.length === 0) {
    return new Response('{"error":"bad_request"}', { status: 400, headers: jsonHeaders() });
  }
  try {
    const stmts = rows.map((r) =>
      env.DB.prepare("INSERT INTO events (name, path, props, created_at) VALUES (?, ?, ?, ?)")
        .bind(r.name, r.path, r.props, new Date().toISOString())
    );
    await env.DB.batch(stmts);
  } catch {
    // Storage failure must not break the visitor's page: accept anyway.
  }
  return new Response(null, { status: 204 });
}

function jsonHeaders() {
  return { "content-type": "application/json", "cache-control": "no-store" };
}
