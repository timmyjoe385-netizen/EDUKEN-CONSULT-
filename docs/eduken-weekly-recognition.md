# EDUKEN Weekly CBT Recognition & Certificates

**Combined PR branch:** `feat/eduken-alerts-unified-notifications`  
**Status:** integrated into PR #258; production deployment not authorised.

## Confirmed decisions

- Only weekly Top 3 receive official PDF certificates.
- Each winner receives private congratulations and a certificate link.
- A public weekly Top 3 announcement is also published on EDUKEN.
- Students confirm their full certificate name before their first certificate.
- Public leaderboard and public announcement continue to use CBT username/display name, not private real name.
- Certificate design is the user's supplied landscape reference: premium forest green, gold and white; EDUKEN CONSULT branding; EDUKEN CBT medal; large Certificate of Achievement heading; script-style student name; rank banner; trophy/laurel; competition dates (no score printed); verification QR; signature and unique certificate ID.
- Admin must approve the weekly Top 3 before certificates or winner announcements are issued.
- Certificate artwork must not display marks, percentages or scores; those remain in private student results and admin review.
- Certificates stay in the student's My Achievements area and can be downloaded/shared.

## Existing foundation to reuse

The Student Arena already has Google-authenticated profiles, unique usernames, server-graded CBT attempts, national and subject leaderboards, and weekly spotlight categories. Extend these rather than creating a second identity or ranking system.

## Privacy and fairness

- Store a confirmed certificate name separately from the public username.
- Never return certificate names from public leaderboard/champions endpoints.
- Rank each student's best completed, server-graded 180-question mock in the competition week.
- Tie-break by percentage, raw score, shorter duration, earlier submission, then username.
- Admin approval is required before issue.
- Unique certificate IDs must resolve to a real verification record; QR codes must not be decorative.
- No production database migration or deployment from this branch.

## Delivery phases

1. Add private certificate-name confirmation and award record schema.
2. Add admin candidate review and approval workflow.
3. Generate the supplied certificate design as a downloadable PDF and add public verification.
4. Add My Achievements and private/public notifications, reusing the existing email-alert implementation where appropriate.
5. Test migration, auth/privacy, score ranking, duplicate prevention, PDF generation, mobile UI and end-to-end approval.
6. Open a PR for review. Production deployment requires separate explicit approval.

## Notification integration boundary

The recognition feature now creates two separate records when an administrator approves a Top 3 award:
- A private in-app congratulations notification visible only to that student.
- A public weekly champions announcement that exposes the competition username and result only; it never exposes the confirmed certificate name.

This is intentionally not wired to the existing account-free email-alert subscription list. Those recipients explicitly opted into selected educational-opportunity topics, so winner messages must not be sent through that list.

The broader EDUKEN ALERTS module remains a separate connected workstream:
- in-app notifications for registered students when eligible new educational content is published;
- browser push only after the student grants browser permission;
- optional student email delivery only after a clear opt-in and with preference/unsubscribe controls;
- deduplicated event queue, delivery history, retry handling and admin monitoring.

The private award notification is already included in the same EDUKEN Alerts inbox through `/api/user/notifications`, labelled under **Achievements** and sharing the inbox unread/read controls. This does not add a second copy of the award notice. The approval transaction does not independently send browser push or automatic email to winners; the award notice is guaranteed in the in-site inbox. Do not route winner announcements to the account-free opportunity email list.
