import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const handler = readFileSync("supabase/functions/eduken-academy/index.ts", "utf8");
const admin = readFileSync("src/AcademyEbookAdmin.tsx", "utf8");
const api = readFileSync("src/lib/api.ts", "utf8");
const migration = readFileSync("supabase/migrations/20261227210000_add_ebook_admin_verification_gate.sql", "utf8");

assert.match(migration, /verification_status text not null default 'pending'/);
assert.match(migration, /verification_notes text not null default ''/);
assert.match(migration, /verified_at timestamptz/);
assert.match(migration, /verified_by uuid references auth\.users/);

const verifyStart = handler.indexOf('if (req.method === "POST" && path === "/admin/ebooks/verify")');
const publishStart = handler.indexOf('if (req.method === "POST" && path === "/admin/ebooks/publish")', verifyStart);
assert.notEqual(verifyStart, -1, "admin PDF verification route must exist");
assert.notEqual(publishStart, -1, "ebook publication route must exist");
const verifyRoute = handler.slice(verifyStart, publishStart);
const publishRoute = handler.slice(publishStart);

assert.match(verifyRoute, /await requireAdmin\(req\)/);

const reviewUrlStart = handler.indexOf('if (req.method === "POST" && path === "/admin/ebooks/review-url")');
const uploadUrlStart = handler.indexOf('if (req.method === "POST" && path === "/admin/ebooks/upload-url")', reviewUrlStart);
assert.notEqual(reviewUrlStart, -1, "admin-only PDF review URL route must exist");
assert.notEqual(uploadUrlStart, -1, "secure upload URL route must remain available");
const reviewUrlRoute = handler.slice(reviewUrlStart, uploadUrlStart);
assert.match(reviewUrlRoute, /await requireAdmin\(req\)/);
assert.match(reviewUrlRoute, /createSignedUrl\(ebook\.storage_path, 1200\)/);
assert.match(reviewUrlRoute, /preview_url: signed\.signedUrl/);
assert.match(admin, /previewPdf/);
assert.match(admin, /Generate private PDF review link/);
assert.match(admin, /Open PDF for review/);
assert.match(admin, /target="_blank" rel="noreferrer"/);
assert.match(api, /previewEbook:.*\/admin\/ebooks\/review-url/);
assert.match(verifyRoute, /\["verified", "rejected"\]/);
assert.match(verifyRoute, /notes\.length < 20/);
assert.match(verifyRoute, /verification_status: decision/);
assert.match(verifyRoute, /verified_by: admin\.id/);
assert.match(verifyRoute, /is_published: false/);
assert.match(publishRoute, /\.eq\("verification_status", "verified"\)/);
assert.match(publishRoute, /\.not\("verified_at", "is", null\)/);

assert.match(admin, /Declared question-and-answer count/);
assert.match(admin, /A typed count alone never qualifies as verification/);
assert.match(admin, /Record verified review/);
assert.match(admin, /Reject review/);
assert.match(admin, /verification_status !== 'verified'/);
assert.match(api, /verifyEbook:.*\/admin\/ebooks\/verify/);

console.log("EDUKEN ebook verification gate regression checks passed.");

const library = readFileSync("src/AcademyLibrary.tsx", "utf8");
const libraryCss = readFileSync("src/academy-library.css", "utf8");

assert.match(library, /months: 1 as const, label: '1 month', price: 1000/);
assert.match(library, /months: 3 as const, label: '3 months', price: 2500/);
assert.match(library, /months: 6 as const, label: '6 months', price: 4500/);
assert.match(library, /months: 12 as const, label: '12 months', price: 7500/);
assert.match(library, /academyApi\.claimTrial\(\)/);
assert.match(library, /duration_months: premiumDuration/);
assert.match(library, /The trial does not include the complimentary ebook claim/);
assert.match(library, /One eligible complimentary ebook per active paid period/);
assert.match(library, /Permanent access to every ebook you claim or purchase/);
assert.doesNotMatch(library, /₦1,500 for 30 days/);
assert.match(libraryCss, /academy-library-premium-upgrade/);

assert.match(library, /100-question practice tests/);
assert.match(library, /Two full 180-question mock exams each month/);
assert.match(library, /Standard performance analysis and subject feedback for every student/);
assert.match(libraryCss, /academy-library-free-summary/);

assert.match(libraryCss, /\.ebook-premium-options button\.selected/);

console.log("EDUKEN Academy Premium library regression checks passed.");

