import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const api = readFileSync(new URL("../supabase/functions/eduken-api/index.ts", import.meta.url), "utf8");
const migration = readFileSync(new URL("../supabase/migrations/20261202090000_eduken_alerts_notification_metadata.sql", import.meta.url), "utf8");
const pushMigration = readFileSync(new URL("../supabase/migrations/20261202093000_eduken_alerts_browser_push.sql", import.meta.url), "utf8");

test("EDUKEN content notifications target registered users, not topic subscribers", () => {
  const helperStart = api.indexOf("async function notifyAllRegisteredStudents(");
  const helperEnd = api.indexOf("\nasync function notifyOpportunitySubscribers(", helperStart);
  assert.ok(helperStart >= 0 && helperEnd > helperStart, "shared notification fan-out helper exists");
  const helper = api.slice(helperStart, helperEnd);
  assert.match(helper, /db\.auth\.admin\.listUsers/);
  assert.match(helper, /source_key: sourceKey/);
  assert.match(helper, /category: category/);
  assert.match(helper, /url: urlPath/);
  assert.match(helper, /onConflict: "user_id,source_key"/);
  assert.doesNotMatch(helper, /topic_subscriptions/);
});

test("draft and unpublished content never generates in-app alerts", () => {
  assert.match(api, /if \(!opportunity\.is_published\) return;/);
  assert.match(api, /if \(!item\.is_published\) return;/);
});

test("notification metadata migration is additive and keeps legacy notices valid", () => {
  assert.match(migration, /add column if not exists category text not null default 'updates'/i);
  assert.match(migration, /add column if not exists url text/i);
  assert.match(migration, /add column if not exists source_key text/i);
  assert.match(migration, /unique index if not exists notifications_user_source_key_unique/i);
  assert.match(migration, /on public\.notifications \(user_id, source_key\)/i);
});

test("CBT award notices are merged into the same inbox and remain private", () => {
  assert.match(api, /from\("cbt_student_notifications"\)/);
  assert.match(api, /id: "cbt:" \+ item\.id/);
  assert.match(api, /category: "achievements"/);
  assert.match(api, /target_path \|\| "\/student-arena"/);
  assert.match(api, /startsWith\("cbt:"\)/);
  assert.match(api, /update\(\{ is_read: true \}\)/);
  const inboxStart = api.indexOf('if (path === "/api/user/notifications" && req.method === "GET")');
  const inboxEnd = api.indexOf('\n    if (path === "/api/user/notifications/read"', inboxStart);
  assert.ok(inboxStart >= 0 && inboxEnd > inboxStart, "unified inbox GET route exists");
  assert.doesNotMatch(api.slice(inboxStart, inboxEnd), /certificate_name/);
  const publicChampionsStart = api.indexOf('if (path === "/api/cbt/weekly-champions" && req.method === "GET")');
  const publicChampionsEnd = api.indexOf('\n    if (path === "/api/cbt/certificates"', publicChampionsStart);
  assert.ok(publicChampionsStart >= 0 && publicChampionsEnd > publicChampionsStart, "public champions route exists");
  assert.doesNotMatch(api.slice(publicChampionsStart, publicChampionsEnd), /certificate_name/);
});

test("browser push requires VAPID configuration and explicit Google-authenticated subscription", () => {
  assert.match(api, /VAPID_PUBLIC_KEY/);
  assert.match(api, /VAPID_PRIVATE_KEY/);
  assert.match(api, /const enabled = Boolean\(publicKey && vapidPrivateKey\(\)\)/);
  assert.match(api, /path === "\/api\/push\/public-key"/);
  assert.match(api, /requireGoogleUser\(req\)/);
  assert.match(api, /path === "\/api\/user\/push-subscriptions"/);
  assert.match(api, /push_subscriptions/);
  assert.match(api, /statusCode === 404 \|\| statusCode === 410/);
});

test("browser push delivery is opt-in per published post", () => {
  assert.match(api, /if \(item\.notify_browser_push === true && newlyNotifiedUserIds\.size\)/);
  assert.match(pushMigration, /notify_browser_push boolean not null default false/);
});

