import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { parseCsv } from "../scripts/cbt-bank-validation.mjs";

const path = new URL("../content/cbt/staging/2026-12-18/government-hard-pilot-50.csv", import.meta.url);
const rows = parseCsv(readFileSync(path, "utf8"));

test("Government pilot contains 50 original JAMB questions with complete options and explanations", () => {
  assert.equal(rows.length, 50);
  for (const [index, q] of rows.entries()) {
    assert.equal(q.exam_type, "JAMB", `row ${index + 2} exam type`);
    assert.equal(q.subject, "Government", `row ${index + 2} subject`);
    assert.ok(q.topic && q.subtopic && q.question_text && q.explanation.length >= 40);
    assert.equal(["A", "B", "C", "D"].map(k => q["option_" + k]).filter(Boolean).length, 4);
    assert.equal(new Set(["A", "B", "C", "D"].map(k => q["option_" + k].trim().toLowerCase())).size, 4);
    assert.ok(["A", "B", "C", "D"].includes(q.correct_option));
    assert.equal(q.source_type, "original");
    assert.equal(q.source_name, "EDUKEN original question bank");
    assert.match(q.provenance_notes, /original question written for EDUKEN/i);
    assert.match(q.licensing_notes, /no copied past-question/i);
    assert.equal(q.difficulty, q.difficulty.toLowerCase());
  }
});

test("Government medium calibration uses applied constitutional or civic scenarios", () => {\n  const medium = rows.filter(q => q.difficulty === "medium");\n  assert.equal(medium.length, 13);\n  assert.ok(medium.every(q => q.question_text.length >= 100), "Medium items must present a meaningful applied context.");\n  assert.ok(medium.every(q => q.explanation.length >= 40));\n});\n\ntest("Government pilot follows the current no-easy 0/13/27/10 difficulty target", () => {
  const actual = Object.fromEntries(["easy", "medium", "hard", "very_hard"].map(level => [level, rows.filter(q => q.difficulty === level).length]));
  assert.deepEqual(actual, { easy: 0, medium: 13, hard: 27, very_hard: 10 });
  assert.ok(rows.every(q => q.difficulty !== "easy"), "The pilot must not contain easy questions.");
});

test("Government pilot has broad syllabus coverage, unique stems and balanced answer positions", () => {
  const stems = rows.map(q => q.question_text.normalize("NFKC").toLowerCase().replace(/\\s+/g, " ").trim());
  assert.equal(new Set(stems).size, rows.length);
  assert.ok(new Set(rows.map(q => q.topic)).size >= 20);
  const answerCounts = Object.fromEntries(["A", "B", "C", "D"].map(k => [k, rows.filter(q => q.correct_option === k).length]));
  assert.deepEqual(answerCounts, { A: 13, B: 13, C: 12, D: 12 });
});
