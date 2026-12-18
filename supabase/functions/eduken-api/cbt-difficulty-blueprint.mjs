const DIFFICULTY_ORDER = ["easy", "medium", "hard", "very_hard"];
const FALLBACK_PRIORITY = ["hard", "medium", "very_hard", "easy"];
const DIFFICULTY_WEIGHTS = { easy: 5, medium: 20, hard: 55, very_hard: 20 };
const EXPANSION_DIFFICULTY_WEIGHTS = { easy: 0, medium: 25, hard: 55, very_hard: 20 };

function calculateDifficultyTargets(total, weights) {
  if (!Number.isInteger(total) || total < 0) throw new TypeError("Question total must be a non-negative integer.");
  const targets = Object.fromEntries(DIFFICULTY_ORDER.map(level => [level, Math.floor(total * weights[level] / 100)]));
  let remaining = total - Object.values(targets).reduce((sum, count) => sum + count, 0);
  const priority = [...DIFFICULTY_ORDER].sort((a, b) => {
    const remainderA = total * weights[a] % 100;
    const remainderB = total * weights[b] % 100;
    return remainderB - remainderA || DIFFICULTY_ORDER.indexOf(a) - DIFFICULTY_ORDER.indexOf(b);
  });
  for (let i = 0; i < remaining; i++) targets[priority[i]]++;
  return targets;
}

export function getDifficultyTargets(total) {
  return calculateDifficultyTargets(total, DIFFICULTY_WEIGHTS);
}

export function getExpansionDifficultyTargets(total) {
  return calculateDifficultyTargets(total, EXPANSION_DIFFICULTY_WEIGHTS);
}

/**
 * Keeps older published banks usable while moving to the approved four-level mix.
 * If a level is under-stocked, its deficit is filled from unused Hard, then Medium,
 * Very Hard and Easy questions. No question is selected more than once.
 */
export function selectDifficultyBalancedQuestions(available, total, shuffle = items => [...items]) {
  if (!Array.isArray(available)) throw new TypeError("Available questions must be an array.");
  const targets = getDifficultyTargets(total);
  const pools = Object.fromEntries(DIFFICULTY_ORDER.map(level => [level, shuffle(available.filter(row => row?.difficulty === level))]));
  const selected = [];
  const selectedIds = new Set();
  const actual = Object.fromEntries(DIFFICULTY_ORDER.map(level => [level, 0]));
  const take = (level, count) => {
    const pool = pools[level];
    let taken = 0;
    while (taken < count && pool.length) {
      const question = pool.shift();
      if (question?.id != null && selectedIds.has(String(question.id))) continue;
      if (question?.id != null) selectedIds.add(String(question.id));
      selected.push(question);
      actual[level]++;
      taken++;
    }
    return taken;
  };

  for (const level of DIFFICULTY_ORDER) take(level, targets[level] || 0);

  let remaining = Math.max(0, total - selected.length);
  for (const level of FALLBACK_PRIORITY) {
    if (!remaining) break;
    const extra = take(level, remaining);
    remaining -= extra;
  }

  if (remaining) {
    const leftovers = shuffle(available.filter(row => row?.id == null || !selectedIds.has(String(row.id))));
    for (const question of leftovers) {
      if (!remaining) break;
      selected.push(question);
      const level = DIFFICULTY_ORDER.includes(question?.difficulty) ? question.difficulty : "medium";
      actual[level]++;
      if (question?.id != null) selectedIds.add(String(question.id));
      remaining--;
    }
  }

  return { questions: shuffle(selected), targets, actual, fallbackUsed: DIFFICULTY_ORDER.some(level => actual[level] < targets[level]), available: available.length };
}


export function validateExpansionDifficultyDistributionBySubject(rows) {
  if (!Array.isArray(rows) || rows.length === 0) {
    return { valid: false, errors: [{ code: "empty_batch", message: "Provide at least one question." }] };
  }
  const groups = new Map();
  rows.forEach((row, index) => {
    const subject = String(row?.subject || "").trim();
    const difficulty = String(row?.difficulty || "").trim().toLowerCase();
    if (!subject) return;
    if (!groups.has(subject)) groups.set(subject, []);
    groups.get(subject).push({ difficulty, row: index + 2 });
  });
  const errors = [];
  for (const [subject, items] of groups) {
    const actual = Object.fromEntries(DIFFICULTY_ORDER.map(level => [level, 0]));
    for (const item of items) {
      if (Object.hasOwn(actual, item.difficulty)) actual[item.difficulty]++;
      else errors.push({ code: "invalid_difficulty_in_batch", subject, row: item.row, difficulty: item.difficulty });
    }
    const expected = getExpansionDifficultyTargets(items.length);
    for (const level of DIFFICULTY_ORDER) {
      if (actual[level] !== expected[level]) {
        errors.push({
          code: "wrong_difficulty_distribution",
          subject,
          level,
          actual: actual[level],
          expected: expected[level],
          subjectTotal: items.length,
        });
      }
    }
  }
  return { valid: errors.length === 0, errors };
}
