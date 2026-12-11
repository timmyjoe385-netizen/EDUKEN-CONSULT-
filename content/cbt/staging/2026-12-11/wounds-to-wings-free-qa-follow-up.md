# Wounds to Wings — free QA follow-up (11 December 2026)

## Scope
The staged Wounds to Wings Use of English set now contains 100 original questions across 16 CSV files in PR #287. Questions were drafted from the uploaded scanned book and checked against available OCR/page text. No paid browser automation was used and no production resources were changed.

## Combined structural audit
- **100 question rows** across 16 CSV files.
- Every row has exactly **17 columns**, four non-empty answer options, a valid A–D answer key, explanation, source reference and provenance/licensing metadata.
- No exact duplicate question stems were found after case/punctuation normalisation.
- Difficulty totals meet the approved blueprint exactly: **5 Easy, 20 Medium, 55 Hard, 20 Very Hard**.
- Current correct-answer positions after partial key-position balancing: **A: 30, B: 33, C: 20, D: 17**. The correct answer text was moved with its key when positions were adjusted; this is structurally consistent, but the distribution remains uneven and should be balanced before publication.
- This is a structural audit, not a full editorial sign-off. Answer correctness, distractor quality, reading-level consistency, source fidelity and semantic duplicates against the live Use of English bank still require human review.

## Staged files
| File | Rows |
|---|---:|
| wounds-to-wings-use-of-english-pilot-20.csv | 20 |
| wounds-to-wings-chapter-9-addendum-5.csv | 5 |
| wounds-to-wings-use-of-english-expansion-10.csv | 10 |
| wounds-to-wings-chapter-3-4-addendum-5.csv | 5 |
| wounds-to-wings-chapters-5-8-addendum-5.csv | 5 |
| wounds-to-wings-chapters-10-11-addendum-5.csv | 5 |
| wounds-to-wings-chapter-11-ending-addendum-5.csv | 5 |
| wounds-to-wings-chapter-2-3-addendum-5.csv | 5 |
| wounds-to-wings-chapter-4-time-management-addendum-5.csv | 5 |
| wounds-to-wings-chapter-4-5-resilience-addendum-5.csv | 5 |
| wounds-to-wings-chapter-3-independence-addendum-5.csv | 5 |
| wounds-to-wings-chapter-9-relationships-addendum-5.csv | 5 |
| wounds-to-wings-chapter-8-aftermath-addendum-5.csv | 5 |
| wounds-to-wings-chapter-5-7-inference-addendum-5.csv | 5 |
| wounds-to-wings-chapter-6-7-character-addendum-5.csv | 5 |
| wounds-to-wings-final-very-hard-addendum-5.csv | 5 |
| **Total** | **100** |

## Required release work
1. Complete an editorial review of every correct answer and explanation against the printed source pages.
2. Improve distractor plausibility and balance correct-answer positions to approximately 25 per option, preserving the correct answer text and explanation.
3. Run semantic duplicate screening against the current live Use of English bank.
4. Run the complete importer dry-run and inspect its row counts/rejections before any import.
5. Upload the authorised PDF to the isolated private bucket through the admin-only upload screen and test reader/download access with an authorised Google-authenticated student account and a logged-out account. The PDF has not been uploaded and this end-to-end test remains outstanding.
6. Rerun all final-head workflows and preview checks. Earlier green workflows on prior commits do not validate the current head.
7. Keep PR #287 draft until all release gates pass. Production merge/deploy requires separate explicit owner approval.

## Safety and release status
No question has been imported or published. No source PDF has been committed to GitHub or uploaded to the bucket. No production deployment or production database change has been made. The PR remains draft and unmerged.
