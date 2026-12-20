import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

test("CBT question bank admin displays actor timestamps and keeps pagination aligned with the current API", () => {
  const source = readFileSync("src/CbtQuestionBankAdmin.tsx", "utf8");
  const api = readFileSync("supabase/functions/eduken-api/index.ts", "utf8");
  for (const field of [
    "created_by", "created_at", "reviewed_by", "reviewed_at",
    "approved_by", "approved_at", "published_by", "published_at",
  ]) assert.ok(source.includes(field), "Admin question type should include " + field + ".");
  for (const marker of [
    "Review audit · Created:",
    "Reviewed: {auditActor(q.reviewed_by)}",
    "Approved: {auditActor(q.approved_by)}",
    "Published: {auditActor(q.published_by)}",
    "Page {page + 1} of {totalPages}",
    "Previous",
    "Next",
  ]) assert.ok(source.includes(marker), "Admin question-bank UI should include " + marker + ".");
  for (const marker of [
    'select("*", { count: "exact" })',
    "query.range(offset, offset + limit - 1)",
    "total: Number(count || 0)",
  ]) assert.ok(api.includes(marker), "Admin question API should include " + marker + ".");
});
