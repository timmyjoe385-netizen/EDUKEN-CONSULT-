import test from "node:test";
import assert from "node:assert/strict";
import { getDifficultyTargets, selectDifficultyBalancedQuestions, validateDifficultyDistributionBySubject } from "../supabase/functions/eduken-api/cbt-difficulty-blueprint.mjs";

const shuffle = items => [...items];

test("approved difficulty targets are correct for common CBT sizes", () => {
  assert.deepEqual(getDifficultyTargets(20), { easy: 1, medium: 4, hard: 11, very_hard: 4 });
  assert.deepEqual(getDifficultyTargets(40), { easy: 2, medium: 8, hard: 22, very_hard: 8 });
  assert.deepEqual(getDifficultyTargets(50), { easy: 3, medium: 10, hard: 27, very_hard: 10 });
  assert.deepEqual(getDifficultyTargets(100), { easy: 5, medium: 20, hard: 55, very_hard: 20 });
  assert.deepEqual(getDifficultyTargets(180), { easy: 9, medium: 36, hard: 99, very_hard: 36 });
});

test("selection follows the exact 5/20/55/20 mix when every level is available", () => {
  const rows = [];
  for (const [level, count] of Object.entries({ easy: 20, medium: 40, hard: 100, very_hard: 40 })) {
    for (let i = 0; i < count; i++) rows.push({ id: level + "-" + i, difficulty: level });
  }
  const result = selectDifficultyBalancedQuestions(rows, 100, shuffle);
  assert.equal(result.questions.length, 100);
  assert.deepEqual(result.actual, { easy: 5, medium: 20, hard: 55, very_hard: 20 });
  assert.equal(result.fallbackUsed, false);
});

test("Wounds to Wings topic practice uses its approved 0/25/55/20 mix", () => {
  const rows = [];
  for (const [level, count] of Object.entries({ medium: 25, hard: 55, very_hard: 20 })) {
    for (let i = 0; i < count; i++) {
      rows.push({ id: level + "-" + i, subject: "Use of English", topic: "Wounds to Wings", difficulty: level });
    }
  }
  const result = selectDifficultyBalancedQuestions(rows, 40, shuffle, true);
  assert.equal(result.questions.length, 40);
  assert.deepEqual(result.targets, { easy: 0, medium: 10, hard: 22, very_hard: 8 });
  assert.deepEqual(result.actual, { easy: 0, medium: 10, hard: 22, very_hard: 8 });
  assert.equal(result.fallbackUsed, false);
});

test("mixed-mock selection keeps the global blueprint even when its English pool is only Wounds to Wings", () => {
  const rows = [];
  for (const [level, count] of Object.entries({ medium: 25, hard: 55, very_hard: 20 })) {
    for (let i = 0; i < count; i++) {
      rows.push({ id: level + "-" + i, subject: "Use of English", topic: "Wounds to Wings", difficulty: level });
    }
  }
  const result = selectDifficultyBalancedQuestions(rows, 40, shuffle);
  assert.deepEqual(result.targets, { easy: 2, medium: 8, hard: 22, very_hard: 8 });
  assert.deepEqual(result.actual, { easy: 0, medium: 10, hard: 22, very_hard: 8 });
  assert.equal(result.fallbackUsed, true);
});

test("legacy banks without very-hard questions remain usable using spare Hard questions", () => {
  const rows = [];
  for (const [level, count] of Object.entries({ easy: 10, medium: 30, hard: 100 })) {
    for (let i = 0; i < count; i++) rows.push({ id: level + "-" + i, difficulty: level });
  }
  const result = selectDifficultyBalancedQuestions(rows, 100, shuffle);
  assert.equal(result.questions.length, 100);
  assert.deepEqual(result.actual, { easy: 5, medium: 20, hard: 75, very_hard: 0 });
  assert.equal(result.fallbackUsed, true);
});

test("selection never duplicates questions and returns fewer only when the bank is short", () => {
  const rows = Array.from({ length: 18 }, (_, i) => ({ id: String(i), difficulty: "hard" }));
  const result = selectDifficultyBalancedQuestions(rows, 20, shuffle);
  assert.equal(result.questions.length, 18);
  assert.equal(new Set(result.questions.map(row => row.id)).size, 18);
});


test("bulk import difficulty distribution is enforced independently for each subject", () => {
  const rows = [];
  for (const subject of ["Biology", "Chemistry"]) {
    for (const [level, count] of Object.entries({ easy: 3, medium: 10, hard: 27, very_hard: 10 })) {
      for (let i = 0; i < count; i++) rows.push({ subject, difficulty: level });
    }
  }
  assert.equal(validateDifficultyDistributionBySubject(rows).valid, true);
});

test("Wounds to Wings Use of English imports use the approved topic-specific 0/25/55/20 mix", () => {
  const rows = [];
  for (const [level, count] of Object.entries({ medium: 25, hard: 55, very_hard: 20 })) {
    for (let i = 0; i < count; i++) rows.push({ subject: "Use of English", topic: "Wounds to Wings", difficulty: level });
  }
  assert.equal(validateDifficultyDistributionBySubject(rows).valid, true);
  // The exception is for import validation only; normal CBT mock selection stays 5/20/55/20.
  assert.deepEqual(getDifficultyTargets(100), { easy: 5, medium: 20, hard: 55, very_hard: 20 });
});

test("the Wounds to Wings import mix does not apply to unrelated Use of English topics", () => {
  const rows = [];
  for (const [level, count] of Object.entries({ medium: 25, hard: 55, very_hard: 20 })) {
    for (let i = 0; i < count; i++) rows.push({ subject: "Use of English", topic: "General English", difficulty: level });
  }
  assert.equal(validateDifficultyDistributionBySubject(rows).valid, false);
});

test("bulk import rejects a batch that is still dominated by easy and medium questions", () => {
  const rows = [];
  for (const [level, count] of Object.entries({ easy: 15, medium: 20, hard: 10, very_hard: 5 })) {
    for (let i = 0; i < count; i++) rows.push({ subject: "Biology", difficulty: level });
  }
  const result = validateDifficultyDistributionBySubject(rows);
  assert.equal(result.valid, false);
  assert.ok(result.errors.some(error => error.code === "wrong_difficulty_distribution" && error.level === "hard"));
});

test("bulk import does not allow one subject's surplus to hide another subject's imbalance", () => {
  const rows = [];
  for (const [level, count] of Object.entries({ easy: 3, medium: 10, hard: 27, very_hard: 10 })) {
    for (let i = 0; i < count; i++) rows.push({ subject: "Biology", difficulty: level });
  }
  for (const [level, count] of Object.entries({ easy: 15, medium: 20, hard: 10, very_hard: 5 })) {
    for (let i = 0; i < count; i++) rows.push({ subject: "Chemistry", difficulty: level });
  }
  const result = validateDifficultyDistributionBySubject(rows);
  assert.equal(result.valid, false);
  assert.ok(result.errors.some(error => error.subject === "Chemistry"));
});
