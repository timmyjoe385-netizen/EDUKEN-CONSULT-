# Wounds to Wings — free QA follow-up (11 December 2026)

## Scope
The staged Wounds to Wings Use of English set contains 100 original questions across 16 CSV files in PR #287. The uploaded 67-page scanned PDF was reopened for source checking. No paid browser automation was used. No production resources were changed.

## Combined structural audit
- **100 question rows** across 16 CSV files.
- Every row has exactly **17 columns**, four non-empty answer options, a valid A–D answer key, an explanation and source/provenance/licensing metadata.
- No exact duplicate question stems were found after case/punctuation normalisation.
- Difficulty totals meet the approved blueprint exactly: **5 Easy, 20 Medium, 55 Hard, 20 Very Hard**.
- Correct-answer position totals after the final balance pass: **A: 25, B: 25, C: 24, D: 26**. The correct option text was moved together with its key; no answer text or explanation was rewritten during balancing.
- This is a structural audit, not full editorial approval. Each answer/explanation and distractor still needs source-level review.

## Semantic review — corrections made
A manual comparison of the pilot and expansion set found several near-duplicate concepts that an exact-stem check cannot detect. Six overlapping expansion items were replaced with distinct source-based items covering:
- money as a by-product of meaningful work and impact (printed pp. 7–8);
- Picasso's example and developing one's own potential (printed pp. 9–10);
- the father's regret about not spending enough time with his late wife (printed p. 9);
- Jimmy's repeated negative self-talk and attention to the unwanted habit (printed p. 58);
- Ade's reflection on unrealised potential among prisoners (printed p. 60);
- Jimmy's 'Home Away' artwork and hope for a new beginning (printed pp. 56–57).

The updated expansion file passed the combined 17-column parser. These changes preserve the 100-row total and the approved difficulty totals. A broader semantic comparison across all 100 items is still required.

## Staged files
Sixteen CSV files remain staged under `content/cbt/staging/2026-12-11/`, with 100 rows total. The 16 filenames are listed in the PR changed-files tab.

## Environment and live-bank comparison limitation
The Supabase project previously used for isolated testing is named **EDUKEN Wallet Test**. Its public schema contains service, wallet, admissions, notifications and CBT attempt/profile tables, but no live question-bank table. It is therefore not an appropriate source for comparing the 100 staged questions against the production Use of English question bank. Production was not queried or modified. The semantic duplicate check against the live bank remains unverified.

## Required release work
1. Finish a full editorial review of every correct answer and explanation against the printed source pages; inspect distractor plausibility and remove ambiguous items.
2. Balance correct-answer positions to approximately 25 per option, moving each correct option together with its key and preserving answer meaning.
3. Run semantic duplicate screening against the actual production Use of English question bank using an approved read-only/export path. Do not use the unrelated isolated wallet-test project as a substitute.
4. Run the complete importer dry-run and inspect row counts/rejections before any import.
5. Upload the authorised PDF to the isolated private bucket through the admin-only upload screen and test reader/download access with an authorised Google-authenticated student account and a logged-out account. The PDF has not been uploaded and this end-to-end test remains outstanding.
6. Rerun final-head workflows and preview checks. Earlier green workflows on prior commits do not validate the latest head.
7. Keep PR #287 draft until all release gates pass. Production merge/deploy requires separate explicit owner approval.

## Safety and release status
No question has been imported or published. No source PDF has been committed to GitHub or uploaded to the bucket. No production database change or deployment has been made. PR #287 remains draft and unmerged.