const academyNavigation = readFileSync("src/components/AcademyNavigation.tsx", "utf8");
const cbtPage = readFileSync("src/CbtPage.tsx", "utf8");
const cbtCss = readFileSync("src/cbt.css", "utf8");
assert.match(academyNavigation, /My Ebook Library/);
assert.doesNotMatch(academyNavigation, /My Purchased Ebooks/);

assert.match(library, /id="premium-membership"/);
assert.match(academyNavigation, /Premium Membership & Benefits/);
assert.match(academyNavigation, /my-library#premium-membership/);
assert.match(cbtPage, /CBT mobile menu/);
assert.match(cbtPage, /Premium benefits/);
assert.match(cbtPage, /View Premium plans/);
assert.match(cbtCss, /\.cbt-mobile-menu-toggle/);
assert.match(cbtCss, /\.cbt-premium-menu/);



const checkoutStatusStart = handler.indexOf('if (req.method === "GET" && path === "/checkout/status")');
const healthStart = handler.indexOf('if (req.method === "GET" && path === "/health")', checkoutStatusStart);
assert.notEqual(checkoutStatusStart, -1, "non-disclosing checkout status route must exist");
assert.notEqual(healthStart, -1, "checkout status route must finish before health route");
const checkoutStatusRoute = handler.slice(checkoutStatusStart, healthStart);
assert.match(checkoutStatusRoute, /test_mode_configured: testModeConfigured/);
assert.match(checkoutStatusRoute, /webhook_hash_present: webhookHashPresent/);
assert.match(checkoutStatusRoute, /test_checkout_available: testModeConfigured && webhookHashPresent/);
assert.match(checkoutStatusRoute, /live_checkout_available:/);
assert.match(checkoutStatusRoute, /ACADEMY_LIVE_CHECKOUT_ENABLED/);
assert.match(api, /VITE_ENABLE_ACADEMY_LIVE_CHECKOUT === 'true'/);
assert.doesNotMatch(checkoutStatusRoute, /secret\s*:/i, "status response must never expose a secret field");
assert.doesNotMatch(checkoutStatusRoute, /hash\s*:/i, "status response must never expose a webhook hash field");
assert.match(api, /checkoutStatus:.*\/checkout\/status/);

const checkoutStoreSource = readFileSync("src/EbookStore.tsx", "utf8");
const checkoutLibrarySource = readFileSync("src/AcademyLibrary.tsx", "utf8");
for (const [name, source] of [["ebook store", checkoutStoreSource], ["student library", checkoutLibrarySource]]) {
  assert.match(source, /academyApi\.checkoutStatus\(\)/, name + " must check server-side TEST checkout readiness");
  assert.match(source, /test_checkout_available === true/, name + " must fail closed unless the server confirms TEST mode and webhook readiness");
  assert.match(source, /checkoutUiEnabled = \\(isFlutterwaveLiveUiEnabled && liveCheckoutAvailable\\) \\|\\| testCheckoutAvailable/, name + " must require explicit build approval and server-side live checkout readiness");
  assert.match(source, /live_checkout_available === true/, name + " must confirm server-side live checkout readiness");
}
assert.match(checkoutStoreSource, /The EDUKEN Ebook Library is coming soon/);
assert.match(checkoutStoreSource, /Paid Premium subscriptions are coming soon/);
const checkoutInitStart = handler.indexOf('if (req.method === "POST" && path === "/checkout/initialize")');
const checkoutVerifyStart = handler.indexOf('if (req.method === "POST" && path === "/checkout/verify")', checkoutInitStart);
assert.notEqual(checkoutInitStart, -1, "Academy checkout initialization route must exist");
assert.notEqual(checkoutVerifyStart, -1, "Academy checkout initialization route must finish before verification");
const checkoutInitRoute = handler.slice(checkoutInitStart, checkoutVerifyStart);
assert.match(checkoutInitRoute, /ACADEMY_LIVE_CHECKOUT_ENABLED/);
assert.match(checkoutInitRoute, /ACADEMY_LIVE_CHECKOUT_DISABLED/);
assert.ok(checkoutInitRoute.indexOf("ACADEMY_LIVE_CHECKOUT_ENABLED") < checkoutInitRoute.indexOf("flutterwaveModeEnabled"), "live payment gate must run before Flutterwave initialization");
console.log("EDUKEN Academy non-disclosing checkout readiness and Coming Soon regression checks passed.");