test("service worker displays and safely opens same-origin push notifications", () => {
  const sw = readFileSync(new URL("../public/sw.js", import.meta.url), "utf8");
  assert.match(sw, /addEventListener\('push'/);
  assert.match(sw, /showNotification/);
  assert.match(sw, /icons\/icon\.svg/);
  assert.match(sw, /target\.origin !== self\.location\.origin/);
  assert.match(sw, /addEventListener\('notificationclick'/);
});

test("push subscription endpoints are account-bound and removal is scoped to the owner", () => {
  assert.match(api, /existingSubscription\.user_id !== user\.id/);
  assert.match(api, /This browser subscription is already linked to another account/);
  assert.match(api, /\.eq\("user_id", user\.id\)\.eq\("endpoint", endpoint\)/);
  assert.match(pushMigration, /revoke all on table public\.push_subscriptions from public, anon, authenticated/i);
});

test("browser permission is requested only after the student activates the control", () => {
  const hub = readFileSync(new URL("../src/PlatformHub.tsx", import.meta.url), "utf8");
  assert.match(hub, /Notification\.requestPermission\(\)/);
  assert.match(hub, /onClick=\{\(\) => void toggleBrowserPush\(\)\}/);
  assert.match(hub, /pushPermission === 'denied'/);
  assert.match(hub, /Your in-website inbox is unaffected/);
  assert.doesNotMatch(hub, /useEffect\([\s\S]{0,800}Notification\.requestPermission/);
});

test("browser push subscriptions are disabled by default on every supported content type", () => {
  for (const table of ["opportunities", "admissions", "updates"]) {
    assert.match(pushMigration, new RegExp(`alter table public\\.${table}[\\s\\S]{0,160}notify_browser_push boolean not null default false`, "i"));
  }
});

test("student notification categories normalize admissions, scholarships, jobs and general updates", () => {
  assert.match(api, /normalizeStudentNotificationCategory/);
  assert.match(api, /jamb\|utme\|admission\|caps\|matriculation/);
  assert.match(api, /scholarship\|grant\|bursary\|fellowship/);
  assert.match(api, /job\|internship\|career\|vacancy\|employment/);
  assert.match(api, /return "updates"/);
});

test("push retries transient failures and skips recipients already notified for this content", () => {
  assert.match(api, /for \(let attempt = 0; attempt < 3; attempt \+= 1\)/);
  assert.match(api, /statusCode === 429 \|\| statusCode >= 500/);
  assert.match(api, /newlyNotifiedUserIds = new Set/);
  assert.match(api, /\.select\("user_id"\)/);
  assert.match(api, /sendBrowserPushToUsers\(\[\.\.\.newlyNotifiedUserIds\]/);
});

test("student inbox refreshes on focus, visibility and when the centre is opened", () => {
  const hub = readFileSync(new URL("../src/PlatformHub.tsx", import.meta.url), "utf8");
  assert.match(hub, /const refreshNotifications = async/);
  assert.match(hub, /addEventListener\('focus', onFocus\)/);
  assert.match(hub, /addEventListener\('visibilitychange', onVisibilityChange\)/);
  assert.match(hub, /setOpen\('alerts'\); void refreshNotifications\(\)/);
});

test("updates admin payload only writes columns supported by the updates table", () => {
  const hub = readFileSync(new URL("../src/App.tsx", import.meta.url), "utf8");
  const adminFieldsStart = hub.indexOf("  const adminFields: Record<string, string[]> = {");
  const fieldsStart = hub.indexOf("    updates: [", adminFieldsStart);
  const fieldsEnd = hub.indexOf("    faqs:", fieldsStart);
  const updateFields = hub.slice(fieldsStart, fieldsEnd);
  assert.doesNotMatch(updateFields, /notifyOnPublish/);
  const mapperStart = api.indexOf('  if (table === "updates") {');
  const mapperEnd = api.indexOf("\n  }", mapperStart);
  const updateMapper = api.slice(mapperStart, mapperEnd);
  assert.doesNotMatch(updateMapper, /notify_on_publish|notifyOnPublish/);
});

test("students can unsubscribe an existing device even when VAPID keys are unavailable", () => {
  const hub = readFileSync(new URL("../src/PlatformHub.tsx", import.meta.url), "utf8");
  const start = hub.indexOf("const toggleBrowserPush = async");
  const end = hub.indexOf("\n  };", start);
  const toggle = hub.slice(start, end);
  assert.ok(toggle.indexOf("getSubscription()") < toggle.indexOf("if (!pushPublicKey)"));
  assert.match(hub, /\(!pushPublicKey && !pushSubscribed\)/);
});