## Answer-position balance and current workflow run — 11 December 2026
- Rebalanced the correct-answer positions by moving each correct option text together with its answer key; answer explanations and correctness were not rewritten.
- Re-audited all 16 CSVs: **100 rows**, 17 columns per row, non-empty options and valid keys; no structural errors.
- Difficulty remains exactly **5 Easy, 20 Medium, 55 Hard, 20 Very Hard**.
- Correct-answer positions are now **A: 25, B: 25, C: 24, D: 26** — acceptably balanced.
- The latest branch head at the time of this audit was `f00334d6a4c7cf0b7be9ba9bd7345428c61662d8`. Four workflows were found for this exact head: build, browser checks, wallet SQL integration and Cloudflare build/deploy were still running/pending when checked. Do not treat them as passed until completed.
- Live production question-bank semantic comparison remains unavailable: the isolated `EDUKEN Wallet Test` project has no question-bank table, and production was not queried.
- The PR remains draft and unmerged. No question import/publication, PDF upload, production DB change or production deployment has occurred.


## Workflow completion detail — 11 December 2026
- The workflow set associated with code head `f00334d6a4c7cf0b7be9ba9bd7345428c61662d8` has now completed:
  - Website build: **passed**.
  - Validation/security regression tests: **passed**.
  - Wallet/CBT SQL integration on disposable PostgreSQL: **passed**.
  - Isolated preview Worker deployment: **passed**.
  - Real CBT preview Chromium smoke test: **passed**.
  - Public preview mobile Chromium smoke test: **passed**.
  - Production deployment job: **skipped**.
  - Separate public website Playwright workflow: **cancelled during dependency installation**; its remaining test steps were skipped. This is not a passing browser test.
- These results are for the code head above, not the later documentation-only head. No workflow runs were returned for documentation head `aec946bb6fac0f870bcb7dac511461eb03492439`.
- Importer review: the existing admin import endpoint immediately creates a completed import batch and inserts eligible questions as **drafts**; it is not a dry-run endpoint. No import request was sent. A true no-write dry-run must be added or the importer must be exercised only in the isolated preview database with explicit admin access.
- The source PDF is still absent from the private bucket, so signed reader/download links cannot yet be tested end-to-end.

## Superseding final audit — 13 December 2026
This section supersedes the earlier provisional answer-position counts and workflow-pending notes above.

- Re-fetched all 16 Wounds to Wings CSV files from the current PR head `c5f33544b1807b6148b2ea74cc26836dd255f132` and parsed them together.
- Confirmed **100 question rows** across 16 files; each CSV uses the same 17-column header and every data row has 17 columns.
- Confirmed difficulty totals: **5 Easy, 20 Medium, 55 Hard, 20 Very Hard**.
- Confirmed answer-key positions: **A: 25, B: 25, C: 24, D: 26**.
- This parser audit confirms structure and counts only. It does **not** certify every correct answer, explanation or distractor against the book, nor does it establish semantic uniqueness against the live production question bank.
- Retrieved workflow runs for this exact PR head. All four workflow runs completed successfully: public website Playwright browser checks; build + isolated preview deployment; wallet SQL integration; and the separate build check. Within the build/deploy workflow, `build` and `deploy-preview` passed, while production `deploy` was skipped.
- PR metadata currently reports the pull request as open and draft, but `mergeable=false`. Investigate and resolve the GitHub mergeability/conflict state before any readiness decision; do not merge or deploy as part of this QA update.
- The PDF has still not been uploaded to the private bucket, authenticated student reader/download has not been end-to-end tested, and a no-write importer dry-run plus production-bank semantic duplicate screening remain outstanding.
- No question import or publication, production database mutation, or production deployment was performed.


## Final branch-head verification — 13 December 2026

