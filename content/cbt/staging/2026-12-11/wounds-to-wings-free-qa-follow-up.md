# Wounds to Wings — free QA follow-up (11 December 2026)

## Scope
Structural audit of ten staged Wounds to Wings question CSVs in PR #287. Thirty-five new questions have been added in seven follow-up batches after OCR review and page-image checks. No paid browser automation was used. No production resources were changed. No paid browser automation was used. No production resources were changed.

## Results

| File | Rows | Columns per row |
|---|---:|---:|
| wounds-to-wings-use-of-english-pilot-20.csv | 20 | 17 |
| wounds-to-wings-chapter-9-addendum-5.csv | 5 | 17 |
| wounds-to-wings-use-of-english-expansion-10.csv | 10 | 17 |
| wounds-to-wings-chapter-3-4-addendum-5.csv | 5 | 17 |
| wounds-to-wings-chapters-5-8-addendum-5.csv | 5 | 17 |
| wounds-to-wings-chapters-10-11-addendum-5.csv | 5 | 17 |
| wounds-to-wings-chapter-11-ending-addendum-5.csv | 5 | 17 |
| wounds-to-wings-chapter-2-3-addendum-5.csv | 5 | 17 |
| wounds-to-wings-chapter-4-time-management-addendum-5.csv | 5 | 17 |
| wounds-to-wings-chapter-4-5-resilience-addendum-5.csv | 5 | 17 |
| **Total** | **70** | **17** |

- Re-parsed all eight CSVs after correcting a missing `source_type=original` field in the new batch. All 70 rows now have exactly 17 columns, four non-empty options, a valid A–D key and the required source/provenance metadata.
- No duplicate stems were found across all 70 rows after case/punctuation normalisation.
- Updated difficulty totals are **4 Easy, 17 Medium, 37 Hard, 12 Very Hard**.
- Updated answer-key totals are **A: 19, B: 24, C: 18, D: 9**.
- The newest five questions are original items grounded in printed pp. 13–17 and 21–22: Ade's father's lesson about professional preparation, the reality of his father's death, his family circumstances, Simi's educational support and the contrast between praise and practical support.
- All questions remain drafts. Structural checks do not establish editorial approval, definitive distractor quality, or no semantic duplicates in the live Use of English bank.

## Remaining to reach 100
The remaining 30 questions must contribute exactly **1 Easy, 3 Medium, 18 Hard, 8 Very Hard** to reach the approved 5/20/55/20 distribution across 100 questions.

## Latest source expansion — Resilience and gratitude
- Added `wounds-to-wings-chapter-4-5-resilience-addendum-5.csv` with five original metaphor, character-development and inference items grounded in printed pp. 28–31 and 37–39.
- Repaired one CSV quoting issue found by the combined parser. Re-audit confirms all 70 rows have exactly 17 columns, non-empty options, valid keys and required metadata; no exact duplicate stems.
- New batch allocation: 2 Medium, 2 Hard and 1 Very Hard.

## Latest source expansion — Chapter 4
- Added `wounds-to-wings-chapter-4-time-management-addendum-5.csv` with five original comprehension, analogy and inference items grounded in printed pp. 24–26.
- Re-parsed all nine CSVs: 65 rows, 17 columns each, four non-empty options, valid A–D keys and required provenance metadata; no exact duplicate stems after case/punctuation normalisation.
- The new batch's difficulty allocation is 1 Easy, 1 Medium, 2 Hard and 1 Very Hard.

## Latest source expansion — Chapters 2–3
- Added `wounds-to-wings-chapter-2-3-addendum-5.csv` with five original questions based on checked printed pages 13–17 and 21–22.
- These five items are staged only. Structural validation and exact-stem duplicate screening are complete; editorial answer/distractor review and semantic duplicate screening against the live Use of English bank remain outstanding.

## Required release work
1. Complete the remaining 30 questions using direct source-page evidence; do not infer unsupported book details.
2. Run full answer-key/distractor review and semantic duplicate screening against the live Use of English bank.
3. Run the complete importer dry-run before import.
4. Upload the authorised PDF to the isolated private bucket through the admin-only upload screen and test student reading/download with an authorised account. The PDF has not yet been uploaded; authenticated reader testing remains unverified.
5. Keep PR #287 draft until all release gates pass. Production merge/deploy requires separate explicit owner approval.

## Safety
No question was imported or published. No source PDF was committed. No production deployment or production database change was made.
