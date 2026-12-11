# Wounds to Wings — free QA follow-up (11 December 2026)

## Scope
Structural audit of seven staged Wounds to Wings question CSVs in PR #287. Twenty new questions have been added in four follow-up batches after OCR review of source pages. No paid browser automation was used. No production resources were changed.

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
| **Total** | **55** | **17** |

- All 55 rows have exactly 17 columns, four non-empty options and a valid A–D answer key.
- No duplicate question stems were found across the seven files after case/punctuation normalisation.
- Difficulty totals are **2 Easy, 13 Medium, 31 Hard, 9 Very Hard**.
- Answer-key totals are **A: 15, B: 17, C: 15, D: 8**.
- The latest five questions are original comprehension/inference items grounded in printed p. 64–65, including the ending's forgiveness, Jimmy's later message and Uncle Deji's regret.
- All questions remain drafts. Structural checks do not establish editorial approval, definitive distractor quality, or no semantic duplicates in the live Use of English bank.

## Remaining to reach 100
The remaining 45 questions must contribute exactly **3 Easy, 7 Medium, 24 Hard, 11 Very Hard** to reach the approved 5/20/55/20 distribution across 100 questions.

## Required release work
1. Complete the remaining 45 questions using direct source-page evidence; do not infer unsupported book details.
2. Run full answer-key/distractor review and semantic duplicate screening against the live Use of English bank.
3. Run the complete importer dry-run before import.
4. Upload the authorised PDF to the isolated private bucket through the admin-only upload screen and test student reading/download with an authorised account. The PDF has not yet been uploaded; authenticated reader testing remains unverified.
5. Keep PR #287 draft until all release gates pass. Production merge/deploy requires separate explicit owner approval.

## Safety
No question was imported or published. No source PDF was committed. No production deployment or production database change was made.
