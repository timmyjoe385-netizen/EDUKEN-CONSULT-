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
| Commerce | 16 | 8 | 8 | 8 |
| Principles of Accounts | 11 | 10 | 10 | 9 |

The Commerce answer-key positions have been rebalanced without changing the correct answer text. The revised distribution is A: 10, B: 10, C: 10, D: 10. A script check confirmed 40 Commerce rows and preserved the original correct answer text on every row.

## Review limitations and release gates
- These are original EDUKEN practice questions, not official JAMB past questions.
- Structural checks and text-duplicate checks do not establish subject accuracy, syllabus completeness or one-best-answer quality.
- A qualified subject reviewer must verify each item, including factual claims, accounting calculations and answer explanations.
- Keep all imported items in draft status. Publication remains a separate authenticated admin action.
- No production database changes or student-facing publication are part of this staging commit.
