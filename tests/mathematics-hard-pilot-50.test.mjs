import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { parseCsv } from "../scripts/cbt-bank-validation.mjs";
import { getDifficultyTargets } from "../supabase/functions/eduken-api/cbt-difficulty-blueprint.mjs";

const file = new URL("../content/cbt/staging/2026-12-04/mathematics-hard-pilot-50.csv", import.meta.url);
const rows = parseCsv(readFileSync(file, "utf8"));

test("Mathematics pilot has 50 complete original questions", () => {
  assert.equal(rows.length, 50);
  for (const [index, q] of rows.entries()) {
    assert.equal(q.exam_type, "JAMB", `row ${index + 2}`);
    assert.equal(q.subject, "Mathematics", `row ${index + 2}`);
    assert.ok(q.topic && q.subtopic && q.question_text && q.explanation.length >= 12);
    assert.equal(["A","B","C","D"].filter(k => q["option_" + k]).length, 4);
    assert.equal(new Set(["A","B","C","D"].map(k => q["option_" + k].trim().toLowerCase())).size, 4);
    assert.ok(["A","B","C","D"].includes(q.correct_option));
    assert.equal(q.source_type, "original");
    assert.equal(q.source_year, "");
  }
});

test("Mathematics pilot follows the approved 5/20/55/20 difficulty mix", () => {
  const actual = Object.fromEntries(["easy","medium","hard","very_hard"].map(level => [level, rows.filter(q => q.difficulty === level).length]));
  assert.deepEqual(actual, getDifficultyTargets(50));
  assert.deepEqual(actual, { easy: 0, medium: 13, hard: 27, very_hard: 10 });
  assert.ok(rows.every(question => question.difficulty !== "easy"), "Hard pilot must not contain easy questions.");
});

test("Mathematics pilot has varied syllabus coverage and balanced answer positions", () => {
  const stems = rows.map(q => q.question_text.normalize("NFKC").toLowerCase().trim());
  assert.equal(new Set(stems).size, rows.length);
  assert.ok(new Set(rows.map(q => q.topic)).size >= 12);
  const answerCounts = Object.fromEntries(["A","B","C","D"].map(k => [k, rows.filter(q => q.correct_option === k).length]));
  assert.deepEqual(answerCounts, { A: 13, B: 13, C: 12, D: 12 });
});

test("Mathematics binomial coefficient item has the correct signed coefficient", () => {
  const q = rows.find(item => item.question_text.startsWith("What is the coefficient of x³"));
  assert.ok(q);
  assert.equal(q["option_" + q.correct_option], "−40");
  assert.match(q.explanation, /−40x³/);
});
