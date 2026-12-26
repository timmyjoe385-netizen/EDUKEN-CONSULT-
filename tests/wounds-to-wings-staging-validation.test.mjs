import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { dirname, resolve } from "node:path";
import { parseQuestionImportRows } from "../supabase/functions/eduken-api/question-bank-validation.mjs";
import { validateDifficultyDistributionBySubject } from "../supabase/functions/eduken-api/cbt-difficulty-blueprint.mjs";

const here = dirname(fileURLToPath(import.meta.url));
const staging = resolve(here, "../content/cbt/staging/2026-12-11");
const files = [
  "wounds-to-wings-chapter-11-ending-addendum-5.csv",
  "wounds-to-wings-chapter-2-3-addendum-5.csv",
  "wounds-to-wings-chapter-3-4-addendum-5.csv",
  "wounds-to-wings-chapter-3-independence-addendum-5.csv",
  "wounds-to-wings-chapter-4-5-resilience-addendum-5.csv",
  "wounds-to-wings-chapter-4-time-management-addendum-5.csv",
  "wounds-to-wings-chapter-5-7-inference-addendum-5.csv",
  "wounds-to-wings-chapter-6-7-character-addendum-5.csv",
  "wounds-to-wings-chapter-8-aftermath-addendum-5.csv",
  "wounds-to-wings-chapter-9-addendum-5.csv",
  "wounds-to-wings-chapter-9-relationships-addendum-5.csv",
  "wounds-to-wings-chapters-10-11-addendum-5.csv",
  "wounds-to-wings-chapters-5-8-addendum-5.csv",
  "wounds-to-wings-final-very-hard-addendum-5.csv",
  "wounds-to-wings-use-of-english-expansion-10.csv",
  "wounds-to-wings-use-of-english-pilot-20.csv",
];

function parseCsv(source) {
  const rows = [];
  let row = [];
  let field = "";
  let quoted = false;
  for (let i = 0; i < source.length; i++) {
    const char = source[i];
    if (char === '"' && quoted && source[i + 1] === '"') {
      field += '"';
      i++;
    } else if (char === '"') {
      quoted = !quoted;
    } else if (char === "," && !quoted) {
      row.push(field);
      field = "";
    } else if ((char === "\n" || char === "\r") && !quoted) {
      if (char === "\r" && source[i + 1] === "\n") i++;
      row.push(field);
      if (row.some(value => value.trim())) rows.push(row);
      row = [];
      field = "";
    } else {
      field += char;
    }
  }
  row.push(field);
  if (row.some(value => value.trim())) rows.push(row);
  return rows;
}

async function loadStagedQuestions() {
  const questions = [];
  const counts = [];
  for (const filename of files) {
    const source = await readFile(resolve(staging, filename), "utf8");
    const parsed = parseCsv(source);
    const headers = parsed.shift();
    assert.ok(headers, filename + " must have a header row");
    counts.push(parsed.length);
    for (const cells of parsed) {
      assert.equal(cells.length, 17, filename + " must retain the 17-column import template");
      questions.push(Object.fromEntries(headers.map((header, index) => [header, cells[index] ?? ""])));
    }
  }
  return { questions, counts };
}

const staged = await loadStagedQuestions();
const importRows = staged.questions.map(row => ({
  exam_type: row.exam_type || "JAMB",
  subject: row.subject,
  topic: row.topic,
  subtopic: row.subtopic,
  question_text: row.question_text,
  options: { A: row.option_A, B: row.option_B, C: row.option_C, D: row.option_D },
  correct_option: row.correct_option,
  explanation: row.explanation,
  difficulty: row.difficulty || "medium",
  source_type: row.source_type || "original",
  source_name: row.source_name,
  source_year: row.source_year,
  provenance_notes: row.provenance_notes,
  licensing_notes: row.licensing_notes,
}));
const prepared = parseQuestionImportRows(importRows);

test("all 100 staged Wounds to Wings rows pass the actual question-bank import parser", () => {
  assert.equal(staged.questions.length, 100);
  assert.deepEqual(staged.counts, [5, 5, 5, 5, 5, 5, 5, 5, 5, 5, 5, 5, 5, 5, 10, 20]);
  assert.equal(prepared.totalRows, 100);
  assert.equal(prepared.valid.length, 100);
  assert.deepEqual(prepared.errors, []);
  assert.ok(prepared.valid.every(item => item.question.status === "draft"));
});

test("the staged bank follows the approved Wounds to Wings topic-specific 0/25/55/20 difficulty allocation", () => {
  const distribution = validateDifficultyDistributionBySubject(prepared.valid.map(item => item.question));
  assert.equal(distribution.valid, true, JSON.stringify(distribution.errors));
  const counts = prepared.valid.reduce((result, item) => {
    result[item.question.difficulty] = (result[item.question.difficulty] || 0) + 1;
    return result;
  }, {});
  assert.deepEqual(counts, { medium: 25, hard: 55, very_hard: 20 });
});

