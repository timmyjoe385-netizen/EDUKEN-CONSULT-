import test from "node:test";
import assert from "node:assert/strict";
import worker from "../worker/index.js";

function analyticsDb(calls) {
  return {
    prepare(sql) {
      return {
        bind(...values) {
          return {
            async run() {
              calls.push({ sql, values });
              return { success: true };
            },
          };
        },
        async run() {
          calls.push({ sql, values: [] });
          return { success: true };
        },
      };
    },
  };
}

function request(body, headers = {}) {
  return new Request("https://eduken.example/api/analytics/events", {
    method: "POST",
    headers: {
      Origin: "https://eduken.example",
      "Content-Type": "application/json",
      ...headers,
    },
    body: JSON.stringify(body),
  });
}

test("analytics event endpoint rejects cross-origin and unsupported requests", async () => {
  const env = { ANALYTICS_DB: analyticsDb([]), ASSETS: { fetch: async () => new Response("asset") } };
  const wrongOrigin = await worker.fetch(request({ eventName: "page_view", sessionId: "session_123" }, { Origin: "https://attacker.example" }), env);
  assert.equal(wrongOrigin.status, 403);

  const unsupported = await worker.fetch(request({ eventName: "made_up", sessionId: "session_123" }), env);
  assert.equal(unsupported.status, 400);

  const invalidSession = await worker.fetch(request({ eventName: "page_view", sessionId: "x" }), env);
  assert.equal(invalidSession.status, 400);

  const get = await worker.fetch(new Request("https://eduken.example/api/analytics/events"), env);
  assert.equal(get.status, 405);
});

test("analytics event endpoint stores sanitized first-party event data", async () => {
  const calls = [];
  const env = { ANALYTICS_DB: analyticsDb(calls), ASSETS: { fetch: async () => new Response("asset") } };
  const response = await worker.fetch(request({
    eventName: "page_view",
    sessionId: "session_123",
    path: "/?access_token=secret",
    pageTitle: "  Admissions\u0000 page  ",
    referrerHost: "school.example",
    source: "direct",
    device: "mobile",
    browser: "Chrome",
    target: "apply-button",
  }), env);

  assert.equal(response.status, 204);
  assert.equal(response.headers.get("cache-control"), "no-store");
  const second = await worker.fetch(request({
    eventName: "page_view",
    sessionId: "session_456",
    path: "/admissions?access_token=secret",
    pageTitle: "Admissions",
  }), env);
  assert.equal(second.status, 204);
  const third = await worker.fetch(request({
    eventName: "page_view",
    sessionId: "session_789",
    path: "/#opportunities?access_token=secret",
    pageTitle: "Opportunities",
  }), env);
  assert.equal(third.status, 204);

  const inserts = calls.filter(call => call.sql.startsWith("INSERT INTO analytics_events"));
  assert.equal(inserts.length, 3);
  const insert = inserts[0];
  assert.ok(insert, "A valid event should be inserted.");
  assert.equal(insert.values[0], "page_view");
  assert.equal(insert.values[1], "session_123");
  assert.equal(insert.values[2], "/", "Query strings and credentials must not be retained in paths.");
  assert.equal(insert.values[3], "Admissions  page");
  assert.equal(insert.values[8], "mobile");
  assert.equal(insert.values[9], "Chrome");
  assert.equal(insert.values[12], "apply-button");
  assert.equal(inserts[1].values[2], "/admissions", "Known page paths should be preserved without query strings.");
  assert.equal(inserts[2].values[2], "/#opportunities", "Known SPA sections should be preserved without query strings.");
});

test("analytics event endpoint rejects oversized payloads and missing storage", async () => {
  const env = { ANALYTICS_DB: analyticsDb([]), ASSETS: { fetch: async () => new Response("asset") } };
  const oversized = await worker.fetch(new Request("https://eduken.example/api/analytics/events", {
    method: "POST",
    headers: { Origin: "https://eduken.example", "Content-Type": "application/json" },
    body: JSON.stringify({ eventName: "page_view", sessionId: "session_123", padding: "x".repeat(5000) }),
  }), env);
  assert.equal(oversized.status, 413);

  const missingDb = await worker.fetch(request({ eventName: "page_view", sessionId: "session_123" }), { ASSETS: env.ASSETS });
  assert.equal(missingDb.status, 503);
});

