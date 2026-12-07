# EDUKEN CBT — syllabus coverage remediation plan

Status: **Reviewer working document — no question content changed by this plan.**

Related draft: PR #268  
Current staged file: `new-subjects-50-each.csv`  
Current staged size: 50 questions each for CRS, Commerce and Principles of Accounts.

## Purpose and guardrails

The current 150-question batch passed structural checks, but the provisional syllabus screen found important topic gaps. This plan turns those findings into a practical subject-specialist review checklist.

- Preserve the agreed target of 50 staged questions per subject.
- Do not add a second batch or change the 150 CSV rows automatically.
- Do not import, publish, or write to production.
- A reviewer may recommend replacing a weaker/overlapping item with a gap-covering item, keeping the subject total at 50.
- Every replacement must be checked against the live JAMB IBASS subject syllabus. CRS items must also be tied to the prescribed Bible passage and objective.
- If the reviewer believes all current questions are useful and the gaps cannot be covered through replacement, record that as a separate proposal for owner approval. Do not expand the scope unilaterally.

## Priority review matrix

### Christian Religious Studies (CRS)

| Priority | Coverage area to verify or strengthen | Reviewer action |
|---|---|---|
| High | Jesus' birth and early life; baptism and temptation; miracles; discipleship and the mission of the disciples | Check whether any current item tests these exact objectives; recommend replacements where coverage is missing |
| High | Trials and death of Jesus; Jesus' self-revelation; resurrection-related prescribed passages | Map each relevant item to the exact prescribed passage and objective |
| High | Calls of Isaiah, Ezekiel and Jeremiah; Jonah; religious reforms in Judah | Verify named prophet/reform coverage individually, not as a broad “prophets” label |
| High | Corruption; sexual immorality; greed and its effects | Ensure questions assess the syllabus teaching and its context, not only general moral opinion |
| Medium | Parental responsibility; civic responsibility; dignity of labour; impartiality | Identify precise objective coverage and add/replace items if absent |
| Medium | Effective prayer; second coming | Confirm the prescribed biblical basis and avoid ambiguous theological wording |

**CRS sign-off:** no question should be approved solely because it mentions a broad theme. Record the prescribed passage, objective and answer justification for each item.

### Commerce

| Priority | Coverage area to verify or strengthen | Reviewer action |
|---|---|---|
| High | Occupation; factors of production and their rewards | Check direct coverage of each factor/reward and distinguish occupation from production |
| High | Money and its functions; banking services and challenges; bureau de change | Verify coverage across the distinct syllabus subtopics |
| High | Management principles and organisational structures | Check for actual management concepts, not only general business ownership |
| High | Trade associations and Chambers of Commerce | Ensure both are addressed distinctly where required |
| Medium | Tourism; communication | Check that questions test the syllabus concepts and relevant business applications |
| Medium | Business registration and dissolution; contract and employment law | Verify the legal concepts and terminology against current syllabus expectations |
| Medium | Patents, trademarks and copyright | Test the distinctions between the forms of intellectual-property protection |
| Medium | Second-Tier Securities Market; business environment, pollution and social responsibility | Confirm current terminology and syllabus relevance before retaining or adding items |

**Commerce sign-off:** modern examples are welcome, but the underlying question must assess an identifiable syllabus objective and have one defensible answer.

### Principles of Accounts

| Priority | Coverage area to verify or strengthen | Reviewer action |
|---|---|---|
| High | Petty cash and imprest; cash-book formats and discount treatment | Include practical entries and balancing where prescribed |
| High | Non-profit-making organisation accounts | Check receipts-and-payments and income-and-expenditure treatment where prescribed |
| High | Departmental accounts; branch accounts; joint ventures | Verify each as a separate topic rather than treating them as generic partnership accounting |
| High | Public-sector accounting | Check the relevant public-sector concepts and terminology |
| Medium | Ethics; Nigerian professional and regulatory bodies | Verify names, roles and current relevance using authoritative sources |
| Medium | Accounting information technology | Check practical accounting-system concepts and controls |
| Medium | Accounting ratios and company final-account interpretation | Include interpretation, not just formula recall |

**Accounts sign-off:** independently recompute every numerical answer from the question data. Verify units, rounding, ledger treatment and the explanation, not just the answer letter.

## Required reviewer record

For every staged question, the subject specialist should record:

1. Question ID or stable row identifier.
2. Exact current JAMB syllabus topic/objective.
3. CRS prescribed passage, where applicable.
4. Decision: retain, revise, or replace.
5. Independent answer/key verification.
6. Explanation and terminology check.
7. Any ambiguity, outdated terminology or factual concern.

For every proposed replacement, record the removed item and the replacement item so the subject remains at exactly 50 questions. Re-run the four-option, answer-key, explanation, difficulty-count and duplicate checks after edits.

## Release gate

The batch remains **draft only** until all three subjects have completed specialist review. Before any import or publication, the owner must explicitly approve the reviewed content. No action in this plan authorises production writes, import, publication, deployment or changes to student attempts.

## References

- Official JAMB IBASS e-syllabus portal: https://ibass.jamb.gov.ng/e-syllabus
- CRS topic-heading cross-check: https://jambsyllabus.com/christian-religious-studies/
- Commerce topic-heading cross-check: https://jambsyllabus.com/commerce/
- Principles of Accounts topic-heading cross-check: https://jambsyllabus.com/principles-of-accounts/

The topic-heading pages are secondary cross-checks only. The live official IBASS syllabus remains authoritative.
