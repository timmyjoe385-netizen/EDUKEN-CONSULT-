# EDUKEN Weekly CBT Recognition & Certificates

**Branch:** `feat/eduken-weekly-cbt-recognition`  
**Status:** implementation authorised; production deployment not authorised.

## Confirmed decisions

- Only weekly Top 3 receive official PDF certificates.
- Each winner receives private congratulations and a certificate link.
- A public weekly Top 3 announcement is also published on EDUKEN.
- Students confirm their full certificate name before their first certificate.
- Public leaderboard and public announcement continue to use CBT username/display name, not private real name.
- Certificate design is the user's supplied landscape reference: premium forest green, gold and white; EDUKEN CONSULT branding; EDUKEN CBT medal; large Certificate of Achievement heading; script-style student name; rank banner; trophy/laurel; competition dates and score; verification QR; signature and unique certificate ID.
- Admin must approve the weekly Top 3 before certificates or winner announcements are issued.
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
