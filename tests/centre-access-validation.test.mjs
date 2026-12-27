import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const handler = readFileSync("supabase/functions/eduken-centres/index.ts", "utf8");
const migration = readFileSync("supabase/migrations/20261227193000_add_eduken_centre_memberships.sql", "utf8");
const membershipGuard = readFileSync("supabase/migrations/20261227194500_enforce_single_active_centre_membership.sql", "utf8");
const studentUi = readFileSync("src/StudentCentrePanel.tsx", "utf8");

const dashboardStart = handler.indexOf('if (req.method === "GET" && route === "dashboard")');
const dashboardEnd = handler.indexOf('if (!isAdmin) return json', dashboardStart);
const dashboardRoute = handler.slice(dashboardStart, dashboardEnd);

assert.notEqual(dashboardStart, -1, "centre dashboard route must exist");
assert.notEqual(dashboardEnd, -1, "dashboard route must finish before admin-only routes");
assert.match(dashboardRoute, /centre\.owner_user_id !== user\.id/);
assert.match(dashboardRoute, /centre\.status !== "approved"/);
assert.match(dashboardRoute, /\.eq\("centre_id", centreId\)\.is\("left_at", null\)/);
assert.match(dashboardRoute, /\.in\("user_id", ids\)/);
assert.match(dashboardRoute, /select\("user_id,username"\)/);
assert.doesNotMatch(dashboardRoute, /select\([^)]*(email|phone|full_name)/i);

const joinStart = handler.indexOf('if (req.method === "POST" && route === "join")');
const joinEnd = handler.indexOf('if (req.method === "POST" && route === "leave")', joinStart);
const joinRoute = handler.slice(joinStart, joinEnd);
assert.match(joinRoute, /body\.consent !== true/);
assert.match(joinRoute, /hashCode\(code\)/);
assert.match(joinRoute, /\.eq\("status", "approved"\)/);
assert.match(joinRoute, /\.upsert\(/);

assert.match(migration, /alter table public\.eduken_centres enable row level security/);
assert.match(migration, /alter table public\.eduken_centre_memberships enable row level security/);
assert.match(migration, /revoke all .* from anon, authenticated/i);
assert.match(migration, /grant all .* to service_role/i);
assert.match(membershipGuard, /unique index if not exists eduken_centre_one_active_membership_per_student/);
assert.match(membershipGuard, /where left_at is null/);

assert.match(studentUi, /Only the verified centre owner receives the cohort dashboard/);
assert.match(studentUi, /Your centre can see your EDUKEN username and saved learning performance/);
assert.match(studentUi, /consent/);

console.log("EDUKEN centre access and privacy regression checks passed.");
