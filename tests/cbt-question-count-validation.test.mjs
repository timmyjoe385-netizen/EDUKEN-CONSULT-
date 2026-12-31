import assert from "node:assert/strict";
import { CBT_QUESTION_COUNTS, parseCbtQuestionCount } from "../supabase/functions/eduken-api/cbt-question-count-validation.mjs";

assert.deepEqual(CBT_QUESTION_COUNTS, {
  standardPractice: [40, 50],
  dailyPractice: [20, 30],
  mock: [40, 60, 100, 180],
});
for (const count of CBT_QUESTION_COUNTS.standardPractice) {
  assert.deepEqual(parseCbtQuestionCount(count, "practice"), { valid: true, value: count });
}
for (const count of CBT_QUESTION_COUNTS.dailyPractice) {
  assert.deepEqual(parseCbtQuestionCount(count, "practice", "daily"), { valid: true, value: count });
}
for (const count of CBT_QUESTION_COUNTS.mock) {
  assert.deepEqual(parseCbtQuestionCount(count, "mock"), { valid: true, value: count });
}
assert.deepEqual(parseCbtQuestionCount(undefined, "practice"), { valid: true, value: 40 });
assert.deepEqual(parseCbtQuestionCount(undefined, "practice", "daily"), { valid: true, value: 20 });
assert.deepEqual(parseCbtQuestionCount(undefined, "mock"), { valid: true, value: 180 });
for (const count of [0, 1, 8, 10, 20, 30, 39, 60, 80, 120, 160, 181, 20.5, "not-a-number"]) {
  assert.equal(parseCbtQuestionCount(count, "practice").valid, false, String(count));
}
for (const count of [0, 9, 10, 15, 21, 29, 31, 40, 50, 180]) {
  assert.equal(parseCbtQuestionCount(count, "practice", "daily").valid, false, String(count));
}
for (const count of [20, 50, 80, 120, 160]) {
  assert.equal(parseCbtQuestionCount(count, "mock").valid, false, String(count));
}
console.log("CBT question-count validation passed.");
