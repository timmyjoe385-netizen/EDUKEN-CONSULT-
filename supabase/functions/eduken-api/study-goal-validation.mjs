export const DAILY_STUDY_GOAL_TARGETS = [10, 20, 30, 40, 50];

export function parseDailyStudyGoalTarget(value) {
  const target = Number(value);
  return Number.isInteger(target) && DAILY_STUDY_GOAL_TARGETS.includes(target)
    ? { valid: true, value: target }
    : { valid: false, error: "Choose a daily goal of 10, 20, 30, 40 or 50 questions." };
}

function lagosDateKey(value) {
  const date = new Date(value);
  if (!Number.isFinite(date.getTime())) return null;
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone: "Africa/Lagos", year: "numeric", month: "2-digit", day: "2-digit",
  }).formatToParts(date);
  const fields = Object.fromEntries(parts.map((part) => [part.type, part.value]));
  return fields.year && fields.month && fields.day ? `${fields.year}-${fields.month}-${fields.day}` : null;
}

function shiftDateKey(key, amount) {
  const [year, month, day] = key.split("-").map(Number);
  const date = new Date(Date.UTC(year, month - 1, day + amount));
  return date.toISOString().slice(0, 10);
}

export function calculateDailyStudyProgress(attempts, targetQuestions, now = new Date()) {
  const target = parseDailyStudyGoalTarget(targetQuestions);
  if (!target.valid) throw new Error(target.error);
  const dailyTotals = new Map();
  for (const attempt of Array.isArray(attempts) ? attempts : []) {
    const day = lagosDateKey(attempt?.submitted_at);
    const total = Number(attempt?.total);
    if (!day || !Number.isInteger(total) || total <= 0) continue;
    dailyTotals.set(day, (dailyTotals.get(day) || 0) + total);
  }
  const today = lagosDateKey(now);
  const yesterday = shiftDateKey(today, -1);
  const completedDays = [...dailyTotals.entries()]
    .filter(([, total]) => total >= target.value)
    .map(([day]) => day)
    .sort();
  const completed = new Set(completedDays);
  let currentStreak = 0;
  let cursor = completed.has(today) ? today : yesterday;
  while (completed.has(cursor)) {
    currentStreak += 1;
    cursor = shiftDateKey(cursor, -1);
  }
  let longestStreak = 0;
  let run = 0;
  let previous = null;
  for (const day of completedDays) {
    run = previous && shiftDateKey(previous, 1) === day ? run + 1 : 1;
    longestStreak = Math.max(longestStreak, run);
    previous = day;
  }
  return {
    target_questions: target.value,
    today_questions: dailyTotals.get(today) || 0,
    today_goal_met: (dailyTotals.get(today) || 0) >= target.value,
    current_streak: currentStreak,
    longest_streak: longestStreak,
    completed_days: completedDays.length,
    today_date: today,
  };
}
