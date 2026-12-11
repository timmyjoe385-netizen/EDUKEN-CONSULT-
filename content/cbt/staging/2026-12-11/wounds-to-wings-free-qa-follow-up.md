# Wounds to Wings — free QA follow-up (11 December 2026)

## Scope
Read-only structural audit of the four Wounds to Wings question CSVs staged in PR #287. Five additional questions were drafted from the source PDF's printed pages 23–30 after page-level OCR review. No paid browser automation was used. No production resources were changed.

## Results

| File | Rows | Columns per row | Difficulty |
|---|---:|---:|---|
| wounds-to-wings-use-of-english-pilot-20.csv | 20 | 17 | 1 Easy, 4 Medium, 11 Hard, 4 Very Hard |
| wounds-to-wings-chapter-9-addendum-5.csv | 5 | 17 | 0 Easy, 1 Medium, 3 Hard, 1 Very Hard |
| wounds-to-wings-use-of-english-expansion-10.csv | 10 | 17 | 1 Easy, 2 Medium, 5 Hard, 2 Very Hard |
| wounds-to-wings-chapter-3-4-addendum-5.csv | 5 | 17 | 0 Easy, 0 Medium, 3 Hard, 2 Very Hard |
| **Total** | **40** | **17** | **2 Easy, 7 Medium, 22 Hard, 9 Very Hard** |

- All rows in the four files have exactly 17 columns.
- No duplicate question stems were found across the 40 staged rows after case/punctuation normalisation.
- All staged rows use four answer-option columns and the answer key field.
- The previous 35-row answer-position distribution was A: 9, B: 9, C: 9, D: 8. The five new rows add two A keys, two B keys and one C key, giving **A: 11, B: 11, C: 10, D: 8** overall.
- The five new questions are original EDUKEN comprehension/inference/application items grounded in printed pp. 23–30. Their wording is not copied from the book or an official past paper.
- Structural checks do not establish that every item has been editorially approved, that each distractor is unambiguously wrong, or that there are no semantic duplicates in the live Use of English bank.

## Required next actions
1. Completed: rebalanced the original 35 answer positions across A–D by moving option text and updating the key together; preserved each original correct-answer text and explanation.
2. Completed: cleaned duplicated provenance wording in the 10-question expansion.
3. In progress: draft and review the remaining 60 questions to achieve the full 100-item difficulty target: 5 Easy, 20 Medium, 55 Hard, 20 Very Hard. The required remaining distribution is **3 Easy, 13 Medium, 33 Hard, 11 Very Hard**.
4. Run a complete importer dry-run and compare against the live Use of English question bank before import.
5. Authenticated upload/reader/download testing remains unverified. The private PDF has not been uploaded to the isolated bucket. The PR must remain draft until this is tested by an authorised account.

## Post-edit validation

- 40 question rows are staged across four CSVs; all rows have 17 columns.
- Difficulty totals: 2 Easy, 7 Medium, 22 Hard, 9 Very Hard.
- Answer-key totals: A: 11, B: 11, C: 10, D: 8.
- No question stems were added to the existing files; five new source-grounded stems were added in the fourth file.
- The new questions cite printed-page provenance and preserve the source's framing.

## Safety
No question was imported or published. No source PDF was committed. No production deployment, production database change, or merge was performed.
