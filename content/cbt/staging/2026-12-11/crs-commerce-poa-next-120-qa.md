# EDUKEN CBT — corrected 120-question CRS, Commerce and Principles of Accounts batch

Date: 2026-12-11
Status: staged for admin review; not imported or published.

## Contents
- Christian Religious Studies: 40
- Commerce: 40
- Principles of Accounts: 40
- Total: 120

## Difficulty blueprint
Each 40-question subject set matches the approved 5/20/55/20 distribution:
- Easy: 2
- Medium: 8
- Hard: 22
- Very Hard: 8

## Structural validation performed
- Exactly 120 data rows and exactly 40 rows per subject.
- All required import fields are present.
- Each row has four non-empty, distinct options.
- Every answer key is A, B, C or D.
- Every row has an explanation.
- Every difficulty value is one of easy, medium, hard or very_hard.
- No exact/normalised duplicate stems within this 120-row batch.
- No exact/normalised duplicate stems against the staged 2026-12-07 150-question CRS/Commerce/POA batch.

## Answer-key distribution
| Subject | A | B | C | D |
|---|---:|---:|---:|---:|
| Christian Religious Studies | 12 | 11 | 9 | 8 |
| Commerce | 10 | 10 | 10 | 10 |
| Principles of Accounts | 11 | 10 | 10 | 9 |

The Commerce answer-key positions were rebalanced without changing the correct answer text. A fresh parse of the committed CSV confirms the final 40-row Commerce distribution is A:10, B:10, C:10, D:10.

## Review limitations and release gates
- These are original EDUKEN practice questions, not official JAMB past questions.
- Structural checks and text-duplicate checks do not establish subject accuracy, syllabus completeness or one-best-answer quality.
- A qualified subject reviewer must verify each item, including factual claims, accounting calculations and answer explanations.
- Keep all imported items in draft status. Publication remains a separate authenticated admin action.
- No production database changes or student-facing publication are part of this staging commit.


## Final branch audit — 13 December 2026

- Re-parsed the committed 120-row CSV: exactly 40 questions per subject and 17 columns per row.
- Each subject independently meets the 5/20/55/20 blueprint: 2 Easy, 8 Medium, 22 Hard, 8 Very Hard.
- Final answer-key positions are CRS A:12/B:11/C:9/D:8; Commerce A:10/B:10/C:10/D:10; Principles of Accounts A:11/B:10/C:10/D:9.
- All four options are distinct and non-empty on every row; explanations and provenance fields are populated; no normalised duplicate stems were found within this batch.
- This is a structural audit only. Subject-matter correctness, syllabus coverage and one-best-answer quality still require qualified human review before import/publication.
- The batch remains staging-only. No rows were imported or published.
