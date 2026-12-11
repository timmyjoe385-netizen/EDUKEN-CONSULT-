# Wounds to Wings — free QA follow-up (11 December 2026)

## Scope
Read-only structural audit of the three Wounds to Wings question CSVs already staged in PR #287. No paid browser automation was used. No production resources were changed.

## Results

| File | Rows | Columns per row | Difficulty |
|---|---:|---:|---|
| wounds-to-wings-use-of-english-pilot-20.csv | 20 | 17 | 1 Easy, 4 Medium, 11 Hard, 4 Very Hard |
| wounds-to-wings-chapter-9-addendum-5.csv | 5 | 17 | 0 Easy, 1 Medium, 3 Hard, 1 Very Hard |
| wounds-to-wings-use-of-english-expansion-10.csv | 10 | 17 | 1 Easy, 2 Medium, 5 Hard, 2 Very Hard |
| **Total** | **35** | **17** | **2 Easy, 7 Medium, 19 Hard, 7 Very Hard** |

- All rows have exactly 17 columns.
- No duplicate question stems were found within the three staged files after case/punctuation normalisation.
- All staged rows use the four answer-option columns and the answer key field.
- The combined answer-key distribution is **A: 17, B: 10, C: 6, D: 2**. This is materially unbalanced and must be corrected by reordering options while keeping the correct answer text and explanation aligned. Do not merely edit the answer-key letters.
- The 10-question expansion contains duplicated wording in several provenance notes (the printed-page evidence sentence appears twice). This is a metadata cleanup item; it does not change the question content.
- Structural checks do not establish that every item has been editorially approved, that each distractor is unambiguously wrong, or that there are no semantic duplicates in the live Use of English bank.

## Required next actions
1. Rebalance the 35 existing answer positions across A–D by moving option text and updating the key together; re-run key-to-explanation checks after each change.
2. Clean duplicated provenance wording in the 10-question expansion.
3. Draft and review the remaining 65 questions to achieve the full 100-item difficulty target: 5 Easy, 20 Medium, 55 Hard, 20 Very Hard. The required remaining distribution is 3 Easy, 13 Medium, 36 Hard, 13 Very Hard.
4. Run a complete importer dry-run and compare against the live Use of English question bank before import.
5. Authenticated upload/reader/download testing remains unverified. The private PDF has not been uploaded to the isolated bucket. The PR must remain draft until this is tested by an authorised account.

## Safety
No question was imported or published. No source PDF was committed. No production deployment, production database change, or merge was performed.
