# Wounds to Wings — free QA follow-up (11 December 2026)

## Scope
Structural audit of eight staged Wounds to Wings question CSVs in PR #287. Twenty-five new questions have been added in five follow-up batches after OCR review and page-image checks. No paid browser automation was used. No production resources were changed. No paid browser automation was used. No production resources were changed.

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
| **Total** | **60** | **17** |

- All 60 rows are expected to have exactly 17 columns, four non-empty options and a valid A–D answer key; the new batch still needs a fresh structural parse and duplicate scan before sign-off.
- The seven previously audited files had no duplicate stems after case/punctuation normalisation. The new Chapter 2–3 batch must be included in the next combined duplicate scan.
- Updated difficulty totals are **3 Easy, 14 Medium, 33 Hard, 10 Very Hard**.
- Updated answer-key totals are **A: 16, B: 19, C: 16, D: 9**.
- The newest five questions are original items grounded in printed pp. 13–17 and 21–22: Ade's father's lesson about professional preparation, the reality of his father's death, his family circumstances, Simi's educational support and the contrast between praise and practical support.
- All questions remain drafts. Structural checks do not establish editorial approval, definitive distractor quality, or no semantic duplicates in the live Use of English bank.

## Remaining to reach 100
The remaining 40 questions must contribute exactly **2 Easy, 6 Medium, 22 Hard, 10 Very Hard** to reach the approved 5/20/55/20 distribution across 100 questions.

## Latest source expansion — Chapters 2–3
- Added `wounds-to-wings-chapter-2-3-addendum-5.csv` with five original questions based on checked printed pages 13–17 and 21–22.
- These five items are staged only. Run a parser-based 60-row audit, answer-key/explanation verification and exact/semantic duplicate screening before treating the updated counts as final.

## Required release work
1. Complete the remaining 40 questions using direct source-page evidence; do not infer unsupported book details.
2. Run full answer-key/distractor review and semantic duplicate screening against the live Use of English bank.
3. Run the complete importer dry-run before import.
4. Upload the authorised PDF to the isolated private bucket through the admin-only upload screen and test student reading/download with an authorised account. The PDF has not yet been uploaded; authenticated reader testing remains unverified.
5. Keep PR #287 draft until all release gates pass. Production merge/deploy requires separate explicit owner approval.

## Safety
No question was imported or published. No source PDF was committed. No production deployment or production database change was made.
