import test from "node:test";
import assert from "node:assert/strict";
import {
  getFlutterwaveCallbackUrl,
  getFlutterwaveCheckoutUrl,
  getNextFlutterwavePaymentStatus,
  isFinalFlutterwaveFailure,
  isFlutterwaveModeEnabled,
  isFlutterwaveTestModeEnabled,
  isSuccessfulFlutterwaveTransaction,
  isValidFlutterwaveWebhookSignature,
  matchesStoredFlutterwavePayment,
  normalizeFlutterwaveStatus,
} from "../supabase/functions/eduken-api/flutterwave-validation.mjs";

test("normalizes Flutterwave transaction statuses and only settles successful transactions", () => {
  assert.equal(normalizeFlutterwaveStatus(" SUCCESSFUL "), "successful");
  assert.equal(normalizeFlutterwaveStatus(null), "");
  assert.equal(isSuccessfulFlutterwaveTransaction({ status: "successful" }), true);
  assert.equal(isSuccessfulFlutterwaveTransaction({ status: "success" }), false);
  for (const status of ["failed", "cancelled", "canceled", "expired"]) {
    assert.equal(isFinalFlutterwaveFailure({ status }), true);
    assert.equal(getNextFlutterwavePaymentStatus({ status }), "Failed");
  }
  for (const status of ["pending", "ongoing", "processing", "unknown", ""]) {
    assert.equal(getNextFlutterwavePaymentStatus({ status }), "Pending");
  }
  assert.equal(getNextFlutterwavePaymentStatus({ status: "successful" }), "Paid");
  assert.equal(getNextFlutterwavePaymentStatus(null), "Pending");
});

test("Flutterwave verification must match stored amount in naira, currency and tx_ref", () => {
  const expected = { amount: 1250, currency: "NGN", reference: "EDK-PAY-1234567890ABCDEF12" };
  assert.equal(matchesStoredFlutterwavePayment({ amount: 1250, currency: "NGN", tx_ref: expected.reference }, expected), true);
  assert.equal(matchesStoredFlutterwavePayment({ amount: 1250.004, currency: "ngn", tx_ref: expected.reference }, expected), true);
  assert.equal(matchesStoredFlutterwavePayment({ amount: 1249.99, currency: "NGN", tx_ref: expected.reference }, expected), false);
  assert.equal(matchesStoredFlutterwavePayment({ amount: 1250, currency: "USD", tx_ref: expected.reference }, expected), false);
  assert.equal(matchesStoredFlutterwavePayment({ amount: 1250, currency: "NGN", tx_ref: "OTHER" }, expected), false);
  assert.equal(matchesStoredFlutterwavePayment(null, expected), false);
  assert.equal(matchesStoredFlutterwavePayment({ amount: 1250, currency: "NGN", tx_ref: expected.reference }, { amount: 0, reference: expected.reference }), false);
});

test("only returns HTTPS Flutterwave-hosted checkout URLs", () => {
  assert.equal(
    getFlutterwaveCheckoutUrl({ status: "success", data: { link: "https://checkout.flutterwave.com/v3/hosted/pay/abc" } }),
    "https://checkout.flutterwave.com/v3/hosted/pay/abc",
  );
  assert.equal(
    getFlutterwaveCheckoutUrl({ status: "success", data: { link: "https://checkout-v2.dev-flutterwave.com/pay/abc" } }),
    "https://checkout-v2.dev-flutterwave.com/pay/abc",
  );
  for (const link of [
    "http://checkout.flutterwave.com/abc",
    "https://example.com/fake-checkout",
    "https://checkout.flutterwave.com.evil.example/abc",
    "https://user:pass@checkout.flutterwave.com/abc",
    "https://checkout.flutterwave.com:444/abc",
    "https://checkout.flutterwave.com/",
    "not a URL",
    "",
  ]) assert.equal(getFlutterwaveCheckoutUrl({ status: "success", data: { link } }), null, link);
  assert.equal(getFlutterwaveCheckoutUrl({ status: "error", data: { link: "https://checkout.flutterwave.com/abc" } }), null);
  assert.equal(getFlutterwaveCheckoutUrl(null), null);
});

