# EDUKEN ALERTS — Product and Technical Specification

Status: Approved product direction; implementation workstream opened.
Related work: PR #256 (weekly CBT recognition and certificates).
Tracking: Issue #257.

## Product promise

EDUKEN ALERTS is a built-in part of every registered student's EDUKEN account. Students do not need to opt in to have an in-website notification inbox. Important EDUKEN updates are delivered there automatically, alongside CBT recognition and certificate notices.

Browser push is an additional delivery channel, not a prerequisite for receiving in-app notifications.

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
- Admin publishing controls can explicitly request a browser push for an important post.
- Drafts, unpublished content and failed publication attempts must never generate student alerts.
- Deduplicate notifications by content item, recipient and channel/event so retries do not create duplicates.
- Avoid notification fatigue: no push for every routine post by default.

## Browser push

- Use a standards-based service worker and Push API with VAPID-backed server delivery.
- Ask for browser notification permission only after a clear student action explaining the benefit; never bypass browser permission or repeatedly prompt after denial.
- Handle unsupported browsers, denied permission, expired subscriptions, multiple devices, unsubscribe and delivery failures gracefully.
- Students who do not grant browser permission continue to receive in-app notifications.
- Push payloads should contain only a short title/body and a safe destination; do not expose private student data on a lock screen.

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

## VAPID configuration and release operations

The feature code deliberately remains safe when VAPID is not configured: the public-key endpoint reports push as unavailable, the student opt-in control stays disabled, and the in-website inbox continues to work.

Before enabling browser push in an environment:
1. Generate a dedicated VAPID key pair for that environment (do not reuse production keys in preview).
2. Store `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`, and `VAPID_SUBJECT` as Supabase Edge Function secrets for that environment. Never commit these values or place the private key in frontend build variables.
3. Redeploy the `eduken-api` Edge Function to that same environment.
4. Verify the public-key endpoint returns the public key only, subscribe a test student after an explicit click, and send a test push from a published test post.
5. Verify permission-denied and unsupported-browser fallbacks, then remove the test subscription.

Production VAPID secrets, production schema changes, and production Edge Function deployment remain separate approval-gated operations. The isolated preview currently has no VAPID keys configured, so browser push remains intentionally disabled there until test keys are supplied.

## Required verification before release

- Unit and integration tests for publication rules, smart defaults, deduplication, read state, RLS/privacy and push delivery failures.
- Browser tests for notification bell, unread count, filtering, direct links, permission granted/denied/unsupported states, and service-worker registration.
- Isolated QA using non-production Supabase data and test VAPID keys.
- Confirm the PR #256 integration on its feature branch without merging or deploying either workstream.
- Production migration, VAPID secret configuration, edge-function deployment, service-worker release and production deployment require separate explicit approval.

## Out of scope

- Forcing Chrome/browser notification permission.
- Requiring students to select categories before the in-app inbox works.
- Replacing the existing account-free email-alert subscription flow.
- Merging or deploying PR #256 as part of this workstream.
