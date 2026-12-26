import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const api = readFileSync(new URL("../src/lib/api.ts", import.meta.url), "utf8");

test("only the dedicated isolated preview project routes homepage settings to its own function", () => {
  assert.match(api, /SUPABASE_URL === 'https:\/\/wpktzogarfqrgkirzdpy\.supabase\.co'/);
  assert.match(api, /'eduken-homepage-preview'/);
  assert.match(api, /path === '\/api\/homepage-highlights' \|\| path === '\/api\/admin\/system-settings'/);
  assert.match(api, /fetchWithTimeout\(apiBaseForPath\(path\) \+ path/);
  assert.match(api, /const API_BASE = SUPABASE_URL \+ '\/functions\/v1\/eduken-api'/);
});

test("the dedicated preview write bypass is limited to homepage system settings", () => {
  assert.match(api, /isolatedHomepageSettingsWrite/);
  assert.match(api, /path === '\/api\/admin\/system-settings'/);
  assert.match(api, /method === 'PUT'/);
  assert.match(api, /!isolatedCbtTestWrite && !isolatedHomepageSettingsWrite && shouldBlockWrite/);
});
