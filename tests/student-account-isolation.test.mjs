import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const hub = readFileSync("src/PlatformHub.tsx", "utf8");

test("student dashboard reads reject stale responses after an account switch", () => {
  for (const request of ["dashboardRequestId", "walletRequestId", "notificationsRequestId", "serviceRequestsRequestId", "deliverablesRequestId"]) {
    assert.match(hub, new RegExp(request), request + " must invalidate stale requests");
  }
  assert.match(hub, /accountId !== \(auth\.getUser\(\)\?\.id \|\| ''\)/);
  assert.match(hub, /dashboardAccountId\.current !== accountId/);
  assert.match(hub, /setSaved\(\[\]\)[\s\S]*setTracker\(\[\]\)[\s\S]*setAlerts\(\[\]\)/);
});

test("student actions do not apply stale results to a different signed-in account", () => {
  const downloadStart = hub.indexOf("const downloadDeliverable = async");
  const downloadEnd = hub.indexOf("const refreshNotifications", downloadStart);
  assert.ok(downloadStart >= 0 && downloadEnd > downloadStart);
  assert.match(hub.slice(downloadStart, downloadEnd), /accountId !== \(auth\.getUser\(\)\?\.id \|\| ''\)/);
  const actionsStart = hub.indexOf("const save = async");
  const actionsEnd = hub.indexOf("const askAi", actionsStart);
  const actions = hub.slice(actionsStart, actionsEnd);
  assert.match(actions, /accountId !== \(auth\.getUser\(\)\?\.id \|\| ''\)/);
  assert.match(actions, /auth\.isGoogleSignedIn\(\)/);
});

test("wallet deposit recovery references are scoped to the signed-in student", () => {
  assert.match(hub, /eduken_pending_wallet_deposit_reference:' \+ accountId/);
  assert.doesNotMatch(hub, /sessionStorage\.(?:getItem|setItem|removeItem)\('eduken_pending_wallet_deposit_reference'\)/);
  const depositStart = hub.indexOf("const startWalletDeposit");
  const transferStart = hub.indexOf("const startWalletTransfer", depositStart);
  const serviceStart = hub.indexOf("const refreshServiceRequests", transferStart);
  assert.ok(depositStart >= 0 && transferStart > depositStart && serviceStart > transferStart);
  assert.match(hub.slice(depositStart, transferStart), /accountId !== \(auth\.getUser\(\)\?\.id \|\| ''\)/);
  assert.match(hub.slice(transferStart, serviceStart), /accountId !== \(auth\.getUser\(\)\?\.id \|\| ''\)/);
});


test("auth token refresh is isolated by refresh token and cannot overwrite a newer account session", () => {
  const api = readFileSync("src/lib/api.ts", "utf8");
  assert.match(api, /refreshInFlight: \{ refreshToken: string; promise: Promise<Session> \} \| null/);
  assert.match(api, /refreshInFlight\?\.refreshToken === session\.refresh_token/);
  assert.match(api, /current\?\.refresh_token === refreshToken\) writeSession\(updated\)/);
  assert.match(api, /current\?\.refresh_token === refreshToken\) writeSession\(null\)/);
  assert.match(api, /refreshInFlight\?\.promise === pending/);
});


test("wallet action cleanup cannot clear another account's active loading state", () => {
  const start = hub.indexOf("const startWalletDeposit");
  const end = hub.indexOf("const refreshServiceRequests", start);
  const walletActions = hub.slice(start, end);
  assert.equal((walletActions.match(/if \(actionId === walletActionRequestId\.current && accountId === \(auth\.getUser\(\)\?\.id \|\| ''\) && auth\.isGoogleSignedIn\(\)\) setWalletAction\(false\)/g) || []).length, 2);
  assert.match(hub, /walletActionRequestId\.current \+= 1/);
});


test("account changes clear stale wallet checkout and loading state", () => {
  const start = hub.indexOf("const refresh = async");
  const end = hub.indexOf("// Establish the signed-in account independently", start);
  const accountReset = hub.slice(start, end);
  assert.match(accountReset, /setWalletLoading\(false\)/);
  assert.match(accountReset, /setWalletDepositKey\(''\)/);
  assert.match(accountReset, /setWalletTransferInfo\(null\)/);
  assert.match(accountReset, /setWalletTransferKey\(''\)/);
  assert.match(accountReset, /setWalletAction\(false\)/);
});


