# EDUKEN 120-question batch — corrective QA audit

Date: 2026-12-22
Batch: `public/cbt/eduken-next-120-crs-commerce-poa.csv`
Status: staging only; no import, publication, or production deployment.

## Scope
- Christian Religious Studies: 40
- Commerce: 40
- Principles of Accounts: 40
- Total: 120 questions across 17 CSV fields.

## Structural checks
A fresh parse of the current main-branch CSV found 120 rows, exactly 40 per subject, no missing required fields, no invalid answer keys, no empty/repeated options, and no normalized duplicate stems within this batch. The intended per-subject difficulty split is 2 easy, 8 medium, 22 hard, and 8 very hard (5/20/55/20).

## Corrective change
The previous audit note stated Commerce answer positions were evenly distributed, but the actual main-branch CSV was A:16, B:8, C:8, D:8. Six Commerce rows with A as the correct key were adjusted by reordering the four options and moving the key with its unchanged correct-answer text. No question stem, option wording, explanation, or correct-answer meaning was edited.

## Verified answer-key positions after correction
| Subject | A | B | C | D |
|---|---:|---:|---:|---:|
| Christian Religious Studies | 12 | 11 | 9 | 8 |
| Commerce | 10 | 10 | 10 | 10 |
| Principles of Accounts | 11 | 10 | 10 | 9 |

The updated file was fetched back from the branch and its new blob SHA confirmed. This audit verifies structure and answer-position counts only; it does not establish subject accuracy, syllabus coverage, or one-best-answer quality. Qualified subject review remains required before import/publication.