- Re-fetched all 16 Wounds to Wings CSV files from the current PR branch and independently parsed them: **100 rows**, each with **17 columns**.
- Reconfirmed the exact difficulty blueprint: **5 Easy, 20 Medium, 55 Hard, 20 Very Hard**.
- Reconfirmed answer-key positions: **A:25, B:25, C:24, D:26**.
- Rechecked normalised question stems across all 100 rows: no exact normalised duplicates were found.
- Re-fetched the corrected CRS/Commerce/Principles of Accounts batch: **120 rows**, 40 per subject, with 17 columns. Its separate QA note records the per-subject 5/20/55/20 difficulty blueprint and draft-only status.
- GitHub Actions for final PR head `c5f33544b1807b6148b2ea74cc26836dd255f132` completed successfully: build, validation/security regression, wallet/CBT SQL integration, public browser checks, isolated preview deployment, deployed-preview Chromium smoke tests, mobile Chromium checks and independent guest CBT authentication checks.
- The production deployment job was **skipped**. These results do not represent a production deployment.
- Remaining release gates are still substantive: full editorial/source-page review of all 100 Wounds to Wings items; semantic duplicate comparison against the actual live Use of English bank; actual CSV importer dry-run; upload of the authorised PDF to the isolated private bucket and authenticated/unauthenticated student reader/download tests. The isolated bucket currently has no uploaded book object.
- No questions were imported or published. No production database or production Worker was changed. Keep this PR in draft until the remaining gates are completed.

## Free live-bank duplicate screening (13 December 2026)
- Read-only production query confirmed 371 published Use of English questions at the time of review.
- Compared all 100 staged Wounds to Wings stems against those published stems after lowercase and punctuation/whitespace normalisation: **0 exact normalised matches**.
- A second lexical-overlap screen returned only low-overlap generic question openings (maximum Jaccard score 0.27); the surfaced pairs concern unrelated definitions or generic stems, not the same Wounds to Wings content.
- This screen is a useful duplicate-risk filter, not a substitute for final human semantic review of meaning, answer accuracy and distractor quality. No production rows were changed.


## Source PDF inspection — 13 December 2026
- Located the existing Library source file, **Wounds to Wings PDF (1).pdf**; it is a 67-page PDF of 13,188,119 bytes (about 12.6 MiB), below the reader upload route's 20 MiB limit.
- Rendered and visually inspected the cover and title page. The source is a scanned/image-based book, not a blank or repeated invitation-only PDF; the cover identifies *Wounds to Wings: A Journey of Reclamation and Rise* by Samuel Adekoya.
- OCR inspection of the opening pages identifies Chapter One, “Reality Check,” beginning with a scene involving the narrator's father's medical emergency. Standard PDF text extraction alone does not recover the book body, so a complete source-page review requires OCR/visual page inspection rather than text extraction.
- This confirms the source file is suitable in format and size for the private PDF reader, but does **not** complete the 100-question editorial audit. The PDF remains absent from the isolated private bucket; authenticated upload and student reader/download verification are still outstanding.

## Targeted source-level editorial and importer audit — 14 December 2026

- Compared the staged question wording and answer explanations against the supplied scanned source pages and the manually checked chapter notes. Replaced sixteen items that repeated concepts already tested elsewhere with distinct questions grounded in other verified passages:
  - David's refusal to lend Ade his phone (printed p. 20).
  - Application of the time-bound element in the SMART framework (printed p. 26).
  - Mr Fredrick's practical support that gives Ade time to rest and read (printed p. 29).
  - Mr Gideon's advice to choose a used laptop within Ade's budget (printed p. 18).
  - Mrs Bunmi's challenge to Ade to accept responsibility for his own choices (printed p. 51).
  - The unclear recovered voice recording and the risk of relying on it as evidence (printed p. 43).
  - Ade's father's advice to Jerry about focusing on what he can control (printed p. 7).
  - Ade's interest in colours and the light spectrum as part of his choice of graphic design (printed p. 17).
  - Simi's delivery of Mr Fredrick's invitation after he learns about Ade's circumstances (printed p. 22).
  - Mr Fredrick's warning that time-management methods require discipline (printed p. 26).
  - Mrs Deji's reminder not to judge people by their present position because their future potential may be unseen (printed p. 64).
  - Mr Fredrick's appreciation of Ade's traditional greeting and the value of cultural practices (printed p. 24).
  - Nagoma's distinction between goodwill towards everyone and the deliberate choice of a life partner (printed p. 51).
  - Ade's invitation to Simi to join the prison visit, recognising her contribution to his journey (printed p. 54).
  - Ade's father's explanation that failure while trying can identify where further resilience is needed (printed p. 8).
  - The start of the legal adoption process and its role in Ade's return to education (printed p. 48).
