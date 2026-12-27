import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const handler = readFileSync("supabase/functions/eduken-academy/index.ts", "utf8");
const admin = readFileSync("src/AcademyEbookAdmin.tsx", "utf8");
const api = readFileSync("src/lib/api.ts", "utf8");
const migration = readFileSync("supabase/migrations/20261227210000_add_ebook_admin_verification_gate.sql", "utf8");

assert.match(migration, /verification_status text not null default 'pending'/);
assert.match(migration, /verification_notes text not null default ''/);
assert.match(migration, /verified_at timestamptz/);
assert.match(migration, /verified_by uuid references auth\.users/);

const verifyStart = handler.indexOf('if (req.method === "POST" && path === "/admin/ebooks/verify")');
const publishStart = handler.indexOf('if (req.method === "POST" && path === "/admin/ebooks/publish")', verifyStart);
assert.notEqual(verifyStart, -1, "admin PDF verification route must exist");
assert.notEqual(publishStart, -1, "ebook publication route must exist");
const verifyRoute = handler.slice(verifyStart, publishStart);
const publishRoute = handler.slice(publishStart);

assert.match(verifyRoute, /await requireAdmin\(req\)/);
assert.match(verifyRoute, /\["verified", "rejected"\]/);
assert.match(verifyRoute, /notes\.length < 20/);
assert.match(verifyRoute, /verification_status: decision/);
assert.match(verifyRoute, /verified_by: admin\.id/);
assert.match(verifyRoute, /is_published: false/);
assert.match(publishRoute, /\.eq\("verification_status", "verified"\)/);
assert.match(publishRoute, /\.not\("verified_at", "is", null\)/);

assert.match(admin, /Declared question-and-answer count/);
assert.match(admin, /A typed count alone never qualifies as verification/);
assert.match(admin, /Record verified review/);
assert.match(admin, /Reject review/);
assert.match(admin, /verification_status !== 'verified'/);
assert.match(api, /verifyEbook:.*\/admin\/ebooks\/verify/);

console.log("EDUKEN ebook verification gate regression checks passed.");
