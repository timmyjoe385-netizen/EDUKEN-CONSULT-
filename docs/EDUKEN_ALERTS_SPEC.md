# EDUKEN ALERTS — Product and Technical Specification

Status: Approved product direction; implementation workstream opened.
Related work: PR #256 (weekly CBT recognition and certificates).
Tracking: Issue #257.

## Product promise

EDUKEN ALERTS is a built-in part of every registered student's EDUKEN account. Students do not need to opt in to have an in-website notification inbox. Important EDUKEN updates are delivered there automatically, alongside CBT recognition and certificate notices.

The automatic in-website inbox is mandatory for every registered student. Optional OneSignal browser push is an additional delivery channel for students who explicitly grant browser permission.

## Student experience

- One notification bell appears consistently across the signed-in student experience.
- The bell displays the unread count.
- The notification centre includes admissions/JAMB updates, scholarships and grants, educational news, jobs and internships, important EDUKEN announcements, and CBT recognition/certificate notices.
- Each item shows a concise title, summary, category, timestamp and a direct link to the relevant EDUKEN page or achievement.
- Students can open an item, mark it read, mark all as read, and revisit previously received items.
- The inbox exists automatically for every registered student. Category preferences may be offered as optional controls to mute categories, but cannot disable the inbox itself.

## Smart delivery rules

- Published important updates can trigger an in-app notification automatically.
- Routine posts may appear in the inbox without a browser push.
- Offer an explicit, optional browser-push activation action; never trigger the browser permission prompt automatically.
- Link the authenticated EDUKEN Supabase user UUID to OneSignal using the SDK login method; target pushes only by that external ID.
- Drafts, unpublished content and failed publication attempts must never generate student alerts.
- Deduplicate notifications by content item, recipient and channel/event so retries do not create duplicates.
- Avoid notification fatigue: no push for every routine post by default.

## Deferred external notifications

- Browser push is postponed for this release; no VAPID keys or browser permission prompts are needed.
- Keep the automatic in-website inbox fully functional without any external notification provider.
- If off-site alerts are added later, evaluate a managed provider such as OneSignal. Such providers may manage browser-push credentials, but browser push still relies on the underlying web-push/VAPID standard.
- Any future provider integration requires separate review of cost, privacy, consent, data handling and preview-only testing before production approval.

## Admin experience

- Add a per-post notification control to relevant publishing workflows.
- Clearly distinguish: add to in-app notification centre, send browser push, and any existing email subscriber alert.
- Smart defaults should be conservative: important announcements may be suggested for push, routine content should not automatically push.
- Admin can publish without sending a push.
- Record delivery outcomes for troubleshooting without exposing student secrets.

## Integration with PR #256

- Keep PR #256's award approval and certificate workflow separate.
- Its private recognition notifications must appear in the same notification centre and unread count.
- Preserve private award details and the public-username-only policy.
- Do not duplicate recognition records or alter the award approval transaction semantics.

## Architecture and security requirements

- Inspect and reuse existing `notifications`, `topic_subscriptions`, email-alert and authenticated account APIs before adding tables.
- Use authenticated user IDs for recipient ownership; enforce RLS and server-side authorization.
- Store push endpoint and encryption keys securely; never expose VAPID private keys or service-role credentials to the browser.
- Support idempotent notification creation, safe retries, stale subscription cleanup and rate limits.
- Ensure a student can only list, read, or delete their own notifications and push subscriptions.

## External notification configuration

The OneSignal App ID is configured in the browser integration. The REST API Key is required as the server-side `ONESIGNAL_REST_API_KEY` secret. No VAPID private key is stored by EDUKEN. Production secrets and deployments remain out of scope until separately approved.

## Required verification before release

- Unit and integration tests for publication rules, smart defaults, deduplication, read state, RLS/privacy and push delivery failures.
- Browser tests for notification bell, unread count, filtering, direct links, and signed-in student access.
- Isolated QA using non-production Supabase data and the preview OneSignal app; verify permission, signed-in user mapping, targeted delivery, click-through and logout/account-switch behavior.
- Confirm the PR #256 integration on its feature branch without merging or deploying either workstream.
- Production migration, production OneSignal configuration, REST API secret configuration, edge-function deployment, service-worker release and production deployment require separate explicit approval.

## Out of scope

- Forcing Chrome/browser notification permission.
- Requiring students to select categories before the in-app inbox works.
- Replacing the existing account-free email-alert subscription flow.
- Merging or deploying PR #256 as part of this workstream.