- Corrected the earlier inaccurate provenance reference attached to the former ₦46,000 receipt question; the replacement now cites the verified printed p. 20 passage. The ₦30,000/₦46,000 pay issue remains represented separately in its existing question.
- Rebalanced the answer options without changing the correct answer text. The full 100-question set now has answer-key positions A:25, B:25, C:25, D:25.
- A second concept-overlap pass replaced four additional overlapping items. A remaining lexical cluster around Nagoma's hotel role was retained because its questions test different points: the reason for the temporary security arrangement, his commitment to his mentor and the contrast between appearance and character. This cluster remains open to independent human editorial review.
- Re-parsed all 16 committed Wounds to Wings CSVs: 100 rows, 17 columns per row, four distinct non-empty options, valid A–D keys, explanations and provenance fields. Difficulty remains exactly 5 Easy, 20 Medium, 55 Hard and 20 Very Hard. No exact normalised duplicate stems were found.
- These checks establish structural integrity and a targeted source-level review of the changed items. They do **not** constitute independent editorial certification of every one of the 100 correct answers, explanations and distractors. A complete item-by-item editorial sign-off is still required before import or publication.
- Inspected the importer implementation on this branch. The admin UI sends `dryRun: true`; the API performs validation and read-only existing-fingerprint checks, then returns `writesPerformed: false` before the import-batch insert and question upsert. This confirms the no-write branch exists in source. A real authenticated request against the isolated preview has not yet been executed, so the endpoint dry-run is not marked complete.
- Rechecked the isolated Supabase `student-library` bucket: it exists, is private, accepts PDF only, has a 20 MiB limit, and currently contains zero objects. The supplied source PDF is 67 pages and 13,188,119 bytes, within that limit. The PDF has not been uploaded; authenticated and unauthenticated student reader/download tests remain outstanding.
- The production database and production Worker were not changed. No question was imported or published. Keep the PR in draft; do not merge or deploy to production.

## Updated live-bank duplicate screening — 14 December 2026

- Re-ran the comparison after the 16 source-grounded question replacements, using a read-only query against the active EDUKEN Supabase project and the current published Use of English question rows.
- The current connected project contains **186 published Use of English questions**, not 371. The earlier 371 baseline recorded in the 13 December PR description could not be reproduced from the current active project and must be reconciled against the environment/source used for that earlier count.
- Compared all 100 staged stems with those 186 published stems using Unicode normalisation, case folding, punctuation/spacing normalisation and token overlap screening. Result: **0 exact normalised stem matches** and **0 pairs at token Jaccard ≥ 0.20**.
- This is a read-only screening result. No production question rows were inserted, updated, unpublished or deleted. No staged Wounds to Wings questions were imported.
- The result lowers exact and obvious lexical duplicate risk against the current 186-row baseline, but it does not replace a human semantic review of all question meanings, correct answers and distractors. Keep item-level editorial sign-off outstanding.

## Import-parser regression test added — 14 December 2026

- Added `tests/wounds-to-wings-staging-validation.test.mjs` to the repository's `test:validation` suite.
- The test loads all 16 committed CSV files and runs the actual `parseQuestionImportRows` and `validateDifficultyDistributionBySubject` modules used by the importer.
- It asserts exactly 100 valid draft rows, no parser/fingerprint duplicates, the 5/20/55/20 difficulty mix, 25 correct answers in each A–D position, 17 columns per CSV row and no exact normalised stem duplicates.
- This is a repeatable local/import-parser regression test. It does **not** replace the authenticated API `dryRun: true` request, which still needs to be executed against the isolated preview to verify its database read and no-write response.

