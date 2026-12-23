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

Display Free/Premium labels beside the relevant items for all visitors. Labels are explanatory only; access must be enforced server-side using account entitlements, never by hiding the menu item alone.

## Approved membership rules

### Free
- 100-question practice tests.
- Two full 180-question JAMB mocks per calendar month.
- Basic results and performance analysis.

### Premium
- ₦1,500/month, manually renewed; no automatic recurring debit.
- Five-day trial.
- Unlimited full 180-question JAMB mocks.
- Unlimited subject practice.
- Detailed question explanations, exclusive Premium question collections, extended CBT history, bookmarks, personalised weak-topic recommendations, weekly academic challenges, exclusive revision materials and special assessment exercises.
- Standard performance analysis remains available to Free and Premium students.
- Do not assume that every course is included in Premium; course access/pricing is configured separately.

Existing users must not be auto-enrolled, auto-charged or lose existing access. Historical CBT results and certificates remain accessible after trial expiry or membership lapse.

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
- Existing My Achievements/certificates and notification centre, with correct deep links.

## Preview implementation and acceptance gates

1. Map the current App route composition and CBT header/menu before editing; preserve existing public navigation and CBT workflows.
2. Implement navigation/landing/dashboard presentation in a feature branch and isolated preview only.
3. Do not add production schema, production data, payment charges, subscriptions or award mutations.
4. Before entitlement backend implementation, inspect the current CBT start/attempt/grading flow and design server-side checks. Never enforce monthly mock counts only in the browser.
5. Test signed-out, Free, Premium, expired-trial and expired-subscription menu states; test 100-question practice versus 180-question full mocks; test month boundaries and server-side enforcement.
6. Test Free and Premium weekly certificate ranking with fixture records: higher-scoring Free beats lower-scoring Premium; best eligible weekly score wins; existing approval and name snapshot remain unchanged.
7. Test mobile Android-sized layouts, keyboard/accessibility, menu expansion/collapse, loading/error/empty states, and regression of main-site navigation, shared login, CBT, notifications, results and certificates.
8. Keep changes in draft PR/isolated preview. No merge, production deployment, production DB migration, or live payment/award mutation without separate explicit owner approval.

## Important non-goals for this first navigation phase

- No new website or second login system.
- No automatic recurring billing.
- No course catalogue/pricing assumptions.
- No change to existing award records or certificate eligibility history.
- No public hosting of private learning materials.