test("single-page source references agree with the chapter printed-page boundaries", () => {
  const bounds = {
    1: [4, 11], 2: [12, 15], 3: [16, 22], 4: [23, 30], 5: [31, 36],
    6: [37, 40], 7: [41, 44], 8: [45, 48], 9: [49, 54], 10: [55, 60], 11: [61, 65],
  };
  for (const row of staged.questions) {
    const chapter = Number(row.subtopic.match(/Ch\.\s*(\d+)/i)?.[1]);
    const singlePage = row.provenance_notes.match(/printed p\.\s*(\d+)\./i);
    if (!singlePage) continue; // Multi-page evidence may intentionally cross chapter boundaries.
    const range = bounds[chapter];
    assert.ok(range, "chapter number must be recognised: " + row.subtopic);
    const page = Number(singlePage[1]);
    assert.ok(page >= range[0] && page <= range[1],
      row.question_text + " cites printed p. " + page + " outside Chapter " + chapter + ".");
  }
});

test("corrected source-page references match the printed page numbers in the supplied scan", () => {
  const expected = new Map([
    ["Nagoma's loud reaction when Zani is called to testify is narratively important because it", "Original narrative-function item; evidence: printed p. 42."],
    ["Ade's decision to testify is presented as a moral choice because he weighs", "Original ethical-inference item; evidence: printed p. 44."],
    ["The courtroom's change in atmosphere after the audio recording is played functions chiefly to", "Original scene-analysis item; evidence: printed p. 44."],
    ["Nagoma's explanation that he took over the gateman's duties because of threats surrounding the hotel helps the reader understand", "Original plot-context item; evidence: printed p. 40."],
    ["The judge's permission for Ade to testify after he volunteers his evidence is significant to the scene because it", "Original procedural/narrative inference item; evidence: printed p. 44."],
    ["Nagoma's distress when Miss Zani enters the witness stand is best explained by his feeling that", "Original character-inference item; evidence: printed p. 42."],
    ["Nagoma's qualification that loving someone does not require accepting that person's indiscipline distinguishes", "Original conceptual-inference item; evidence: printed p. 51."],
    ["The defence's explanation for Mrs Bunmi having the drink replaced is intended to counter the prosecution's attempt to portray the action as", "Original argument-analysis item; evidence: printed p. 42."],
    ["The contrast between the prosecution's use of Miss Zani's presence at the event and Nagoma's reaction to her suggests that", "Original comparative-inference item; evidence: printed p. 42."],
  ]);
  for (const [prefix, provenance] of expected) {
    const row = staged.questions.find(item => item.question_text.startsWith(prefix));
    assert.ok(row, "expected question is present: " + prefix);
    assert.equal(row.provenance_notes, provenance, prefix);
  }
});

test("the consolidated 100-question master CSV matches all 16 chapter files and passes import validation", async () => {
  const source = await readFile(resolve(staging, "wounds-to-wings-100-question-master.csv"), "utf8");
  const parsed = parseCsv(source);
  const headers = parsed.shift();
  assert.deepEqual(headers, Object.keys(staged.questions[0]));
  assert.equal(parsed.length, 100);
  const expectedRows = staged.questions.map(row => headers.map(header => row[header] ?? ""));
  const questionIndex = headers.indexOf("question_text");
  const byQuestion = (rows) => [...rows].sort((left, right) => left[questionIndex].localeCompare(right[questionIndex]));
  assert.deepEqual(byQuestion(parsed), byQuestion(expectedRows));
  const masterRows = parsed.map(cells => Object.fromEntries(headers.map((header, index) => [header, cells[index] ?? ""])));
  const masterImport = parseQuestionImportRows(masterRows.map(row => ({
    exam_type: row.exam_type || "JAMB",
    subject: row.subject,
    topic: row.topic,
    subtopic: row.subtopic,
    question_text: row.question_text,
    options: { A: row.option_A, B: row.option_B, C: row.option_C, D: row.option_D },
    correct_option: row.correct_option,
    explanation: row.explanation,
    difficulty: row.difficulty || "medium",
    source_type: row.source_type || "original",
    source_name: row.source_name,
    source_year: row.source_year,
    provenance_notes: row.provenance_notes,
    licensing_notes: row.licensing_notes,
  })));
  assert.equal(masterImport.valid.length, 100);
  assert.deepEqual(masterImport.errors, []);
  assert.equal(validateDifficultyDistributionBySubject(masterImport.valid.map(item => item.question)).valid, true);
});

test("answer positions remain balanced and staged stems are unique after normalisation", () => {
  const answerCounts = prepared.valid.reduce((result, item) => {
    result[item.question.correct_option] = (result[item.question.correct_option] || 0) + 1;
    return result;
  }, {});
  assert.deepEqual(answerCounts, { A: 25, B: 25, C: 25, D: 25 });
  const normalize = value => String(value || "").normalize("NFKC").toLowerCase()
    .replace(/[“”‘’]/g, "'").replace(/[^a-z0-9]+/g, " ").trim().replace(/\s+/g, " ");
  const stems = prepared.valid.map(item => normalize(item.question.question_text));
  assert.equal(new Set(stems).size, 100, "normalised question stems must be unique");
});
