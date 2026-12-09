import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const source = readFileSync("supabase/functions/eduken-api/index.ts", "utf8");
const app = readFileSync("src/App.tsx", "utf8");
const migration = readFileSync("supabase/migrations/20261020170000_student_service_deliverables.sql", "utf8");

test("payment verification retries never downgrade In Progress or Completed service requests", () => {
  const updates = [...source.matchAll(/db\.from\("service_requests"\)\.update\(\{ status: "Paid" \}\)([\\s\\S]*?);/g)];
  assert.ok(updates.length >= 1, "payment confirmation and recovery paths must update linked requests");
  for (const [, filters] of updates) {
    assert.match(filters, /\.not\("status", "in", '\("In Progress","Completed"\)'\)/);
  }
});

test("student and admin service request records include payment state separately from fulfilment status", () => {
  const studentStart = source.indexOf('if (path === "/api/user/service-requests" && req.method === "GET")');
  const studentEnd = source.indexOf('if (path === "/api/service-deliverables" && req.method === "GET")', studentStart);
  const studentRoute = source.slice(studentStart, studentEnd);
  assert.match(studentRoute, /payments\(status,amount,currency,paid_at,payment_reference,payment_provider\)/);

  const adminStart = source.indexOf('const adminRequests = path.match');
  const adminEnd = source.indexOf('if (path === "/api/admin/session"', adminStart);
  const adminRoute = source.slice(adminStart, adminEnd);
  assert.match(adminRoute, /payments\(status,amount,currency,paid_at,payment_reference,payment_provider\)/);
  assert.match(adminRoute, /\.eq\("service_request_id", id\)\.eq\("status", "Paid"\)/);
  assert.match(adminRoute, /paymentConfirmed && !\["In Progress", "Completed"\]\.includes\(b\.status\)/);
  assert.match(adminRoute, /\.eq\("status", existing\.status\)/);
  assert.match(adminRoute, /existing\.status === "Completed"/);

  assert.match(app, /Fulfilment status for/);
  assert.match(app, /Payment: .*Not paid/s);
});

test("student service request history requires authentication and returns only the caller's own requests", () => {
  const start = source.indexOf('if (path === "/api/user/service-requests" && req.method === "GET")');
  const end = source.indexOf('if (path === "/api/service-deliverables" && req.method === "GET")', start);
  assert.ok(start >= 0 && end > start, "student service request history route must exist");
  const route = source.slice(start, end);
  assert.match(route, /await requireGoogleUser\(req\)/);
  assert.match(route, /from\("service_requests"\)/);
  assert.match(route, /\.eq\("user_id", user\.id\)/);
  assert.match(route, /\.order\("created_at", \{ ascending: false \}\)/);
  assert.match(route, /\.limit\(100\)/);
});

test("student deliverables listing requires authentication and restricts rows to published files owned by the caller", () => {
  const start = source.indexOf('if (path === "/api/service-deliverables" && req.method === "GET")');
  const end = source.indexOf('if (path.startsWith("/api/service-deliverables/")', start);
  assert.ok(start >= 0 && end > start, "student listing route must exist");
  const route = source.slice(start, end);
  assert.match(route, /await requireGoogleUser\(req\)/);
  assert.match(route, /\.eq\("user_id", user\.id\)/);
  assert.match(route, /\.not\("published_at", "is", null\)/);
});

