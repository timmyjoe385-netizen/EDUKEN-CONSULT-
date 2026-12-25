import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { dirname, resolve } from "node:path";

const here = dirname(fileURLToPath(import.meta.url));
const root = resolve(here, "..");
const read = (path) => readFile(resolve(root, path), "utf8");

test("student reader is wired into CBT and requires Google sign-in before requesting links", async () => {
  const [page, reader] = await Promise.all([
    read("src/CbtPage.tsx"),
    read("src/WoundsToWingsReader.tsx"),
  ]);
  assert.match(page, /<WoundsToWingsReader\s*\/>/);
  assert.match(page, /selectedEnglishTopic/);
  assert.match(page, /topic:\s*topic\s*\|\|\s*undefined/);
  assert.match(reader, /auth\.isGoogleSignedIn\(\)/);
  assert.match(reader, /api\.get\('\/api\/cbt\/book\/wounds-to-wings\/url'\)/);
  assert.match(reader, /Download PDF/);
  assert.match(reader, /<iframe/);
});

test("private reader endpoint verifies Google identity and username before signing URLs", async () => {
  const api = await read("supabase/functions/eduken-api/index.ts");
  const start = api.indexOf('if (path === "/api/cbt/book/wounds-to-wings/url"');
  const end = api.indexOf('if (path === "/api/cbt/start"', start);
  assert.ok(start >= 0 && end > start);
  const route = api.slice(start, end);
  assert.match(route, /requireGoogleUser\(req\)/);
  assert.match(route, /cbt_student_profiles/);
  assert.match(route, /\.eq\("user_id", user\.id\)/);
  assert.match(route, /createSignedUrl\(objectPath, 14400/);
  assert.match(route, /expiresIn: 14400/);
  assert.doesNotMatch(route, /getPublicUrl/);
  assert.ok(route.indexOf('"wounds-to-wings-2027.pdf"') < route.indexOf('"Wounds-to-Wings-PDF_comp (1).pdf"'),
    "the canonical admin-upload object must be preferred over legacy PDF names");
});

test("admin PDF upload validates the file and writes only to private student storage", async () => {
  const api = await read("supabase/functions/eduken-api/index.ts");
  const start = api.indexOf('if (path === "/api/admin/cbt/book/wounds-to-wings/upload"');
  const end = api.indexOf('if (path === "/api/cbt/book/wounds-to-wings/url"', start);
  assert.ok(start >= 0 && end > start);
  const route = api.slice(start, end);
  assert.match(route, /requireAdmin\(req\)/);
  assert.match(route, /new URL\(url\)\.hostname !== "wpktzogarfqrgkirzdpy\.supabase\.co"/);
  assert.ok(route.indexOf("new URL(url).hostname") < route.indexOf("req.formData()"), "production storage is rejected before reading upload bytes");
  assert.match(route, /multipart\/form-data/);
  assert.match(route, /20 \* 1024 \* 1024/);
  assert.match(route, /new TextDecoder\(\)\.decode\(signature\) !== "%PDF-"/);
  assert.match(route, /storage\.from\("student-library"\)/);
  assert.match(route, /wounds-to-wings-2027\.pdf/);
  assert.match(route, /cacheControl: "300"/);
});

test("private student-library migration is PDF-only and creates no public read policy", async () => {
  const migration = await read("supabase/migrations/20261211114851_private_student_library_bucket.sql");
  assert.match(migration, /'student-library'/);
  assert.match(migration, /false/);
  assert.match(migration, /20971520/);
  assert.match(migration, /array\['application\/pdf'\]/);
  assert.doesNotMatch(migration, /create\s+policy/i);
  assert.doesNotMatch(migration, /grant\s+select/i);
});

test("CBT practice filters Wounds to Wings by topic while mocks keep the normal subject mix", async () => {
  const api = await read("supabase/functions/eduken-api/index.ts");
  const page = await read("src/CbtPage.tsx");
  assert.match(api, /const topic = String\(body\.topic \|\| ""\)/);
  assert.match(api, /if \(topic\) practiceQuery = practiceQuery\.eq\("topic", topic\)/);
  assert.match(api, /No published questions are available for \$\{topic\} yet/);
  assert.match(api, /selectDifficultyBalancedQuestions\(data \?\? \[\], requestedQuestionCount, shuffleRows, subject\.toLowerCase\(\) === "use of english" && topic\.toLowerCase\(\) === "wounds to wings"\)/);
  assert.match(api, /selectDifficultyBalancedQuestions\(available, required, shuffleRows\)\.questions/);
  assert.match(page, /Wounds to Wings — prescribed text/);
  assert.match(page, /topic:\s*topic\s*\|\|\s*undefined/);
});

test("CSV dry-run returns before any import batch or question write", async () => {
  const api = await read("supabase/functions/eduken-api/index.ts");
  const start = api.indexOf('if (path === "/api/admin/cbt/import"');
  const dryStart = api.indexOf("if (body.dryRun === true)", start);
  const batchInsert = api.indexOf('const { data: batch, error: batchError } = await db.from("cbt_question_imports").insert', dryStart);
  assert.ok(start >= 0 && dryStart > start && batchInsert > dryStart);
  const dryRun = api.slice(dryStart, batchInsert);
  const importRoute = api.slice(start, batchInsert);
  assert.match(importRoute, /hasWoundsToWingsRows/);
  assert.match(importRoute, /wpktzogarfqrgkirzdpy\.supabase\.co/);
  assert.ok(importRoute.indexOf("hasWoundsToWingsRows") < importRoute.indexOf("const prepared"), "production Wounds to Wings imports are rejected before validation and database reads");
  assert.match(dryRun, /writesPerformed:\s*false/);
  assert.doesNotMatch(dryRun, /\.insert\(|\.upsert\(|\.update\(/);
  const admin = await read("src/CbtQuestionBankAdmin.tsx");
  assert.match(admin, /dryRun:\s*true/);
  assert.match(admin, /writesPerformed !== false/);
  assert.match(admin, /isWoundsToWingsImport && !usesIsolatedTestBackend/);
  assert.match(admin, /importResult\?\.dryRun !== true/);
  assert.match(admin, /importResult\?\.eligibleRows !== importResult\?\.totalRows/);
});
