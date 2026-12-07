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
- Show one compact, top-of-screen browser-notification prompt to signed-in students whose browser permission is still undecided; its only action is `Allow`.
- The `Allow` action must be a direct user gesture that opens the browser's native permission prompt. Browsers do not permit EDUKEN to force this prompt without a gesture.
- Pre-initialize the OneSignal SDK before the student taps `Allow`; call `Notifications.requestPermission()` synchronously in that click handler before awaiting account login or other asynchronous work, so browser transient user activation is preserved.
- Do not add separate enable/disable controls to the notification centre. Students manage a previously granted or denied permission through their browser's site settings.
- Link the authenticated EDUKEN Supabase user UUID to OneSignal using the SDK login method; target pushes only by that external ID.
- Drafts, unpublished content and failed publication attempts must never generate student alerts.
- Deduplicate notifications by content item, recipient and channel/event so retries do not create duplicates.
- Avoid notification fatigue: no push for every routine post by default.

## Optional browser push

- OneSignal Web SDK v16 is the approved browser-push provider for this release.
- Students see one top-of-screen EDUKEN prompt with a single `Allow` action; the native browser permission prompt appears only after that click.
- If permission was previously granted, EDUKEN automatically reconnects the signed-in account to OneSignal and opts the device in without showing another prompt.
- Do not show separate browser-push enable/disable controls inside notification settings.
- The OneSignal App ID is public client configuration. The App REST API key is a server-only secret named `ONESIGNAL_REST_API_KEY`.
- EDUKEN sends pushes only to the OneSignal external IDs of students who received the corresponding in-app alert for the first time.
- OneSignal manages browser push subscriptions and encryption material; EDUKEN must not expose provider secrets in browser code or store VAPID private keys.
- The in-app inbox remains fully functional when a student declines or disables browser push.
- Browser push must be tested on the isolated preview app before any production configuration or release.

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
- Keep the OneSignal App REST API key in server-side secrets only; OneSignal manages browser subscription endpoints and encryption material.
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

- Forcing Chrome/browser notification permission without a student click.
- Requiring students to select categories before the in-app inbox works.
- Replacing the existing account-free email-alert subscription flow.
- Merging or deploying PR #256 as part of this workstream.

## Verification record — 7 December 2026

- Application code commit `433d33ae84f14b5a4a3aeb233b5956a70995b86c` passed GitHub Actions: build, wallet migration SQL integration, Cloudflare preview build/deploy, and Playwright browser checks. Later commits `408265c` and `5072803` changed documentation only; GitHub has not recorded a workflow run for the latest documentation-only head.
- The user has independently confirmed that Google admin sign-in works in the PR preview and that the OneSignal Android/Chrome test notification and admin “Send test to my device” notification were received. These successful device checks must not be requested again unless a new code change specifically affects that delivery path.
- The current browser invitation is mounted in the shared public navigation shell, appears to signed-in students while browser permission is undecided, and presents one EDUKEN **Allow** action. Previously granted permission reconnects the signed-in account automatically.
- The in-site inbox remains independent of browser permission. Existing email-alert subscriptions remain a separate delivery path.
- The weekly recognition flow ranks eligible server-graded 180-question mocks, requires student confirmation of the certificate name, and requires admin approval before creating the award, private student notice, and public username-only announcement.
- Certificate preview/download rendering uses the approved `public/eduken-certificate-template.png` artwork and includes a verification QR. Code-level and earlier rendering checks are recorded; do not claim that a real student's award has been issued or verified unless an approved award record exists.
- No production Worker, production database, production OneSignal secret, or production Edge Function was changed. PR #258 remains a draft; merge and production release require separate explicit approval.