test("Flutterwave v3 webhook uses verif-hash and v4 verifies raw-body HMAC-SHA256", async () => {
  const { createHmac } = await import("node:crypto");
  const secret = "a-long-random-webhook-secret-hash-for-tests";
  const rawBody = '{ "event":"charge.completed", "data":{"id":12345} }';
  const v3Headers = new Headers({ "verif-hash": secret });
  assert.equal(await isValidFlutterwaveWebhookSignature(v3Headers, rawBody, secret), true);
  assert.equal(await isValidFlutterwaveWebhookSignature(new Headers({ "verif-hash": "wrong" }), rawBody, secret), false);
  assert.equal(await isValidFlutterwaveWebhookSignature(new Headers(), rawBody, secret), false);

  const signature = createHmac("sha256", secret).update(rawBody).digest("base64");
  const v4Headers = new Headers({ "flutterwave-signature": signature });
  assert.equal(await isValidFlutterwaveWebhookSignature(v4Headers, rawBody, secret), true);
  assert.equal(await isValidFlutterwaveWebhookSignature(v4Headers, rawBody + " ", secret), false);
  assert.equal(await isValidFlutterwaveWebhookSignature(new Headers({ "flutterwave-signature": "invalid", "verif-hash": secret }), rawBody, secret), false);
  assert.equal(await isValidFlutterwaveWebhookSignature(v4Headers, rawBody, "short"), false);
});

test("Flutterwave mode must explicitly match the configured secret-key type", () => {
  assert.equal(isFlutterwaveModeEnabled("test", "FLWSECK_TEST-0123456789abcdef"), true);
  assert.equal(isFlutterwaveModeEnabled(" TEST ", "FLWSECK_TEST-abc_DEF-123"), true);
  assert.equal(isFlutterwaveModeEnabled("live", "FLWSECK-0123456789abcdef"), true);
  assert.equal(isFlutterwaveModeEnabled(" LIVE ", "FLWSECK-abc_DEF-123"), true);
  assert.equal(isFlutterwaveModeEnabled("live", "FLWSECK_TEST-0123456789abcdef"), false);
  assert.equal(isFlutterwaveModeEnabled("test", "FLWSECK-0123456789abcdef"), false);
  assert.equal(isFlutterwaveModeEnabled("test", "FLWSECK_LIVE-0123456789abcdef"), false);
  assert.equal(isFlutterwaveModeEnabled("production", "FLWSECK-0123456789abcdef"), false);
  assert.equal(isFlutterwaveModeEnabled(undefined, "FLWSECK_TEST-0123456789abcdef"), false);
  assert.equal(isFlutterwaveModeEnabled("test", undefined), false);
  assert.equal(isFlutterwaveTestModeEnabled("test", "FLWSECK_TEST-0123456789abcdef"), true);
  assert.equal(isFlutterwaveTestModeEnabled("live", "FLWSECK-0123456789abcdef"), false);
});

test("Flutterwave callback URL requires a clean HTTPS origin and a valid EDUKEN reference", () => {
  const reference = "EDK-PAY-1234567890ABCDEF12";
  assert.equal(
    getFlutterwaveCallbackUrl("https://eduken-consult.example/", reference),
    "https://eduken-consult.example/make-payments?reference=EDK-PAY-1234567890ABCDEF12&provider=flutterwave",
  );
  for (const siteUrl of [undefined, "", "http://eduken-consult.example/", "https://user:pass@eduken-consult.example/", "https://eduken-consult.example/path", "https://eduken-consult.example/?next=https://evil.example", "https://eduken-consult.example/#fragment", "not a URL"]) {
    assert.equal(getFlutterwaveCallbackUrl(siteUrl, reference), null, String(siteUrl));
  }
  assert.equal(getFlutterwaveCallbackUrl("https://eduken-consult.example/", "invalid-reference"), null);
});

test("Flutterwave routes stay separate, mode-guarded, and provider-scoped", async () => {
  const { readFile } = await import("node:fs/promises");
  const source = await readFile(new URL("../supabase/functions/eduken-api/index.ts", import.meta.url), "utf8");
  for (const route of [
    'if (path === "/api/flutterwave/payments/webhook" && req.method === "POST")',
    'if (path === "/api/flutterwave/payments/initialize-guest" && req.method === "POST")',
    'if (path === "/api/flutterwave/payments/verify-guest" && req.method === "POST")',
    'if (path === "/api/flutterwave/payments/recover-guest" && req.method === "POST")',
  ]) assert.ok(source.includes(route), "missing Flutterwave route: " + route);
  assert.ok(source.includes('Deno.env.get("FLUTTERWAVE_MODE")'));
  assert.ok(source.includes("isFlutterwaveModeEnabled(Deno.env.get(\"FLUTTERWAVE_MODE\"), secret)"), "each Flutterwave route must require a mode/key match");
  assert.ok(source.includes('Deno.env.get("FLUTTERWAVE_WEBHOOK_HASH")'));
  assert.ok(source.includes('.eq("payment_provider", "flutterwave")'));
  assert.ok(source.includes('.eq("payment_provider", "paystack")'), "Paystack lookups must not settle Flutterwave records");
  assert.ok(source.includes('matchesStoredFlutterwavePayment(transaction'), "Flutterwave settlement must verify amount/currency/reference");
  assert.ok(source.includes("isValidFlutterwaveWebhookSignature(req.headers, rawBody, webhookHash)"), "webhook signature must be checked against the raw body before processing");
  assert.ok(source.includes('event?.event || event?.type'), "support both v3 and v4 event envelopes");
  assert.ok(source.includes('webhookHash.trim().length < 32'), "reject weak or missing webhook secrets");
  assert.ok(source.includes("const rawBody = await req.text()"), "webhook must preserve the exact raw body for signature verification");
});

