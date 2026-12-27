# EDUKEN Academy + CBT navigation — preview implementation specification

Status: owner-approved direction; preview/non-production work only.
Base inspected: `main` at `1929ff1399cee082829a4093f0c737224d2cd1df`.
Related master tracker: #317. Academy audit/spec: #316.

## Product structure

- Keep one EDUKEN CONSULT website and one shared Google/student identity.
- Main EDUKEN navigation remains focused on admissions, opportunities, news, services and consultation.
- Add an EDUKEN Academy entry point from the main site.
- Within Academy/CBT, use a separate compact mobile hamburger/navigation experience. Do not duplicate authentication, profiles, notifications, question bank, CBT engine, attempt history or achievements.
- Keep Education CBT as a compact expandable/collapsible navigation group, with only one group expanded at a time. The menu must remain short and usable on Android screens.
- Provide a clear “Back to EDUKEN CONSULT” destination.
- Show the navigation to signed-out visitors too. Require the existing shared login only when an account-specific action is selected.

## CBT navigation labels and entitlement badges

Group items into:
1. Examination: CBT Dashboard; Full JAMB Mock; Subject Practice; Premium Question Collections.
2. My Learning: My Results & Performance; CBT History; Extended CBT History; Saved Questions; Detailed Explanations; Weak-topic Recommendations.
3. Academic Resources: Weekly Challenges; Revision Materials; Special Assessments; Courses & Lessons (course access is configured per course in a later phase).
4. Ebook Library: an expandable dropdown with All Ebooks, Mathematics, Biology, Chemistry, Physics, Government, Economics, Literature in English, Use of English, CRS/Other Subjects, and My Purchased Ebooks.

- Display Free/Premium labels beside relevant items for all visitors. Labels are explanatory only; access must be enforced server-side using account entitlements, never by hiding the menu item alone.
- Ebook Library dropdown should expand on click/tap and remain compact, keyboard accessible, and usable on Android-sized screens. Category selection opens a filtered catalogue; All Ebooks opens the full searchable catalogue; My Purchased Ebooks requires the shared signed-in student account.
- The main EDUKEN website should also expose a standalone “Ebooks & Learning Resources” storefront entry point. The store is not exclusive to Academy members; visitors, Free students and Premium students can browse and buy eligible ebooks.

## Approved membership rules

### Free
- 100-question practice tests.
- Two full 180-question JAMB mocks per calendar month.
- Basic results and performance analysis.

### Premium
- ₦1,000 for 1 month, ₦2,500 for 3 months, ₦4,500 for 6 months, and ₦7,500 for 12 months.
- Three-day free trial, manually claimed; no automatic paid conversion.
- Manual renewal initially; no automatic recurring debit.
- Unlimited full 180-question JAMB mocks.
- Unlimited subject practice.
- Detailed question explanations, exclusive Premium question collections, extended CBT history, bookmarks, personalised weak-topic recommendations, weekly academic challenges, exclusive revision materials and special assessment exercises.
- Standard performance analysis remains available to Free and Premium students.
- Do not assume that every course is included in Premium; course access/pricing is configured separately.

Existing users must not be auto-enrolled, auto-charged or lose existing access. Historical CBT results and certificates remain accessible after trial expiry or membership lapse.

## Ebook Store — approved launch specification

### Launch catalogue and prices
- Launch with ebooks containing at least 500 questions and answers only. Do not list short notes or smaller question collections in the initial store.
- Introductory price guidance:
  - Standard subjects (e.g. Biology, Use of English, Government, Economics, Literature, CRS and other standard collections): ₦1,500.
  - Mathematics, Physics and Chemistry: ₦2,000.
  - Exceptional technical collections with detailed worked solutions may be priced at ₦2,500.
- Prices are editable by an authorised admin per ebook; do not automatically price solely by subject if the content/quality differs.
- Show a crossed-out previous price only where it is a genuine previous/established price.
- Store must support catalogue search and subject/category filtering, ebook details, cover, verified question count, description, price, payment state, and secure access after successful payment.
- Add “My Purchased Ebooks” under the shared student account. Visitors may browse and purchase; account sign-in is required to associate purchases and manage access.
- Admin controls should eventually support PDF and cover upload, title/description/subject, verified question count, price, publish/unpublish, genuine promotional price, purchase/payment status and download permissions.
- Only distribute materials EDUKEN owns or is licensed to distribute. Purchased files must not be exposed through unrestricted public PDF URLs.