test("analytics summary validates preview administrators against the preview Supabase project", async () => {
  const originalFetch = globalThis.fetch;
  let authRequest;
  globalThis.fetch = async (url, init) => {
    authRequest = { url: String(url), headers: new Headers(init?.headers) };
    return new Response(JSON.stringify({ email: "timmyjoe385@gmail.com" }), {
      status: 200,
      headers: { "Content-Type": "application/json" },
    });
  };
  const env = {
    SUPABASE_AUTH_URL: "https://wpktzogarfqrgkirzdpy.supabase.co",
    SUPABASE_PUBLISHABLE_KEY: "sb_publishable_preview_test",
    ANALYTICS_DB: {
      prepare(sql) {
        return {
          bind() { return this; },
          async first() {
            return sql.includes("AS online")
              ? { online: 1 }
              : { events: 3, visitors: 2, pageViews: 2, clicks: 1, aiQueries: 0, consultationSubmissions: 0 };
          },
          async all() { return { results: [] }; },
        };
      },
    },
    ASSETS: { fetch: async () => new Response("asset") },
  };

  try {
    const unauthenticated = await worker.fetch(new Request("https://preview.eduken.example/api/analytics/summary"), env);
    assert.equal(unauthenticated.status, 403, "Analytics summary must reject callers without a bearer token.");

    const response = await worker.fetch(new Request("https://preview.eduken.example/api/analytics/summary?days=30", {
      headers: { Authorization: "Bearer preview-session-token" },
    }), env);
    assert.equal(response.status, 200);
    const payload = await response.json();
    assert.equal(payload.totals.events, 3);
    assert.equal(payload.onlineNow, 1);
    assert.match(payload.privacy, /No IP addresses, names, email addresses/);
    assert.equal(authRequest.url, "https://wpktzogarfqrgkirzdpy.supabase.co/auth/v1/user");
    assert.equal(authRequest.headers.get("apikey"), "sb_publishable_preview_test");
    assert.equal(authRequest.headers.get("authorization"), "Bearer preview-session-token");
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test("analytics summary rejects a signed-in non-admin", async () => {
  const originalFetch = globalThis.fetch;
  globalThis.fetch = async () => new Response(JSON.stringify({ email: "student@example.com" }), {
    status: 200,
    headers: { "Content-Type": "application/json" },
  });
  const env = {
    SUPABASE_AUTH_URL: "https://wpktzogarfqrgkirzdpy.supabase.co",
    SUPABASE_PUBLISHABLE_KEY: "sb_publishable_preview_test",
    ANALYTICS_DB: { prepare() { throw new Error("Non-admin must be rejected before analytics queries."); } },
    ASSETS: { fetch: async () => new Response("asset") },
  };
  try {
    const response = await worker.fetch(new Request("https://preview.eduken.example/api/analytics/summary", {
      headers: { Authorization: "Bearer student-session-token" },
    }), env);
    assert.equal(response.status, 403);
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test("AI assistant route rejects invalid input without invoking external services", async () => {
  const env = { ASSETS: { fetch: async () => new Response("asset") } };
  const get = await worker.fetch(new Request("https://eduken.example/api/ai-assistant"), env);
  assert.equal(get.status, 405);

  const preflight = await worker.fetch(new Request("https://eduken.example/api/ai-assistant", { method: "OPTIONS" }), env);
  assert.equal(preflight.status, 200);
  assert.equal(preflight.headers.get("access-control-allow-methods"), "POST, OPTIONS");

  const empty = await worker.fetch(new Request("https://eduken.example/api/ai-assistant", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ question: "   " }),
  }), env);
  assert.equal(empty.status, 400);
  assert.deepEqual(await empty.json(), { error: "Please enter a question." });
});
