import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { parseCsv } from "../scripts/cbt-bank-validation.mjs";

const file = new URL("../content/cbt/staging/2026-12-04/chemistry-hard-pilot-50.csv", import.meta.url);
const rows = parseCsv(readFileSync(file, "utf8"));

test("Chemistry pilot has 50 complete original questions", () => {
  assert.equal(rows.length, 50);
  for (const [index, q] of rows.entries()) {
    assert.equal(q.exam_type, "JAMB", `row ${index + 2}`);
    assert.equal(q.subject, "Chemistry", `row ${index + 2}`);
    assert.ok(q.topic && q.subtopic && q.question_text && q.explanation.length >= 12);
    assert.equal(["A","B","C","D"].filter(k => q["option_" + k]).length, 4);
    assert.equal(new Set(["A","B","C","D"].map(k => q["option_" + k].trim().toLowerCase())).size, 4);
    assert.ok(["A","B","C","D"].includes(q.correct_option));
    assert.equal(q.source_type, "original");
    assert.equal(q.source_year, "");
  }
});

test("Chemistry pilot follows the current no-easy expansion target", () => {
  const actual = Object.fromEntries(["easy","medium","hard","very_hard"].map(level => [level, rows.filter(q => q.difficulty === level).length]));
  assert.deepEqual(actual, { easy: 0, medium: 13, hard: 27, very_hard: 10 });
  assert.ok(rows.every(question => question.difficulty !== "easy"), "Hard pilot must not contain easy questions.");
});


test("Chemistry pilot has varied syllabus coverage and balanced answer positions", () => {
  const stems = rows.map(q => q.question_text.normalize("NFKC").toLowerCase().trim());
  assert.equal(new Set(stems).size, rows.length);
  assert.ok(new Set(rows.map(q => q.topic)).size >= 12);
  const answerCounts = Object.fromEntries(["A","B","C","D"].map(k => [k, rows.filter(q => q.correct_option === k).length]));
  assert.deepEqual(answerCounts, { A: 13, B: 13, C: 12, D: 12 });
});

test("Chemistry Arrhenius item uses the recalculated activation energy", () => {
  const q = rows.find(item => item.question_text.startsWith("A rate constant doubles"));
  assert.ok(q);
  assert.equal(q["option_" + q.correct_option], "53.7 kJ mol⁻¹");
  assert.match(q.explanation, /53.5 kJ mol/);
});


test("Chemistry medium items use contextual stems and explanatory reasoning", () => {
  const medium = rows.filter(q => q.difficulty === "medium");
  assert.equal(medium.length, 13);
  assert.ok(medium.every(q => q.question_text.length >= 75 && q.explanation.length >= 50));
});
