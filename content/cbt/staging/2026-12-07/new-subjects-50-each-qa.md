## Current release-gate correction — 18 December 2026

The historical CSV split below (3 Easy, 10 Medium, 27 Hard, 10 Very Hard per subject) is accurate for this staged file, but it is **no longer the current import target**. EDUKEN master issue #317 now requires 0 Easy, 13 Medium, 27 Hard and 10 Very Hard for a 50-question subject batch.

This 150-row CRS/Commerce/Principles of Accounts batch is therefore **not import-ready** under the current rule. The existing syllabus coverage remediation document remains in force: do not change these rows automatically. A subject specialist must replace or revise the nine easy items, address the documented syllabus gaps, independently verify answers/explanations, and rerun the structural and duplicate checks. The batch remains draft-only and unimported.

---

# EDUKEN CBT — 50-question new-subject staging batch

Status: **Draft for editorial review only — not imported or published.**

CSV: `new-subjects-50-each.csv`.

This branch now contains 50 original questions each for Christian Religious Studies, Commerce and Principles of Accounts (150 total). The batch completes the planned content staging target for these three subjects.

| Subject | Staged | Difficulty distribution | Answer-key distribution |
|---|---:|---|---|
| Christian Religious Studies | 50 | 3 Easy, 10 Medium, 27 Hard, 10 Very Hard | A: 13, B: 13, C: 13, D: 11 |
| Commerce | 50 | 3 Easy, 10 Medium, 27 Hard, 10 Very Hard | A: 11, B: 15, C: 13, D: 11 |
| Principles of Accounts | 50 | 3 Easy, 10 Medium, 27 Hard, 10 Very Hard | A: 14, B: 14, C: 14, D: 8 |

## Validation performed

- 150 total rows; exactly 50 per subject.
- Each row has four distinct options, one valid A–D answer key, an explanation and a provisional difficulty label.
- No exact/normalised duplicate stems within the 150-question staged batch.
- Read-only exact/normalised comparison against the 300 currently published questions in these three subjects returned no duplicate stems.
- Numerical accounting examples and answer explanations received an editorial consistency pass. The new partnership-ratio item was checked: old partners retain 1/2 and 3/10, while the incoming partner receives 1/5, giving 5:3:2.
- A deeper editorial pass found and corrected two answer-key mismatches in Principles of Accounts: the weighted-average inventory item now keys to C (₦560), and the interest-on-drawings item now keys to A (an appropriation credited to the partnership).
- Two near-duplicate Commerce items were replaced: a second bonded-warehouse question was replaced with a certificate-of-origin question, and a repeated containerisation question was replaced with a cash-and-carry wholesaling question.
- The revised Commerce items were checked for a single defensible answer and matching explanations; the two corrected Accounts keys now agree with their calculations/accounting treatment.
- Answer positions are reasonably spread across A–D; the per-subject counts are listed above.
- A final independent CSV recount found one Commerce difficulty label and two answer-key distribution summaries that needed alignment. The caveat-emptor definition item was reclassified from hard to medium; the CSV now matches the agreed 3/10/27/10 mix for all three subjects. The answer-key counts above now reflect the actual CSV rows.

## Review limitations

- Difficulty labels are provisional editorial classifications, not psychometrically calibrated.
- Automated stem comparison cannot detect every conceptual overlap or factual error.
- A qualified subject specialist must verify syllabus coverage, facts, calculations and answer keys against the current JAMB syllabus before publication.
- This is original EDUKEN-written practice content; no past-paper wording is intentionally reproduced. Human editorial and licensing review remains required.

## Release and safety notes

- No production database records were changed.
- No student attempts were modified.
- This PR is for content review only. Do not import or publish until specialist review is complete and the owner explicitly approves release.

Official syllabus reference: https://ibass.jamb.gov.ng/e-syllabus

## Provisional JAMB syllabus coverage review

The staged batch was compared at topic-area level with the current subject syllabus topic headings surfaced through the JAMB IBASS portal and the corresponding syllabus topic lists. This is a coverage screen, not a formal JAMB endorsement or a substitute for checking each objective and prescribed Bible passage in the actual syllabus PDFs.

### Christian Religious Studies (50 questions)

- Stronger representation: covenant and Exodus narratives; leadership and the monarchy; prophets and social justice; selected teachings and parables of Jesus; resurrection, early church and selected Pauline teaching.
- Thin or absent representation requiring attention in a future balanced bank: parental responsibility; greed and its effects; religious reforms in Judah; Jonah; the specific calls of Isaiah, Ezekiel and Jeremiah; Jesus' birth and early life; baptism and temptation; miracles; discipleship; mission of the disciples; the trials and death of Jesus; Jesus' self-revelation; civic responsibility; dignity of labour; second coming; impartiality; effective prayer; corruption; sexual immorality.
- Some staged items may touch a broad theme without assessing the specific JAMB-prescribed passages or objectives. A CRS specialist must map every item to its exact syllabus passage and objective.

### Commerce (50 questions)

- Stronger representation: trade and distribution; purchase/trade documentation; insurance; pricing and marketing; foreign trade; stock exchange; business finance and forms of business; transport, warehousing and consumer protection.
- Thin or absent representation requiring attention in a future balanced bank: occupation; the full range of production factors and rewards; trade associations and Chambers of Commerce; money and its functions; management principles and organisational structures; tourism; communication; banking services and challenges; business registration and dissolution; bureau de change; the Second-Tier Securities Market; contract and employment law; patents, trademarks and copyright; business environment and pollution/social responsibility.
- Several items are applied to modern examples; the specialist reviewer should confirm that they test the listed syllabus objectives rather than general business knowledge alone.

### Principles of Accounts (50 questions)

- Stronger representation: double entry and errors; accounting concepts; bank reconciliation; sole-trader final accounts; stock valuation; control accounts; incomplete records; manufacturing basics; partnership and company accounts.
- Thin or absent representation requiring attention in a future balanced bank: ethics and Nigerian professional/regulatory bodies; petty cash and imprest; full cash-book formats and discount treatment; non-profit-making organisation accounts; departmental accounts; branch accounts; joint ventures; public-sector accounting; accounting information technology; accounting ratios and company final-account interpretation.
- The current 50-question sample is notably concentrated in conventional bookkeeping calculations and does not yet provide balanced coverage of all 18 syllabus areas.

### Release decision

The batch meets the agreed size and structural checks, but **must not be described as a complete or syllabus-balanced 50-question bank for any of these subjects**. Before release, a subject specialist should:
1. verify each question against the exact current syllabus objectives and source passages;
2. review the thin/absent areas above and decide which items should be replaced or whether a separate supplementary batch is required;
3. independently validate all keys, explanations, calculations and terminology.

Official syllabus entry point: https://ibass.jamb.gov.ng/e-syllabus

Topic-heading cross-checks used for this provisional review:
- CRS: https://jambsyllabus.com/christian-religious-studies/
- Commerce: https://jambsyllabus.com/commerce/
- Principles of Accounts: https://jambsyllabus.com/principles-of-accounts/

The topic-list pages identify themselves as based on JAMB IBASS. The official IBASS portal remains the controlling source; reviewers should open the live subject PDFs there before sign-off.
