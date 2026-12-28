import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { parseCsv } from "../scripts/cbt-bank-validation.mjs";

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

test("Mathematics pilot follows the current no-easy expansion target", () => {
  const actual = Object.fromEntries(["easy","medium","hard","very_hard"].map(level => [level, rows.filter(q => q.difficulty === level).length]));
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

test("revised multi-step Mathematics items retain their independently checked keys", () => {
  const expected = [
    ["A trader buys 15 calculators at ₦480 each.", "B", "6%"],
    ["A laptop is marked at ₦48,000.", "C", "₦45,150"],
    ["Which expression is the complete factorisation of 6x²", "D", "(3x − 2)(2x + 1)"],
    ["In a group of 60 candidates", "A", "15"],
    ["The mean of eight observations was calculated as 12.", "A", "13.25"],
    ["The first term of a geometric progression is 3", "B", "384"],
    ["A line passes through the points (2, −1)", "D", "6"],
    ["If tan θ = 3/4", "D", "1/3"],
    ["Evaluate log₂ 12 − log₂ 3 + log₂ 4.", "A", "4"],
    ["Two fair six-sided dice are thrown together.", "C", "5/18"],
  ];
  for (const [prefix, key, answer] of expected) {
    const question = rows.find(item => item.question_text.startsWith(prefix));
    assert.ok(question, "Missing revised item: " + prefix);
    assert.equal(question.correct_option, key, prefix);
    assert.equal(question["option_" + key], answer, prefix);
  }
});
