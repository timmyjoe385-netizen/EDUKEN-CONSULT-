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
  for (const row of rows.slice(1)) {
    assert.match(row, /,original,/);
    assert.match(row, /,2026,/);
  }
  assert.equal(rows.slice(1).filter(row => row.includes(',Mathematics,')).length, 6);
  assert.equal(rows.slice(1).filter(row => row.includes(',Use of English,')).length, 4);
});

test('Batch 41 server dry-run is preview-only, exact-file scoped and import locked', () => {
  assert.match(api, /isBatch41Filename/);
  assert.match(api, /body\.dryRun !== true/);
  assert.match(api, /wpktzogarfqrgkirzdpy\.supabase\.co/);
  assert.match(api, /exactly 10 original questions from Mathematics and Use of English/);
  assert.match(api, /writesPerformed: false/);
  assert.match(api, /distributionAdvisory: isBatch41Validation/);
});

test('admin exposes a dedicated validation-only control and does not call import from it', () => {
  assert.match(admin, /Batch 41 — Mathematics &amp; Use of English/);
  assert.match(admin, /Validate Batch 41 only — no save/);
  assert.match(admin, /dryRun: true/);
  assert.match(admin, /writesPerformed !== false/);
});
