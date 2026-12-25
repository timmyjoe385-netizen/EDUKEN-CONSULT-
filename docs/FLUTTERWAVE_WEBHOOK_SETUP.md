# EDUKEN Flutterwave webhook setup

The shared payment API receives Flutterwave notifications at:

`https://<SUPABASE_PROJECT_REF>.supabase.co/functions/v1/eduken-api/api/flutterwave/payments/webhook`

Configure this URL in the Flutterwave dashboard under **Settings → Webhooks**. Enable payment notifications and retries.

## Secret hash

Set the Flutterwave webhook secret hash in the Supabase Edge Function secrets as:

`FLUTTERWAVE_WEBHOOK_HASH`

Use a long, randomly generated value (at least 32 characters). The value must match the secret hash configured in the corresponding Flutterwave environment. Keep test and live credentials/hashes aligned with `FLUTTERWAVE_MODE`; never commit the hash or put it in frontend code.

## Signature versions

- Flutterwave v3: the receiver validates the `verif-hash` header against `FLUTTERWAVE_WEBHOOK_HASH`.
- Flutterwave v4: the receiver validates `flutterwave-signature` as a base64 HMAC-SHA256 of the exact raw request body, keyed with `FLUTTERWAVE_WEBHOOK_HASH`. If the v4 header is present, a failed v4 check is rejected; it does not fall back to the v3 header.

After authenticating the notification, EDUKEN verifies the transaction directly with Flutterwave's transaction verification API and checks the stored reference, amount and currency before settlement. Academy settlement uses the existing atomic, idempotent database function. Duplicate notifications therefore do not create a second ebook purchase or Premium period.

## Safe rollout checklist

1. Add `FLUTTERWAVE_WEBHOOK_HASH` to the correct Supabase project's Edge Function secrets.
2. Configure the same secret hash in the matching Flutterwave dashboard environment.
3. Set the webhook URL above and enable retries.
4. Send a test event and confirm a successful 200 response in Flutterwave's webhook delivery history.
5. Confirm the corresponding payment is settled once in EDUKEN and a repeated delivery remains idempotent.
6. Keep live checkout disabled until the live webhook has been configured and verified end-to-end.

Do not paste secret hashes into GitHub issues, pull requests, chat, or source files.
