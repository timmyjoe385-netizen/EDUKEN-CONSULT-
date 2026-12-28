import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const handler = readFileSync("supabase/functions/eduken-api/index.ts", "utf8");
const progress = readFileSync("src/StudentProgress.tsx", "utf8");
const api = readFileSync("src/lib/api.ts", "utf8");

const studyGoalStart = handler.indexOf('if (path === "/api/cbt/study-goals"');
const mistakeStart = handler.indexOf('if (path === "/api/cbt/mistake-notebook"');
const learnedStart = handler.indexOf('if (path === "/api/cbt/mistake-notebook/learned"');
assert.notEqual(studyGoalStart, -1, "daily study goal endpoint must exist");
assert.notEqual(mistakeStart, -1, "mistake notebook endpoint must exist");
assert.notEqual(learnedStart, -1, "mark-learned endpoint must exist");
assert.match(handler.slice(studyGoalStart, mistakeStart), /requireGoogleUser\(req\)/);
assert.match(handler.slice(mistakeStart, learnedStart), /requireGoogleUser\(req\)/);
assert.match(handler.slice(learnedStart, handler.indexOf('if (path === "/api/cbt/arena/summary"', learnedStart)), /\.eq\("user_id", user\.id\)/);
assert.match(handler, /async function persistCbtMistakes\(/);
assert.equal((handler.match(/persistCbtMistakes\(attempt/g) || []).length, 3, "mistakes must be saved on both first submission and idempotent retry");
assert.match(progress, /api\.get\('\/api\/cbt\/mistake-notebook'\)/);
assert.match(progress, /api\.get\('\/api\/cbt\/study-goals'\)/);
assert.match(api, /get:\s*\(/);
assert.match(api, /post:\s*\(/);

console.log("EDUKEN Academy CBT API integration checks passed.");
