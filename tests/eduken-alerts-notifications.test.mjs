import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const api = readFileSync(new URL("../supabase/functions/eduken-api/index.ts", import.meta.url), "utf8");
const migration = readFileSync(new URL("../supabase/migrations/20261202090000_eduken_alerts_notification_metadata.sql", import.meta.url), "utf8");
const pushMigration = readFileSync(new URL("../supabase/migrations/20261202093000_eduken_alerts_browser_push.sql", import.meta.url), "utf8");

test("EDUKEN content notifications target registered users, not topic subscribers", () => {
  const helperStart = api.indexOf("async function notifyAllRegisteredStudents(");
  const helperEnd = api.indexOf("\nasync function notifyOpportunitySubscribers(", helperStart);
  assert.ok(helperStart >= 0 && helperEnd > helperStart, "shared notification fan-out helper exists");
  const helper = api.slice(helperStart, helperEnd);
  assert.match(helper, /db\.auth\.admin\.listUsers/);
  assert.match(helper, /source_key: sourceKey/);
  assert.match(helper, /category: category/);
  assert.match(helper, /url: urlPath/);
  assert.match(helper, /onConflict: "user_id,source_key"/);
  assert.doesNotMatch(helper, /topic_subscriptions/);
});

test("draft and unpublished content never generates in-app alerts", () => {
  assert.match(api, /if \(!opportunity\.is_published\) return;/);
  assert.match(api, /if \(!item\.is_published\) return;/);
});

test("notification metadata migration is additive and keeps legacy notices valid", () => {
  assert.match(migration, /add column if not exists category text not null default 'updates'/i);
  assert.match(migration, /add column if not exists url text/i);
  assert.match(migration, /add column if not exists source_key text/i);
  assert.match(migration, /unique index if not exists notifications_user_source_key_unique/i);
  assert.match(migration, /on public\.notifications \(user_id, source_key\)/i);
});

test("CBT award notices are merged into the same inbox and remain private", () => {
  assert.match(api, /from\("cbt_student_notifications"\)/);
  assert.match(api, /id: "cbt:" \+ item\.id/);
  assert.match(api, /category: "achievements"/);
  assert.match(api, /target_path \|\| "\/student-arena"/);
  assert.match(api, /startsWith\("cbt:"\)/);
  assert.match(api, /update\(\{ is_read: true \}\)/);
  const inboxStart = api.indexOf('if (path === "/api/user/notifications" && req.method === "GET")');
  const inboxEnd = api.indexOf('\n    if (path === "/api/user/notifications/read"', inboxStart);
  assert.ok(inboxStart >= 0 && inboxEnd > inboxStart, "unified inbox GET route exists");
  assert.doesNotMatch(api.slice(inboxStart, inboxEnd), /certificate_name/);
  const publicChampionsStart = api.indexOf('if (path === "/api/cbt/weekly-champions" && req.method === "GET")');
  const publicChampionsEnd = api.indexOf('\n    if (path === "/api/cbt/certificates"', publicChampionsStart);
  assert.ok(publicChampionsStart >= 0 && publicChampionsEnd > publicChampionsStart, "public champions route exists");
  assert.doesNotMatch(api.slice(publicChampionsStart, publicChampionsEnd), /certificate_name/);
});