test("download route scopes lookup by user and published state and creates a short-lived signed URL", () => {
  const start = source.indexOf('if (path.startsWith("/api/service-deliverables/")');
  const end = source.indexOf("const adminRequests = path.match(", start);
  assert.ok(start >= 0 && end > start, "student download route must exist");
  const route = source.slice(start, end);
  assert.match(route, /await requireGoogleUser\(req\)/);
  assert.match(route, /\.eq\("user_id", user\.id\)/);
  assert.match(route, /\.not\("published_at", "is", null\)/);
  assert.match(route, /createSignedUrl\(item\.storage_path, 60/);
});

test("admin upload endpoints require admin authorization and enforce request/payment/file checks", () => {
  const start = source.indexOf('if (path === "/api/admin/service-deliverables/upload-url" && req.method === "POST")');
  const end = source.indexOf('if (path === "/api/service-deliverables" && req.method === "GET")', start);
  assert.ok(start >= 0 && end > start, "admin deliverable endpoints must exist");
  const route = source.slice(start, end);
  assert.match(route, /await requireAdmin\(req\)/);
  assert.match(route, /createSignedUploadUrl/);
  assert.match(route, /signedUpload\.signedUrl/);
  assert.match(route, /signedUpload\.token/);
  assert.match(route, /fileSizeBytes/);
  assert.match(route, /15728640|15 \* 1024 \* 1024/);
  assert.match(route, /actualSize !== size/);
  assert.match(route, /payment|Paid|In Progress|Completed/i);
  assert.equal((route.match(/from\(["']payments["']\)/g) || []).length, 2, "both upload preparation and publication must query confirmed payments");
  assert.equal((route.match(/eq\(["']service_request_id["'], request\.id\)/g) || []).length, 2, "payment must match the exact service request");
  assert.equal((route.match(/eq\(["']status["'], ["']Paid["']\)/g) || []).length, 2, "payment status must be confirmed as Paid");
});

test("browser uploads directly to the token-bearing signed URL with PUT and only registers metadata after upload succeeds", () => {
  const start = app.indexOf("const uploadServiceDeliverable = async");
  const end = app.indexOf("const submitServiceRequest = async", start);
  assert.ok(start >= 0 && end > start, "admin upload handler must exist");
  const handler = app.slice(start, end);
  assert.match(handler, /prepared\.data\?\.uploadUrl/);
  assert.match(handler, /fetch\(uploadUrl,\s*\{\s*method:\s*'PUT'/);
  assert.match(handler, /'Content-Type': file\.type/);
  assert.match(handler, /if \(!uploaded\.ok\)/);
  assert.ok(handler.indexOf("if (!uploaded.ok)") < handler.indexOf("api.post('/api/admin/service-deliverables'"), "metadata must not be registered before the storage upload succeeds");
});

test("database migration keeps deliverables private with student ownership RLS and an allowlisted private bucket", () => {
  assert.match(migration, /enable row level security/i);
  assert.match(migration, /user_id = \(select auth\.uid\(\)\) and published_at is not null/i);
  assert.match(migration, /revoke all on public\.service_deliverables from anon/i);
  assert.match(migration, /'eduken-service-deliverables',[\s\S]*?false,[\s\S]*?15728640/);
  assert.match(migration, /application\/pdf/);
});


test("service requests require a Google-linked customer account, including general enquiries", () => {
  const start = source.indexOf('if (path === "/api/service-requests" && req.method === "POST")');
  const end = source.indexOf('if (path === "/api/service-requests" && req.method === "GET")', start);
  assert.ok(start >= 0 && end > start, "service request route must exist");
  const route = source.slice(start, end);
  assert.match(route, /const user = await requireGoogleUser\(req\)/);
  assert.match(app, /if \(!auth\.isGoogleSignedIn\(\)\)[\s\S]*setCustomerSignInRequest\(current => current \+ 1\)/);
  assert.match(app, /customerSignInRequest=\{customerSignInRequest\}/);
  const hub = readFileSync("src/PlatformHub.tsx", "utf8");
  assert.match(hub, /auth\.isGoogleSignedIn\(\)/);
  assert.match(hub, /auth\.signIn\(/);
  assert.match(hub, /Continue with Google/);
  assert.doesNotMatch(hub, /customer-signin-email|customer-signin-password|signUpWithPassword|signInWithPassword/);
  assert.match(hub, /student-account-identity/);
  assert.match(hub, /api\.get\('\/api\/cbt\/student-profile'\)/);
});


test("student workspace and consultation APIs require a Google-linked identity", () => {
  for (const routeStart of [
    'if (path === "/api/me" && req.method === "GET")',
    'const savedMatch = path.match(',
    'const trackerMatch = path.match(',
    'if (path === "/api/user/notifications" && req.method === "GET")',
    'if (path === "/api/user/topics" && req.method === "GET")',
    'if (path === "/api/wallet" && req.method === "GET")',
    'if (path === "/api/service-deliverables" && req.method === "GET")',
  ]) {
    const start = source.indexOf(routeStart);
    assert.ok(start >= 0, "expected route: " + routeStart);
    const route = source.slice(start, start + 900);
    assert.match(route, /await requireGoogleUser\(req\)/, "route must require Google identity: " + routeStart);
  }
  const consultationStart = source.indexOf('if (req.method === "POST" && (path === "/consultations" || path === "/api/consultations"))');
  assert.ok(consultationStart >= 0);
  assert.match(source.slice(consultationStart, consultationStart + 240), /await requireGoogleUser\(req\)/);
  const aiStart = source.indexOf('if (path === "/api/ai-assistant" && req.method === "POST")');
  assert.ok(aiStart >= 0);
  assert.match(source.slice(aiStart, aiStart + 180), /await requireGoogleUser\(req\)/);
});
