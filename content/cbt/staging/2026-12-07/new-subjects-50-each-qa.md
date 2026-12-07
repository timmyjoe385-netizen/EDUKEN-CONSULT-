# EDUKEN CBT — 50-question new-subject staging batch

Status: **Draft for editorial review only — not imported or published.**

CSV: `new-subjects-50-each.csv`.

This branch now contains 50 original questions each for Christian Religious Studies, Commerce and Principles of Accounts (150 total). The batch completes the planned content staging target for these three subjects.

| Subject | Staged | Difficulty distribution | Answer-key distribution |
|---|---:|---|---|
| Christian Religious Studies | 50 | 3 Easy, 10 Medium, 27 Hard, 10 Very Hard | A: 13, B: 13, C: 13, D: 11 |
| Commerce | 50 | 3 Easy, 10 Medium, 27 Hard, 10 Very Hard | A: 12, B: 14, C: 13, D: 11 |
| Principles of Accounts | 50 | 3 Easy, 10 Medium, 27 Hard, 10 Very Hard | A: 13, B: 15, C: 13, D: 9 |

## Validation performed

- 150 total rows; exactly 50 per subject.
- Each row has four distinct options, one valid A–D answer key, an explanation and a provisional difficulty label.
- No exact/normalised duplicate stems within the 150-question staged batch.
- Read-only exact/normalised comparison against the 300 currently published questions in these three subjects returned no duplicate stems.
- Numerical accounting examples and answer explanations received an editorial consistency pass. The new partnership-ratio item was checked: old partners retain 1/2 and 3/10, while the incoming partner receives 1/5, giving 5:3:2.
- Answer positions are reasonably spread across A–D; the per-subject counts are listed above.

## Review limitations

- Difficulty labels are provisional editorial classifications, not psychometrically calibrated.
- Automated stem comparison cannot detect every conceptual overlap or factual error.
- A qualified subject specialist must verify syllabus coverage, facts, calculations and answer keys against the current JAMB syllabus before publication.
- This is original EDUKEN-written practice content; no past-paper wording is intentionally reproduced. Human editorial and licensing review remains required.

## Release and safety notes

- No production database records were changed.
- No student attempts were modified.
- This PR is for content review only. Do not import or publish until specialist review is complete and the owner explicitly approves release.

Official syllabus reference: https://ibass.jamb.gov.ng/e-syllabus
