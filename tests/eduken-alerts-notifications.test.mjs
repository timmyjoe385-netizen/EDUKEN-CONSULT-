import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const api = readFileSync(new URL("../supabase/functions/eduken-api/index.ts", import.meta.url), "utf8");
const migration = readFileSync(new URL("../supabase/migrations/20261202090000_eduken_alerts_notification_metadata.sql", import.meta.url), "utf8");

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
  assert.match(api, /if \(!opportunity\.notify_on_publish \|\| !opportunity\.is_published\) return;/);
  assert.match(api, /if \(!item\.notify_on_publish \|\| !item\.is_published\) return;/);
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
  assert.doesNotMatch(api, /certificate_name/);
});