test("account switch hides the previous student identity before loading the next profile", () => {
  const start = hub.indexOf("if (accountId && dashboardAccountId.current !== accountId)");
  const end = hub.indexOf("// Establish the signed-in account independently", start);
  assert.ok(start >= 0 && end > start);
  assert.match(hub.slice(start, end), /setUser\(null\)/);
});

test("wallet refresh stops after a failed old-account verification instead of issuing another account read", () => {
  const start = hub.indexOf("const refreshWallet = async");
  const end = hub.indexOf("const startWalletDeposit", start);
  const wallet = hub.slice(start, end);
  const verificationCatch = wallet.indexOf("We could not verify the saved wallet deposit yet");
  const nextWalletRead = wallet.indexOf("api.get('/api/wallet')");
  assert.ok(verificationCatch >= 0 && nextWalletRead > verificationCatch);
  assert.match(wallet.slice(verificationCatch, nextWalletRead), /requestId !== walletRequestId\.current/);
});


test("EDUKEN AI uses the authenticated API client and rejects stale student responses", () => {
  const start = hub.indexOf("const askAi = async");
  const end = hub.indexOf("const matches = useMemo", start);
  assert.ok(start >= 0 && end > start);
  const handler = hub.slice(start, end);
  assert.match(handler, /api\.post\('\/api\/ai-assistant'/);
  assert.match(handler, /requestId !== aiRequestId\.current/);
  assert.match(handler, /accountId !== \(auth\.getUser\(\)\?\.id \|\| ''\)/);
  assert.doesNotMatch(handler, /fetch\('\/api\/ai-assistant'/);
});


test("account changes close the previous private workspace and clear its AI conversation", () => {
  const start = hub.indexOf("if (accountId && dashboardAccountId.current !== accountId)");
  const end = hub.indexOf("// Establish the signed-in account independently", start);
  const reset = hub.slice(start, end);
  assert.match(reset, /setOpen\(''\)/);
  assert.match(reset, /setNotificationFilter\('all'\)/);
  assert.match(reset, /setAiQuestion\(''\)/);
  assert.match(reset, /setAiAnswer\(''\)/);
  assert.match(reset, /setAiSources\(\[\]\)/);
});


test("API retries remain bound to the session that started the request", () => {
  const api = readFileSync("src/lib/api.ts", "utf8");
  assert.match(api, /validSession\(sessionOverride\)/);
  assert.match(api, /return request\(path, options, false, session\)/);
  assert.match(api, /const refreshedSession = await refreshSession\(session\)/);
  assert.match(api, /return request\(path, options, false, refreshedSession\)/);
  assert.match(api, /const session = readSession\(\);[\s\S]*const pending = request\(path, \{\}, true, session\)/);
});


test("Student Arena reloads profile and clears leaderboard and progress when the Google account changes", () => {
  const arena = readFileSync("src/StudentArena.tsx", "utf8");
  expectArenaMatch(arena, /window\.addEventListener\('eduken-auth-changed', syncAccount\)/);
  expectArenaMatch(arena, /window\.addEventListener\('storage', onStorage\)/);
  expectArenaMatch(arena, /event\.key === 'eduken_auth_session'/);
  expectArenaMatch(arena, /accountIdRef\.current !== nextAccountId/);
  expectArenaMatch(arena, /accountIdRef\.current = nextAccountId/);
  expectArenaMatch(arena, /setProfile\(null\)/);
  expectArenaMatch(arena, /setRows\(\[\]\)/);
  expectArenaMatch(arena, /leaderboardRequestId\.current \+= 1/);
  expectArenaMatch(arena, /\}, \[signedIn, accountId\]\)/);
  expectArenaMatch(arena, /<StudentProgress key=\{accountId \|\| 'signed-in-student'\} \/>/);
});

function expectArenaMatch(source, pattern) {
  assert.match(source, pattern);
}


test("private student dashboard refreshes when another browser tab changes the signed-in account", () => {
  const hubSource = readFileSync("src/PlatformHub.tsx", "utf8");
  assert.match(hubSource, /window\.addEventListener\('storage', onStorage\)/);
  assert.match(hubSource, /event\.key === 'eduken_auth_session'/);
  assert.match(hubSource, /window\.removeEventListener\('storage', onStorage\)/);
});
