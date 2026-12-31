import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const [api, admin, csv] = await Promise.all([
  readFile(new URL('../supabase/functions/eduken-api/index.ts', import.meta.url), 'utf8'),
  readFile(new URL('../src/CbtQuestionBankAdmin.tsx', import.meta.url), 'utf8'),
  readFile(new URL('../public/cbt/batch-41-mathematics-english.csv', import.meta.url), 'utf8'),
]);

test('Batch 41 file contains exactly ten original Mathematics and Use of English questions', () => {
  const rows = csv.trim().split(/\r?\n/);
  assert.equal(rows.length - 1, 10);
  assert.match(rows[0], /source_type/);
  for (const row of rows.slice(1)) assert.match(row, /,original,/);
  assert.equal(rows.slice(1).filter(row => row.includes(',Mathematics,')).length, 6);
  assert.equal(rows.slice(1).filter(row => row.includes(',Use of English,')).length, 4);

  const parseCsvRow = row => row.split(/,(?=(?:[^"]*"[^"]*")*[^"]*$)/);
  const records = rows.slice(1).map(parseCsvRow);
  const countByDifficulty = subject => Object.fromEntries(
    ['easy', 'medium', 'hard', 'very_hard'].map(level => [
      level,
      records.filter(columns => columns[1] === subject && columns[11] === level).length,
    ]),
  );
  assert.deepEqual(countByDifficulty('Mathematics'), {
    easy: 1, medium: 1, hard: 3, very_hard: 1,
  });
  assert.deepEqual(countByDifficulty('Use of English'), {
    easy: 0, medium: 1, hard: 2, very_hard: 1,
  });
});

test('Batch 41 server dry-run is preview-only, exact-file scoped and import locked', () => {
  assert.match(api, /isBatch41Filename/);
  assert.match(api, /body\.dryRun !== true/);
  assert.match(api, /wpktzogarfqrgkirzdpy\.supabase\.co/);
  assert.match(api, /exactly 10 original questions from Mathematics and Use of English/);
  assert.match(api, /writesPerformed: false/);
  assert.match(api, /distributionAdvisory: isBatch41Validation/);
});

test('Batch 41 draft import is a separate explicit-confirmation route restricted to isolated preview', () => {
  assert.ok(api.includes('/api/admin/cbt/batch-41-preview-import'));
  assert.ok(api.includes('confirmPreviewImport !== true'));
  assert.ok(api.includes('Batch 41 draft import is restricted to the isolated preview project'));
  assert.ok(api.includes('subjectCounts["Mathematics"] === 6'));
  assert.ok(api.includes('subjectCounts["Use of English"] === 4'));
  assert.ok(api.includes('.insert(records)'));
  assert.ok(api.includes('status: "draft"'));
  assert.ok(api.includes('published: false'));
  assert.ok(admin.includes('runBatch41PreviewImport'));
  assert.ok(admin.includes('FINAL PREVIEW-ONLY STEP'));
});

test('admin exposes a dedicated no-save control with isolated state', () => {
  assert.match(admin, /Batch 41 — Mathematics &amp; Use of English/);
  assert.match(admin, /Validate Batch 41 only — no save/);
  assert.match(admin, /batch41Rows/);
  assert.match(admin, /dryRun: true/);
});