## Importer fingerprint screening against both connected databases — 14 December 2026

- Reproduced the exact `fingerprintQuestion` algorithm from `question-bank-validation.mjs` for all 100 staged rows, including the importer's NFKC, lowercase, whitespace and A–D option canonicalisation.
- All 100 staged fingerprints are unique.
- Read-only comparison against `cbt_questions.question_fingerprint` returned **zero matches** in both connected projects: the active EDUKEN project and the isolated EDUKEN Wallet Test project.
- This verifies the importer's exact-fingerprint duplicate check against both connected databases without inserting or updating any rows. It does not run the authenticated HTTP dry-run endpoint or replace broader human semantic review.

## Isolated Edge Function alignment — 14 December 2026

- The first correctly routed signed-out reader check reached the isolated Supabase Edge Function but returned `404 Route not found`, showing that the test project's deployed `eduken-api` was behind the PR branch (version 83).
- Deployed the current PR branch's complete 19-file `eduken-api` function bundle to the isolated EDUKEN Wallet Test project as version 84, retaining `verify_jwt=true`. This changed only the isolated test project; the active production Supabase project and production Worker were not touched.
- The signed-out reader access check must be rerun against version 84 and pass with HTTP 401 or 403 before the reader-access gate can be marked complete.

## Signed-out reader access recheck after Edge Function v84 — 14 December 2026

- Re-ran the isolated preview deployment smoke test after deploying Edge Function v84. The request now targets the actual Supabase Edge Function URL and supplies only the public API key, with no student bearer token.
- The deployed mobile Chromium check passed: the signed-out reader URL request was rejected with HTTP 401/403. The real CBT preview smoke test, deployed public-page/mobile rendering check and isolated guest payment-recovery smoke test also passed. The mobile screenshot artifact uploaded successfully.
- The production deployment job remained skipped. The only workflow still running at this checkpoint is the separate Playwright browser-check workflow; its final result must be recorded before declaring all automated checks complete.
- The PDF remains unuploaded and the authenticated student reading/download flow has not been tested.

## Final automated verification checkpoint — 14 December 2026

- The four PR workflow groups all completed successfully on source/test commit `da0f1a393122490af687914b11076e7881364537`:
  1. EDUKEN build check — passed, including the Wounds to Wings importer-parser regression tests.
  2. Wallet/CBT SQL integration — passed.
  3. Cloudflare preview build/deployment — passed; real CBT preview smoke, mobile public-preview smoke, signed-out reader URL rejection, screenshot upload and isolated guest payment-recovery smoke all passed.
  4. Playwright browser checks — passed, including Deno type-check, API input validation, isolated Supabase CBT API checks, guest start/submit authentication checks and local browser suite.
- The production deployment job was skipped. The current PR head after the final QA-document-only updates is `f49851fd284ad81dad7f76a4f35bcc6c2bc4eb22`; no application code or staged question data changed after the tested source/test commit.
- The isolated preview Edge Function is version 84 with JWT verification enabled. Post-test read-only counts remain 1,863 question rows, 10 import batches and 0 objects in `student-library`; no Wounds to Wings import or PDF upload occurred.
- Automated checks are complete for this checkpoint. Release gates still open: independent editorial approval of every question; an authenticated admin `dryRun: true` request with a verified no-write response; PDF upload to the isolated private bucket; and signed-in student reading/download verification.


## Chapter-label metadata correction — 17 December 2026

- A cross-file audit against the supplied book's contents page found 8 Chapter 9 question rows labelled "The Written Words" (the title of Chapter 8) and 5 Chapter 3 rows labelled "The Tides" rather than "Through the Tides".
- Corrected only the subtopic labels in the affected staged CSVs. Question wording, answer options, answer keys, explanations, provenance page references, difficulty labels and licensing notes were not changed.
- Recount remains 100 rows across 16 CSVs, with the 5/20/55/20 difficulty blueprint and 25/25/25/25 answer-key balance unchanged. These metadata corrections do not constitute editorial approval of question content.