### Premium ebook entitlement
- Each active Premium subscription period grants one complimentary ebook selection from the eligible Ebook Library catalogue, at no extra charge.
- The student chooses the ebook; the system records the selected ebook, student, subscription period and claim time to prevent duplicate claims in that period.
- Once claimed, the student retains permanent access to that ebook even after Premium expires.
- On a new paid renewal/subscription period, the student becomes eligible to select one additional ebook.
- Other ebooks remain individually purchasable by Free, Premium and non-member customers.
- Premium membership does not automatically unlock every ebook. If an ebook is already claimed, do not charge the student again for that same entitlement.
- Clearly distinguish “Included with Premium — claim your ebook” from paid individual purchases. The claim action must validate active Premium entitlement server-side.

## Certificates and weekly competition

- Weekly CBT recognition remains independent of membership.
- Free and Premium students compete in the same weekly Top 3.
- Each student's best eligible, completed, server-graded 180-question mock in the Monday–Sunday award week is used.
- Premium mock volume is not restricted for certificate fairness; Premium keeps its approved unlimited practice advantage.
- Rank strictly by verified performance, not membership. A higher-scoring Free student ranks above a lower-scoring Premium student.
- Preserve the existing admin approval gate, name snapshot, certificate generation/download and public verification safeguards. Do not expose student scores on certificates or public verification.
- Do not change existing awards or production certificate records as part of this work.

## Student workspace

Reuse the existing student account/dashboard and surface:
- Membership status and trial/renewal state.
- Remaining Free full mocks for the current calendar month (or unlimited status for Premium).
- Start mock and subject practice actions.
- Results and standard performance analysis for everyone.
- Premium-only learning tools with clear upgrade explanation when a Free user opens them.
- Premium ebook selection status, claim action when eligible, and permanent claimed-ebook library.
- Purchased ebooks, existing My Achievements/certificates and notification centre, with correct deep links.
- Daily Free Practice of 10–20 questions, separate from the normal 40/50-question subject-practice selector.
- Mistake Notebook, daily study goals and streaks, question reporting, flashcards, and a limited Free AI Tutor.
- School/Tutorial Centre Dashboard as a separately priced institutional offering, not bundled into individual Premium subscriptions.
- Metered AI usage with strict Free limits; no new paid AI provider or recurring infrastructure cost without separate approval.

## Preview implementation and acceptance gates

1. Map the current App route composition and CBT header/menu before editing; preserve existing public navigation and CBT workflows.
2. Implement navigation/storefront presentation in a feature branch and isolated preview only.
3. Do not add production schema, production data, payment charges, subscriptions or award mutations.
4. Before entitlement backend implementation, inspect the current CBT start/attempt/grading flow and design server-side checks. Never enforce monthly mock counts only in the browser.
5. Before ebook purchase/claim backend implementation, inspect current payment verification and private file storage patterns. Never trust client-supplied payment success, Premium status, ebook ownership or claim period.
6. Test signed-out, Free, Premium, expired-trial and expired-subscription menu/store states; test 100-question practice versus 180-question full mocks; test month boundaries and server-side enforcement.
7. Test ebook purchase confirmation, failed/pending payment, secure download authorization, permanent claimed access after Premium expiry, one claim per subscription period, renewal eligibility, and prevention of duplicate claims.
8. Test Free and Premium weekly certificate ranking with fixture records: higher-scoring Free beats lower-scoring Premium; best eligible weekly score wins; existing approval and name snapshot remain unchanged.
9. Test mobile Android-sized layouts, keyboard/accessibility, menu expansion/collapse, loading/error/empty states, and regression of main-site navigation, shared login, CBT, notifications, results and certificates.
10. Keep changes in draft PR/isolated preview. No merge, production deployment, production DB migration, or live payment/award mutation without separate explicit owner approval.

## Important non-goals for this first preview phase

- No new website or second login system.
- No automatic recurring billing.
- No course catalogue/pricing assumptions.
- No change to existing award records or certificate eligibility history.
- No public hosting of private learning materials.
- No assumption that every ebook is included in Premium; only one selected eligible ebook per subscription period is included.