test("OneSignal browser push uses a server-only REST key and does not store VAPID secrets in EDUKEN", () => {
  assert.match(api, /ONESIGNAL_REST_API_KEY/);
  assert.match(api, /api\.onesignal\.com\/notifications/);
  assert.match(api, /Authorization": "Key " \+ restApiKey/);
  assert.doesNotMatch(api, /VAPID_PUBLIC_KEY|VAPID_PRIVATE_KEY|webpush\.sendNotification/);
  assert.doesNotMatch(api, /api\/user\/push-subscriptions/);
});

test("browser push delivery is opt-in per published post", () => {
  assert.match(api, /if \(item\.notify_browser_push === true && newlyNotifiedUserIds\.size\)/);
  assert.match(pushMigration, /notify_browser_push boolean not null default false/);
});

test("preview publish-to-alert diagnostic exercises the real pipeline for the admin only", () => {
  const routeStart = api.indexOf('if (path === "/api/admin/browser-push-test"');
  const routeEnd = api.indexOf('if (path === "/api/cbt/notifications"', routeStart);
  const route = api.slice(routeStart, routeEnd);
  assert.ok(routeStart >= 0 && routeEnd > routeStart, "preview-only admin diagnostic exists");
  assert.match(route, /notifyAllRegisteredStudents\(/);
  assert.match(route, /\[admin\.id\]/);
  assert.doesNotMatch(route, /sendBrowserPushToUsers\(|request\.json\(/);
  const helperStart = api.indexOf("async function notifyAllRegisteredStudents(");
  const helperEnd = api.indexOf("\\nasync function notifyOpportunitySubscribers(", helperStart);
  const helper = api.slice(helperStart, helperEnd);
  assert.match(helper, /recipientUserIds\?: string\[\]/);
  assert.match(helper, /!recipientUserIds \|\| recipientUserIds\.includes\(user\.id\)/);
});

test("OneSignal v16 service worker is installed at the site root", () => {
  const sw = readFileSync(new URL("../public/OneSignalSDKWorker.js", import.meta.url), "utf8");
  assert.match(sw, /cdn\.onesignal\.com\/sdks\/web\/v16\/OneSignalSDK\.sw\.js/);
  const html = readFileSync(new URL("../index.html", import.meta.url), "utf8");
  assert.match(html, /OneSignalSDK\.page\.js/);
});

test("service worker displays and safely opens same-origin push notifications", () => {
  const sw = readFileSync(new URL("../public/sw.js", import.meta.url), "utf8");
  assert.match(sw, /addEventListener\('push'/);
  assert.match(sw, /showNotification/);
  assert.match(sw, /icons\/icon\.svg/);
  assert.match(sw, /target\.origin !== self\.location\.origin/);
  assert.match(sw, /addEventListener\('notificationclick'/);
});

test("OneSignal identities are bound to the signed-in EDUKEN account and cleared on logout", () => {
  const invitation = readFileSync(new URL("../src/components/BrowserPushInvitation.tsx", import.meta.url), "utf8");
  assert.match(invitation, /auth\.isGoogleSignedIn\(\)/);
  assert.match(invitation, /OneSignal\.login\(String\(user\.id\)\)/);
  assert.match(invitation, /OneSignal\.logout\(\)/);
  assert.match(invitation, /eduken-auth-changed/);
  assert.match(api, /include_aliases: \{ external_id: userBatch \}/);
  assert.match(api, /target_channel: "push"/);
});

test("browser permission invitation is mounted site-wide, remains visible until permission is decided and has one user-initiated action, and remains user-initiated", () => {
  const invitation = readFileSync(new URL("../src/components/BrowserPushInvitation.tsx", import.meta.url), "utf8");
  const app = readFileSync(new URL("../src/App.tsx", import.meta.url), "utf8");
  assert.match(app, /import BrowserPushInvitation from '\.\/components\/BrowserPushInvitation'/);
  assert.match(app, /<BrowserPushInvitation \/>/);
  assert.match(app, /const sharedPublicNavigation = \([\s\S]{0,250}<BrowserPushInvitation \/>/);
  assert.match(invitation, /OneSignal\.Notifications\.requestPermission\(\)/);
  assert.match(invitation, /aria-label="Allow EDUKEN notifications"/);
  assert.match(invitation, /setVisible\(permission === 'default' && window\.isSecureContext\)/);
  assert.doesNotMatch(invitation, /eduken_push_prompt_dismissed|sessionStorage\.setItem|Not now/);
  assert.match(invitation, /ready \? permissionGranted \? 'Retry setup' : 'Allow' : 'Preparing…'/);
  assert.match(invitation, /Allow EDUKEN to send you notifications\?/);
  assert.match(invitation, /'Allow'/);
  assert.match(invitation, /Notification\.permission/);
  assert.match(invitation, /OneSignal\.Notifications\.permissionNative === 'granted'/);
  assert.match(invitation, /if \(!permissionIsGranted\)/);
  assert.doesNotMatch(invitation, /useEffect\([\s\S]{0,800}Notifications\.requestPermission/);
});


test("OneSignal is prepared before Allow and native permission is requested before any async login", () => {
  const invitation = readFileSync(new URL("../src/components/BrowserPushInvitation.tsx", import.meta.url), "utf8");
  assert.match(invitation, /setReady\(true\)/);
  const start = invitation.indexOf("  const allowNotifications = async () => {");
  const end = invitation.indexOf("\n  };", start);
  const handler = invitation.slice(start, end);
  assert.ok(start >= 0 && end > start, "Allow handler exists");
  assert.match(handler, /oneSignalClientRef\.current/);
  assert.doesNotMatch(handler, /await getOneSignalClient\(\)/, "Allow must not await SDK retrieval before opening the native permission prompt");
  assert.ok(handler.indexOf("OneSignal.Notifications.requestPermission()") < handler.indexOf("await permissionRequest"), "native permission prompt is invoked synchronously before the first await");
  assert.ok(handler.indexOf("await permissionRequest") < handler.indexOf("await OneSignal.login"), "account login follows the permission request");
  assert.match(invitation, /disabled=\{busy \|\| !ready\}/);
});

test("signed-in EDUKEN identity is passed to OneSignal from the global invitation", () => {
  const invitation = readFileSync(new URL("../src/components/BrowserPushInvitation.tsx", import.meta.url), "utf8");
  assert.match(invitation, /auth\.isGoogleSignedIn\(\) \? auth\.getUser\(\) : null/);
  assert.match(invitation, /setUser\(auth\.isGoogleSignedIn\(\) \? auth\.getUser\(\) : null\)/);
  assert.match(invitation, /await OneSignal\.login\(String\(user\.id\)\)/);
  assert.doesNotMatch(readFileSync(new URL("../src/PlatformHub.tsx", import.meta.url), "utf8"), /OneSignal\.login/);
});

test("previously approved browser notifications reconnect automatically at sign-in", () => {
  const invitation = readFileSync(new URL("../src/components/BrowserPushInvitation.tsx", import.meta.url), "utf8");
  assert.match(invitation, /permission === 'granted'/);
  assert.match(invitation, /await OneSignal\.login\(String\(user\.id\)\)/);
  assert.match(invitation, /await OneSignal\.User\.PushSubscription\.optIn\(\)/);
});

test("browser push subscriptions are disabled by default on every supported content type", () => {
  for (const table of ["opportunities", "admissions", "updates"]) {
    assert.match(pushMigration, new RegExp(`alter table public\\.${table}[\\s\\S]{0,160}notify_browser_push boolean not null default false`, "i"));
  }
});

test("student notification categories normalize admissions, scholarships, jobs and general updates", () => {
  assert.match(api, /normalizeStudentNotificationCategory/);
  assert.match(api, /jamb\|utme\|admission\|caps\|matriculation/);
  assert.match(api, /scholarship\|grant\|bursary\|fellowship/);
  assert.match(api, /job\|internship\|career\|vacancy\|employment/);
  assert.match(api, /return "updates"/);
});

test("OneSignal retries transient failures and only sends to first-time recipients", () => {
  assert.match(api, /for \(let attempt = 0; attempt < 3; attempt \+= 1\)/);
  assert.match(api, /response\.status !== 429 && response\.status < 500/);
  assert.match(api, /newlyNotifiedUserIds = new Set/);
  assert.match(api, /\.select\("user_id"\)/);
  assert.match(api, /sendBrowserPushToUsers\(\[\.\.\.newlyNotifiedUserIds\]/);
});

test("student inbox refreshes on focus, visibility and when the centre is opened", () => {
  const hub = readFileSync(new URL("../src/PlatformHub.tsx", import.meta.url), "utf8");
  assert.match(hub, /const refreshNotifications = async/);
  assert.match(hub, /addEventListener\('focus', onFocus\)/);
  assert.match(hub, /addEventListener\('visibilitychange', onVisibilityChange\)/);
  assert.match(hub, /setOpen\('alerts'\); void refreshNotifications\(\)/);
});

test("updates admin payload only writes columns supported by the updates table", () => {
  const hub = readFileSync(new URL("../src/App.tsx", import.meta.url), "utf8");
  const adminFieldsStart = hub.indexOf("  const adminFields: Record<string, string[]> = {");
  const fieldsStart = hub.indexOf("    updates: [", adminFieldsStart);
  const fieldsEnd = hub.indexOf("    faqs:", fieldsStart);
  const updateFields = hub.slice(fieldsStart, fieldsEnd);
  assert.doesNotMatch(updateFields, /notifyOnPublish/);
  const mapperStart = api.indexOf('  if (table === "updates") {');
  const mapperEnd = api.indexOf("\n  }", mapperStart);
  const updateMapper = api.slice(mapperStart, mapperEnd);
  assert.doesNotMatch(updateMapper, /notify_on_publish|notifyOnPublish/);
});

test("students do not see separate browser-push enable or disable controls in notification settings", () => {
  const hub = readFileSync(new URL("../src/PlatformHub.tsx", import.meta.url), "utf8");
  assert.doesNotMatch(hub, /disableBrowserPush|PushSubscription\.optOut\(\)|Turn off browser notifications/);
  assert.doesNotMatch(hub, /Enable phone notifications/);
  assert.match(hub, /Your in-app inbox receives published EDUKEN updates automatically/);
});


test("browser push origins are explicitly allowlisted per environment, including isolated hash previews", () => {
  assert.match(api, /function previewOriginFromRequest\(req: Request\)/);
  assert.match(api, /hostname === "eduken-consult-preview\.timmyjoe385\.workers\.dev"/);
  assert.match(api, /\[a-f0-9\]\{8\}-eduken-consult/);
  assert.match(api, /hostname === "eduken-consult\.timmyjoe385\.workers\.dev"/);
  const oneSignal = readFileSync(new URL("../src/lib/onesignal.ts", import.meta.url), "utf8");
  assert.match(oneSignal, /hostname === 'eduken-consult-preview\.timmyjoe385\.workers\.dev'/);
  assert.match(oneSignal, /\[a-f0-9\]\{8\}-eduken-consult/);
  assert.match(oneSignal, /f4d75482-cc32-4f88-8f7d-f917ce59715e/);
  assert.match(api, /const destination = siteOrigin \+ urlPath/);
  assert.doesNotMatch(api, /feat-eduken-alerts-unified-notifications-eduken-consult/);
});


test("EDUKEN ALERTS specification reflects the approved OneSignal browser-push decision", () => {
  const spec = readFileSync(new URL("../docs/EDUKEN_ALERTS_SPEC.md", import.meta.url), "utf8");
  assert.match(spec, /OneSignal Web SDK v16 is the approved browser-push provider/);
  assert.match(spec, /ONESIGNAL_REST_API_KEY/);
  assert.doesNotMatch(spec, /Browser push is postponed for this release/);
  assert.doesNotMatch(spec, /evaluate a managed provider such as OneSignal/);
});


test("linked Google identities are recognized even when Google is not the primary Supabase provider", () => {
  const client = readFileSync(new URL("../src/lib/api.ts", import.meta.url), "utf8");
  const clientGuard = client.slice(client.indexOf("isGoogleSignedIn:"), client.indexOf("signIn: async"));
  assert.match(clientGuard, /app_metadata\?\.providers/);
  assert.match(clientGuard, /providers\.includes\('google'\)/);
  const serverGuardStart = api.indexOf("async function requireGoogleUser(");
  const serverGuardEnd = api.indexOf("\nasync function requireAdmin(", serverGuardStart);
  assert.ok(serverGuardStart >= 0 && serverGuardEnd > serverGuardStart);
  const serverGuard = api.slice(serverGuardStart, serverGuardEnd);
  assert.match(serverGuard, /app_metadata\?\.providers/);
  assert.match(serverGuard, /linkedProviders\.includes\("google"\)/);
});

test("standard Google OAuth starts a top-level browser navigation to Supabase authorize", () => {
  const client = readFileSync(new URL("../src/lib/api.ts", import.meta.url), "utf8");
  const signInStart = client.indexOf("  signIn: async (_options?: any) => {");
  const callbackStart = client.indexOf("  completeOAuthCallback: async () => {", signInStart);
  const signIn = client.slice(signInStart, callbackStart);
  assert.match(signIn, /new URL\(SUPABASE_URL \+ '\/auth\/v1\/authorize'\)/);
  assert.match(signIn, /url\.searchParams\.set\('provider', 'google'\)/);
  assert.match(signIn, /url\.searchParams\.set\('redirect_to', redirectTo\)/);
  assert.match(signIn, /window\.location\.assign\(url\.toString\(\)\)/);
  assert.doesNotMatch(signIn, /const response = await fetch\(url\.toString\(\)/);
});

test("service worker cache version is bumped to retire stale preview notification assets", () => {
  const sw = readFileSync(new URL("../public/sw.js", import.meta.url), "utf8");
  assert.match(sw, /eduken-consult-v4-notification-refresh/);
});

test("admin OAuth success closes the sign-in overlay before showing the dashboard", () => {
  const app = readFileSync(new URL("../src/App.tsx", import.meta.url), "utf8");
  const callbackStart = app.indexOf("if (!oauthCallbackPromiseRef.current)");
  const callbackEnd = app.indexOf("}).catch((error: unknown)", callbackStart);
  assert.ok(callbackStart >= 0 && callbackEnd > callbackStart, "StrictMode-safe OAuth callback handler exists");
  const callback = app.slice(callbackStart, callbackEnd);
  assert.match(callback, /oauthCallbackPromiseRef\.current = auth\.completeOAuthCallback\(\)/);
  assert.match(callback, /void oauthCallbackPromiseRef\.current\.then/);
  const adminSuccessStart = callback.indexOf("setUser(result.user);");
  const adminSuccessEnd = callback.indexOf("void loadAdmin('opportunities');", adminSuccessStart);
  assert.ok(adminSuccessStart >= 0 && adminSuccessEnd > adminSuccessStart, "admin success transition exists");
  const successTransition = callback.slice(adminSuccessStart, adminSuccessEnd);
  assert.match(successTransition, /setAdminView\(true\)/);
  assert.match(successTransition, /setLoginOpen\(false\)/);
  assert.ok(successTransition.indexOf("setLoginOpen(false)") > successTransition.indexOf("setAdminView(true)"));
});


test("new opportunities, admissions and updates default to browser push while existing records remain unchanged", () => {
  const app = readFileSync(new URL("../src/App.tsx", import.meta.url), "utf8");
  assert.match(app, /\['opportunities', 'admissions', 'updates'\]\.includes\(adminTab\)[\s\S]{0,220}notifyBrowserPush: true/);
  const pushDefaults = readFileSync(new URL("../supabase/migrations/20261211090000_eduken_notifications_reliability.sql", import.meta.url), "utf8");
  for (const table of ["opportunities", "admissions", "updates"]) {
    assert.match(pushDefaults, new RegExp(`alter table public\\.${table}[\\s\\S]{0,180}alter column notify_browser_push set default true`, "i"));
  }
  assert.match(pushDefaults, /existing published rows are intentionally unchanged/i);
});

test("notification refresh and mark-as-read failures are visible and retryable", () => {
  const hub = readFileSync(new URL("../src/PlatformHub.tsx", import.meta.url), "utf8");
  assert.match(hub, /const \[notificationError, setNotificationError\] = useState\(''\)/);
  assert.match(hub, /setNotificationError\(error instanceof Error \? error\.message/);
  assert.match(hub, /Notifications need attention/);
  assert.match(hub, /Retry loading notifications/);
  assert.match(hub, /const markRead = async \(id\?: string\): Promise<boolean>/);
  assert.match(hub, /if \(!updated\) return;/);
});


test("notification settings do not expose inactive topic switches and link to the real email subscription form", () => {
  const hub = readFileSync(new URL("../src/PlatformHub.tsx", import.meta.url), "utf8");
  assert.doesNotMatch(hub, /TOPICS\.map|toggleTopic|api\.get\('\/api\/user\/topics'\)/);
  assert.match(hub, /Email alerts are a separate opt-in service/);
  assert.match(hub, /href="\/#email-alerts"/);
});


test("direct database publishing creates private in-app notifications without duplicating API fan-out", () => {
  const fallback = readFileSync(new URL("../supabase/migrations/20261211093000_eduken_database_notification_fallback.sql", import.meta.url), "utf8");
  assert.match(fallback, /current_setting\('request\.jwt\.claim\.role', true\) = 'service_role'/);
  assert.match(fallback, /from auth\.users/);
  assert.match(fallback, /on conflict \(user_id, source_key\) do nothing/i);
  for (const table of ["opportunities", "admissions", "updates"]) {
    assert.match(fallback, new RegExp(`create trigger ${table}_student_notification_fallback[\\s\\S]{0,220}on public\\.${table}`, "i"));
  }
  assert.match(fallback, /if tg_op = 'UPDATE' then[\s\S]{0,180}if coalesce\(\(v_old ->> 'is_published'\)::boolean, false\) then[\s\S]{0,80}return new;/i);
});


test("browser push checks the initialized SDK permission state rather than relying on a stale pre-init snapshot", () => {
  const invitation = readFileSync(new URL("../src/components/BrowserPushInvitation.tsx", import.meta.url), "utf8");
  const initBlock = invitation.slice(invitation.indexOf("void getOneSignalClient()"), invitation.indexOf("}).catch(error =>", invitation.indexOf("void getOneSignalClient()")));
  assert.match(initBlock, /const currentPermission[\s\S]*?Notification\.permission[\s\S]*?OneSignal\.Notifications\.permissionNative/);
  assert.match(initBlock, /setPermissionGranted\(granted\)/);
});

test("browser push success requires a real OneSignal subscription ID, token and opted-in state", () => {
  const invitation = readFileSync(new URL("../src/components/BrowserPushInvitation.tsx", import.meta.url), "utf8");
  assert.match(invitation, /OneSignal\.User\.PushSubscription\.id/);
  assert.match(invitation, /OneSignal\.User\.PushSubscription\.token/);
  assert.match(invitation, /OneSignal\.User\.PushSubscription\.optedIn/);
  assert.match(invitation, /waitForPushSubscription\(OneSignal\)/);
  assert.match(invitation, /addEventListener\('change', check\)/);
  assert.match(invitation, /removeEventListener\('change', check\)/);
  assert.match(invitation, /Retry setup/);
});

test("browser push permission changes and subscription registration are observed after the native prompt", () => {
  const invitation = readFileSync(new URL("../src/components/BrowserPushInvitation.tsx", import.meta.url), "utf8");
  assert.match(invitation, /OneSignal\.User\.PushSubscription\.addEventListener\('change', syncSubscription\)/);
  assert.match(invitation, /OneSignal\.Notifications\.permissionNative === 'granted'/);
  assert.match(invitation, /browserPermission === 'granted'[\s\S]*?OneSignal\.Notifications\.permissionNative === 'granted'[\s\S]*?OneSignal\.Notifications\.permission[\s\S]*?granted/);
  assert.match(invitation, /Chrome permission is on, but this device has not registered its push subscription yet/);
});
