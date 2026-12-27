import assert from "node:assert/strict";
import { calculateDailyStudyProgress, DAILY_STUDY_GOAL_TARGETS, parseDailyStudyGoalTarget } from "../supabase/functions/eduken-api/study-goal-validation.mjs";

assert.deepEqual(DAILY_STUDY_GOAL_TARGETS, [10, 20, 30, 40, 50]);
for (const value of DAILY_STUDY_GOAL_TARGETS) assert.deepEqual(parseDailyStudyGoalTarget(value), { valid: true, value });
for (const value of [0, 5, 15, 60, 20.5, "nope"]) assert.equal(parseDailyStudyGoalTarget(value).valid, false);

const progress = calculateDailyStudyProgress([
  { submitted_at: "2026-12-24T10:00:00.000Z", total: 10 },
  { submitted_at: "2026-12-24T14:00:00.000Z", total: 10 },
  { submitted_at: "2026-12-25T10:00:00.000Z", total: 20 },
  { submitted_at: "2026-12-26T10:00:00.000Z", total: 5 },
  { submitted_at: "2026-12-27T10:00:00.000Z", total: 20 },
], 20, new Date("2026-12-27T12:00:00.000Z"));
assert.equal(progress.today_questions, 20);
assert.equal(progress.today_goal_met, true);
assert.equal(progress.current_streak, 2);
assert.equal(progress.longest_streak, 3);
assert.equal(progress.completed_days, 3);

const yesterdayOnly = calculateDailyStudyProgress([
  { submitted_at: "2026-12-26T10:00:00.000Z", total: 20 },
], 20, new Date("2026-12-27T12:00:00.000Z"));
assert.equal(yesterdayOnly.current_streak, 1);
console.log("Daily study goal validation passed.");
