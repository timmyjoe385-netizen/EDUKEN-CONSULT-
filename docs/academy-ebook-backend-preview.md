# EDUKEN Academy / Ebook Store backend — preview phase 1

Status: deployed to the isolated Supabase preview project only. Production is unchanged.

## Current approved membership terms
- Premium: ₦1,000 for 1 month, ₦2,500 for 3 months, ₦4,500 for 6 months, and ₦7,500 for 12 months.
- Three-day trial, manually claimed; manual renewal and no automatic recurring debit.
- The complimentary ebook claim is available once per active paid Premium period, not during the free trial.

## Preview environment
- Supabase project: `wpktzogarfqrgkirzdpy` (EDUKEN Wallet Test / isolated preview).
- Function: `eduken-academy`, version 1.
- Private ebook bucket: `eduken-ebooks` (PDF only, 20 MB limit).
- Migration: `20261223175538_academy_ebook_store_preview`.
- Matching migration file: `supabase/migrations/20261223175538_academy_ebook_store_preview.sql`.

## Data model added
- `ebook_products`: catalogue metadata, verified 500+ question minimum, editable price, genuine previous price, licence confirmation, private PDF path and publication state.
- `academy_memberships`: one current membership record per existing Auth user.
- `academy_membership_periods`: explicit trial/paid periods, so one complimentary ebook can be claimed per period.
- `ebook_purchases`: paid/pending/failed/refunded purchase records linked to existing payments.
- `premium_ebook_claims`: one claim per user per membership period; claimed ebooks remain in the student's library after expiry.

All five tables have RLS enabled. Public visitors can read published catalogue metadata only. Authenticated students can read only their own membership, periods, purchases and claims. Mutations and file access are handled by the Edge Function using server-side authorization.

## API routes deployed
- `GET /health`
- `GET /catalog?subject=all`
- `GET /membership` — authenticated
- `GET /my-library` — authenticated
- `POST /claim-ebook` — authenticated; verifies active Premium period and enforces one claim per period
- `POST /library/download` — authenticated; verifies paid purchase or permanent Premium claim, then returns a 60-second signed URL
- `POST /admin/ebooks/upload-url` — admin only; creates a signed upload URL for a PDF in the private bucket
- `POST /admin/ebooks` — admin only; validates subject, 500+ count, pricing and licence confirmation, verifies uploaded object, and saves an unpublished draft
- `POST /admin/ebooks/publish` — admin only; explicit publish/unpublish action

The function's gateway JWT check is disabled to permit public catalogue browsing; every protected route validates the bearer token itself and checks the existing server-side admin allowlist where required. No service-role key is exposed to the browser.

## Verification performed
- Migration applied successfully to the isolated preview project.
- Confirmed all five new tables exist and have RLS enabled.
- Confirmed the private `eduken-ebooks` bucket exists and accepts PDF files only, with a 20 MB maximum.
- Live function health endpoint returned `ok: true`.
- Public catalogue endpoint returned an empty list (`ebooks: []`), as expected because no actual ebooks have been uploaded or published.
- Membership and My Library endpoints returned HTTP 401 without a user token.
- Existing Supabase warnings remain: leaked-password protection is disabled and two pre-existing CBT notification policies have RLS init-plan performance warnings. No new Academy-specific warning appeared in the warning-level issue report.

## Not yet complete
- Payment initialization/verification and webhook reconciliation for individual ebook purchases.
- Premium subscription checkout/renewal and verified creation of membership periods.
- Admin upload/catalogue management UI and student My Purchased Ebooks UI.
- Authenticated end-to-end tests with a real preview student and admin account.
- Actual EDUKEN-owned/licensed PDFs, verified question counts and final per-ebook prices.

Do not describe the store as accepting purchases or Premium subscriptions yet. No real files, purchase records, membership periods, charges, or student entitlements were created. Do not merge or deploy this migration/function to production without separate explicit approval.
