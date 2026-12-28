export const CBT_QUESTION_COUNTS = Object.freeze({
  standardPractice: [40, 50],
  dailyPractice: [10, 15, 20],
  mock: [40, 60, 100, 180],
});

/**
 * @returns {{ valid: true, value: number } | { valid: false, error: string }}
 */
export function parseCbtQuestionCount(value, mode, activityType = "standard") {
  const counts = mode === "mock"
    ? CBT_QUESTION_COUNTS.mock
    : activityType === "daily"
      ? CBT_QUESTION_COUNTS.dailyPractice
      : CBT_QUESTION_COUNTS.standardPractice;
  const fallback = mode === "mock" ? 180 : activityType === "daily" ? 10 : 40;
  const count = value === undefined ? fallback : Number(value);
  if (!Number.isInteger(count) || !counts.includes(count)) {
    return {
      valid: false,
      error: mode === "mock"
        ? "Choose 40, 60, 100, or 180 questions for a mock."
        : activityType === "daily"
          ? "Choose 10, 15, or 20 questions for Daily Free Practice."
          : "Choose 40 or 50 questions for subject practice.",
    };
  }
  return { valid: true, value: count };
}