### Additional chapter-to-page alignment — 17 December 2026

- A second audit compared single-page citations with the book's printed chapter boundaries. Three items had been assigned to the preceding chapter even though their cited event occurs in Chapter 8, *The Written Words*: the adoption-process item (printed p. 48) and two courtroom items (printed p. 45).
- Corrected those three subtopic labels to Chapter 8. Multi-chapter evidence ranges remain explicitly cross-chapter where the question genuinely connects events across chapters; those were not forced into a single-page classification.
- No question stem, option, answer key or explanation was changed. These are source-navigation metadata corrections only.

- A further Chapter 7/8 boundary check found the judge-permission-to-testify item cited printed p. 45 (the opening of Chapter 8) while labelled Chapter 7. Its subtopic label was corrected to Chapter 8; the wording and key were unchanged.


### Item-level source correction — 17 December 2026

- Directly rechecked the Chapter 5/6 incident and the recording scene against printed pp. 34–36 and 43. The recording was made when Ade switched on his phone to distract himself outside the hotel; he overheard Dominic and the driver discussing the completed operation. It was not a recording of the earlier threat at Jerry's house.
- Corrected the pilot question stem from "earlier threatening conversation" to "earlier conversation he overheard and recorded outside the hotel". The keyed answer and explanation remain unchanged.


### Further item-level corrections from direct page-image review — 17 December 2026

- Corrected the recording-location stem from "outside the orphanage" to "outside the hotel" (printed pp. 36–37).
- Corrected the Nagoma/employer question to refer to Nagoma's children inheriting Mrs Bunmi's cars, matching her actual question on printed p. 40.
- Corrected the Chapter 11 forgiveness question attribution: the statement about treating people beyond their present position is Ade's response to Mrs Deji's apology, not Mrs Deji's advice (printed p. 64).
- Two Chapter 8 answer keys were wrong despite their explanations identifying the right evidence: the psychological-wound item now keys to the conscience option, and the adoption-offer item now keys to the supportive-family option. The correct answer text was moved with the key; distractors were retained. The option positions were rebalanced so the full 100-item set remains A:25, B:25, C:25, D:25.
- These corrections do not constitute independent teacher approval of the full bank. All 100 items still require final editorial sign-off before import/publication.

- A direct image check of printed p. 47 also corrected the provenance references for the psychological-wound item and Mrs Bunmi's adoption offer. Both events occur on p. 47; the legal adoption process begins on p. 48. The item references now point to the page where the tested event actually occurs.


## Current reconciliation — 25 December 2026

- The latest owner-approved Wounds to Wings mix is **0 Easy, 25 Medium, 55 Hard and 20 Very Hard**. This supersedes earlier 5/20/55/20 totals recorded above; the standard global CBT blueprint is unchanged for other banks.
- The current 100-row set was checked against the supplied scanned pages. Corrections: nine printed-page provenance references; one explanation about the ₦30,000 pay and ₦46,000 foodstuffs receipt; one Chapter 9 inference stem; and one Chapter 7 defence-analysis stem/explanation.
- The old staging test expected 5/20/55/20 and was inconsistent with the latest approved Wounds to Wings set. It is being updated alongside narrowly scoped topic-specific import-validation and practice-selection rules. These exceptions must not affect other subjects or mixed CBT mock selection.
- A consolidated 100-row master CSV now combines the 16 chapter files for a single import/dry-run; a regression test confirms it exactly matches the chapter files and passes the actual import parser. The 100 rows remain draft-only. Independent subject-teacher/editor sign-off, authenticated no-write admin dry-run, private isolated PDF upload and signed-in/signed-out reader acceptance remain release gates. No import, publication, merge or production deployment is authorised by this QA update.
