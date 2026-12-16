import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const api = await readFile(new URL("../supabase/functions/eduken-api/index.ts", import.meta.url), "utf8");
const component = await readFile(new URL("../src/CbtQuestionBankAdmin.tsx", import.meta.url), "utf8");

test("admin question-bank API returns an exact count and bounded server-side pages", () => {
  assert.match(api, /const page = Math\.max\(0, Math\.min\(10000,/);
  assert.match(api, /const limit = Math\.max\(1, Math\.min\(100,/);
  assert.match(api, /select\("\*", \{ count: "exact" \}\)/);
  assert.match(api, /query\.range\(offset, offset \+ limit - 1\)/);
  assert.match(api, /total: Number\(count \|\| 0\)/);
});

test("admin question-bank search is sent to the server with the selected status and page", () => {
  assert.match(component, /params\.set\('q', search\.trim\(\)\)/);
  assert.match(component, /params\.set\('status', filter\)/);
  assert.match(component, /page: String\(page\), limit: String\(pageSize\)/);
  assert.match(component, /setTotal\(Number\(result\.data\?\.total \|\| 0\)\)/);
});

test("admin question-bank exposes previous and next controls for all returned records", () => {
  assert.match(component, /Question bank pagination/);
  assert.match(component, /Showing \{page \* pageSize \+ 1\}/);
  assert.match(component, />Previous<\/button>/);
  assert.match(component, />Next<\/button>/);
  assert.match(component, /page\+1\)\*pageSize>=total/);
});