test("Flutterwave payment settlement and notification enqueue remain idempotent", async () => {
  const { readFile } = await import("node:fs/promises");
  const source = await readFile(new URL("../supabase/functions/eduken-api/index.ts", import.meta.url), "utf8");
  const outbox = await readFile(new URL("../supabase/migrations/20261019003835_payment_notification_outbox.sql", import.meta.url), "utf8");
  const walletFix = await readFile(new URL("../supabase/migrations/20261023180000_provider_aware_wallet_deposits.sql", import.meta.url), "utf8");
  const terminalNotificationMigration = await readFile(new URL("../supabase/migrations/20261023190000_terminal_notification_failures.sql", import.meta.url), "utf8");
  const legacyWalletMigration = await readFile(new URL("../supabase/migrations/20261023200000_wallet_deposit_legacy_idempotency.sql", import.meta.url), "utf8");

  assert.match(source, /if \(existingPayment\.status === "Paid"\)/, "duplicate successful webhook must reuse the existing payment");
  assert.match(source, /\.in\("status", \["Pending", "Failed"\]\)/, "settlement updates must be conditional to prevent racing double settlement");
  assert.match(source, /matchesStoredFlutterwavePayment\(transaction/, "provider amount, currency and reference must be checked before settlement");
  assert.match(source, /settle_customer_wallet_deposit/, "wallet deposits must settle through the atomic database function");
  assert.match(source, /paymentNotificationIdempotencyKey/, "payment notifications must have deterministic idempotency keys");
  assert.match(outbox, /idempotency_key text not null unique/i, "notification outbox must enforce unique idempotency keys");
  assert.match(walletFix, /v_provider_prefix := v_payment\.payment_provider \|\| ':'/, "wallet deposit ledger keys must include the actual provider");
  assert.match(walletFix, /'Wallet deposit via ' \|\| v_provider_label/, "wallet deposit ledger descriptions must identify the actual provider");
  assert.match(source, /providerStatus >= 400 && providerStatus < 500 && providerStatus !== 429/, "permanent email 4xx failures must not be retried");
  assert.match(source, /status: permanentFailure \? "failed" : "pending"/, "permanent email provider failures must be marked terminal");
  assert.match(source, /provider_reason=testing_recipient_restriction/, "Resend test-sender recipient restrictions must be diagnosable without storing raw provider messages");
  assert.match(source, /provider_reason=sender_domain_unverified/, "unverified sender domains must be diagnosable without storing raw provider messages");
  assert.match(source, /provider_reason=api_key_invalid_or_missing/, "missing or invalid email credentials must be diagnosable without storing raw provider messages");
  assert.match(terminalNotificationMigration, /status in \('pending', 'delivered', 'failed'\)/, "outbox schema must permit terminal failures");
  assert.match(legacyWalletMigration, /idempotency_key in \(v_provider_prefix \|\| p_reference, 'paystack:' \|\| p_reference\)/, "already-settled legacy deposits must be recognized without double-crediting");
});

test("provider migration preserves Paystack as the default and constrains supported providers", async () => {
  const { readFile } = await import("node:fs/promises");
  const migration = await readFile(new URL("../supabase/migrations/20261023120000_add_payment_provider.sql", import.meta.url), "utf8");
  assert.match(migration, /add column if not exists payment_provider text not null default 'paystack'/);
  assert.match(migration, /check \(payment_provider in \('paystack', 'flutterwave'\)\)/);
});


test("wallet UI lets a student switch from bank-transfer details directly to Flutterwave card checkout", async () => {
  const { readFile } = await import("node:fs/promises");
  const ui = await readFile(new URL("../src/PlatformHub.tsx", import.meta.url), "utf8");
  assert.match(ui, /Switch to card payment/, "bank-transfer details should expose a direct card-switch action");
  assert.match(ui, /setWalletTransferInfo\(null\);[\s\S]*?setWalletTransferKey\(''\);[\s\S]*?void startWalletDeposit\(\)/, "switching should clear transfer-only UI state and start checkout without refreshing");
  assert.match(ui, /Do not transfer to the previous bank details/, "students should be warned not to use the old transfer details after switching");
});


test("isolated preview blocks external service and wallet checkout before provider initialization", async () => {
  const { readFile } = await import("node:fs/promises");
  const app = await readFile(new URL("../src/App.tsx", import.meta.url), "utf8");
  const hub = await readFile(new URL("../src/PlatformHub.tsx", import.meta.url), "utf8");
  assert.match(app, /if \(usesIsolatedTestBackend\) \{\s*setPaymentMessage\('Preview safety is enabled: external service checkout is disabled here\. No payment has been started\.'\);\s*return;/);
  assert.match(hub, /if \(usesIsolatedTestBackend\) \{\s*setWalletMessage\('Preview safety is enabled: external wallet checkout is disabled here\. No payment has been started\.'\);\s*return;/);
  assert.match(app, /external service and wallet checkouts are disabled/);
});


test("Academy Flutterwave checkout is authenticated, idempotent and server-priced", async () => {
  const { readFile } = await import("node:fs/promises");
  const academy = await readFile(new URL("../supabase/functions/eduken-academy/index.ts", import.meta.url), "utf8");
  const webhook = await readFile(new URL("../supabase/functions/eduken-api/index.ts", import.meta.url), "utf8");
  const migration = await readFile(new URL("../supabase/migrations/20261224190000_academy_flutterwave_checkout_preview.sql", import.meta.url), "utf8");
  const initializeStart = academy.indexOf('if (req.method === "POST" && path === "/checkout/initialize")');
  const verifyStart = academy.indexOf('if (req.method === "POST" && path === "/checkout/verify")');
  assert.ok(initializeStart >= 0);
  assert.ok(verifyStart > initializeStart);
  const initialize = academy.slice(initializeStart, verifyStart);
  assert.ok(initialize.includes('await requireUser(req)'));
  assert.ok(initialize.includes('flutterwaveModeEnabled(mode, secret)'));
  assert.ok(initialize.includes('.eq("is_published", true)'));
  assert.ok(initialize.includes('amount = Number(data.price_ngn)'));
  assert.ok(initialize.includes('paymentType = "academy_ebook_purchase"'));
  assert.ok(initialize.includes('paymentType = "academy_membership"'));
  assert.ok(initialize.includes('.eq("status", "pending")'));
  assert.ok(initialize.includes('idempotency_key: idempotencyKey'));
  assert.ok(initialize.includes('flutterwaveCheckoutUrl(result)'));
  assert.ok(initialize.includes('FLUTTERWAVE_WEBHOOK_HASH'), "checkout must stay disabled until a strong webhook secret is configured");
  const verify = academy.slice(verifyStart);
  assert.ok(verify.includes('await requireUser(req)'));
  assert.ok(verify.includes('.eq("user_id", user.id)'));
  assert.ok(verify.includes('matchesFlutterwavePayment(transaction'));
  assert.ok(verify.includes('settle_academy_payment'));
  assert.ok(webhook.includes('["academy_ebook_purchase", "academy_membership"].includes(existingPayment.payment_type)'));
  assert.ok(webhook.includes('db.rpc("settle_academy_payment"'));
  assert.ok(migration.includes("'academy_ebook_purchase', 'academy_membership'"));
  assert.ok(migration.includes('revoke all on function public.settle_academy_payment'));
  assert.ok(migration.includes('grant execute on function public.settle_academy_payment(uuid, text) to service_role'));
});

test("Academy payment settlement migration keeps repeated Flutterwave events idempotent", async () => {
  const { readFile } = await import("node:fs/promises");
  const migration = await readFile(new URL("../supabase/migrations/20261224190000_academy_flutterwave_checkout_preview.sql", import.meta.url), "utf8");
  const smoke = await readFile(new URL("../tests/sql/academy-payment-settlement-smoke.sql", import.meta.url), "utf8");
  assert.ok(migration.includes('for update'));
  assert.ok(migration.includes('on public.academy_membership_periods (payment_id)'));
  assert.ok(migration.includes("set status = 'paid'"));
  assert.ok(migration.includes("period_type, status, payment_id"));
  assert.ok(migration.includes('academy_membership_payment_terms'));
  assert.ok(migration.includes('when 1 then 1000'));
  assert.ok(migration.includes('when 3 then 2500'));
  assert.ok(migration.includes('when 6 then 4500'));
  assert.ok(migration.includes('when 12 then 7500'));
  assert.ok(migration.includes("interval '3 days'"));
  assert.ok(migration.includes('claim_academy_trial'));
  assert.ok(migration.includes('revoke all on table public.ebook_products'));
  assert.ok(smoke.includes('settle_academy_payment'));
  assert.ok(smoke.includes('Expected one paid period for each Premium duration'));
  assert.ok(smoke.includes('Duplicate ebook purchase was created'));
  assert.ok(smoke.includes('The Premium trial is not exactly three days'));
});
