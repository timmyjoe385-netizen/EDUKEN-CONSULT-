import { createClient } from "npm:@supabase/supabase-js@2";

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "GET,POST,OPTIONS",
};
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors, "Content-Type": "application/json" } });
const url = Deno.env.get("SUPABASE_URL")!;
const secretKeys = JSON.parse(Deno.env.get("SUPABASE_SECRET_KEYS")!);
const db = createClient(url, secretKeys.default);
const ADMIN_EMAILS = new Set(["timmyjoe385@gmail.com", "edukenconsult00@gmail.com"]);
const BUCKET = "eduken-ebooks";
const SUBJECTS = new Set([
  "Mathematics", "Biology", "Chemistry", "Physics", "Government", "Economics",
  "Literature in English", "Use of English", "CRS & Other Subjects",
]);

const pathOf = (req: Request) => {
  const parts = new URL(req.url).pathname.split("/").filter(Boolean);
  const i = parts.findIndex((part) => part === "eduken-academy");
  return i >= 0 ? "/" + parts.slice(i + 1).join("/") : new URL(req.url).pathname;
};
const bearer = (req: Request) => {
  const value = req.headers.get("Authorization") || "";
  return value.startsWith("Bearer ") ? value.slice(7) : "";
};
async function userOf(req: Request) {
  const token = bearer(req);
  if (!token) return null;
  const { data, error } = await db.auth.getUser(token);
  return error ? null : data.user;
}
async function requireUser(req: Request) {
  const user = await userOf(req);
  if (!user) throw new Response(JSON.stringify({ error: "Sign in to your EDUKEN account first." }), { status: 401, headers: { ...cors, "Content-Type": "application/json" } });
  return user;
}
async function requireAdmin(req: Request) {
  const user = await requireUser(req);
  if (!user.email || !ADMIN_EMAILS.has(user.email.toLowerCase())) {
    throw new Response(JSON.stringify({ error: "Admin access required." }), { status: 403, headers: { ...cors, "Content-Type": "application/json" } });
  }
  return user;
}

const flutterwaveModeEnabled = (mode: string | undefined, key: string | undefined) => {
  if (!mode || !key) return false;
  const normalized = mode.trim().toLowerCase();
  const secret = key.trim();
  return normalized === "test" ? /^FLWSECK_TEST-[A-Za-z0-9_-]+$/.test(secret)
    : normalized === "live" ? /^FLWSECK-(?!TEST-)[A-Za-z0-9_-]+$/.test(secret) : false;
};
const flutterwaveCheckoutUrl = (result: any) => {
  if (result?.status !== "success" || typeof result?.data?.link !== "string") return null;
  try {
    const parsed = new URL(result.data.link);
    if (parsed.protocol !== "https:" || !["checkout.flutterwave.com", "checkout-v2.dev-flutterwave.com"].includes(parsed.hostname) || parsed.port || parsed.username || parsed.password || parsed.pathname === "/") return null;
    return parsed.toString();
  } catch { return null; }
};
const successfulFlutterwave = (transaction: any) => String(transaction?.status || "").trim().toLowerCase() === "successful";
const matchesFlutterwavePayment = (transaction: any, amount: number, reference: string) =>
  successfulFlutterwave(transaction) && Math.round(Number(transaction.amount) * 100) === Math.round(amount * 100)
  && String(transaction.currency || "").toUpperCase() === "NGN" && String(transaction.tx_ref || "") === reference;

const constantTimeTextEqual = (left: string, right: string) => {
  const encoder = new TextEncoder();
  const a = encoder.encode(left);
  const b = encoder.encode(right);
  if (a.length !== b.length) return false;
  let mismatch = 0;
  for (let i = 0; i < a.length; i++) mismatch |= a[i] ^ b[i];
  return mismatch === 0;
};

async function validFlutterwaveWebhook(req: Request, rawBody: string) {
  const secretHash = Deno.env.get("FLUTTERWAVE_WEBHOOK_SECRET_HASH") || "";
  if (secretHash.length < 32) return false;

  // Flutterwave v4: HMAC-SHA256 of the exact raw request body, base64 encoded.
  const signature = req.headers.get("flutterwave-signature") || "";
  if (signature) {
    try {
      const key = await crypto.subtle.importKey(
        "raw",
        new TextEncoder().encode(secretHash),
        { name: "HMAC", hash: "SHA-256" },
        false,
        ["verify"],
      );
      const supplied = Uint8Array.from(atob(signature), (character) => character.charCodeAt(0));
      return await crypto.subtle.verify("HMAC", key, supplied, new TextEncoder().encode(rawBody));
    } catch {
      return false;
    }
  }

  // Flutterwave v3 compatibility: verif-hash contains the configured secret hash.
  const legacySignature = req.headers.get("verif-hash") || "";
  return Boolean(legacySignature) && constantTimeTextEqual(legacySignature, secretHash);
}

const publicProduct = (row: any) => ({
  id: row.id, slug: row.slug, title: row.title, description: row.description,
  subject: row.subject, question_count: row.question_count, price_ngn: row.price_ngn,
  previous_price_ngn: row.previous_price_ngn, cover_path: row.cover_path,
});

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  try {
    const path = pathOf(req);

    if (req.method === "GET" && path === "/health") {
      return json({ ok: true, service: "EDUKEN Academy API", version: 1 });
    }

    if (req.method === "POST" && path === "/webhooks/flutterwave") {
      // The gateway JWT check is disabled for this function so Flutterwave can call it.
      // Every student/admin route below performs its own Supabase user authorization.
      const rawBody = await req.text();
      if (rawBody.length > 1024 * 1024) return json({ error: "Webhook payload too large." }, 413);
      if (!await validFlutterwaveWebhook(req, rawBody)) {
        return json({ error: "Invalid Flutterwave webhook signature." }, 401);
      }

      let event: any;
      try { event = JSON.parse(rawBody); } catch { return json({ error: "Invalid webhook JSON." }, 400); }
      const reference = String(event?.data?.tx_ref || event?.data?.reference || "");
      if (!/^EDK-PAY-[A-Z0-9]{18}$/.test(reference)) {
        return json({ received: true, ignored: true, reason: "not_an_eduken_academy_payment" });
      }

      const { data: payment, error: paymentError } = await db.from("payments")
        .select("id,amount,status,payment_type,payment_reference,payment_provider")
        .eq("payment_reference", reference).eq("payment_provider", "flutterwave")
        .in("payment_type", ["academy_ebook_purchase", "academy_membership"]).maybeSingle();
      if (paymentError) throw paymentError;
      if (!payment) return json({ received: true, ignored: true, reason: "payment_not_found" });
      if (payment.status === "Paid") return json({ received: true, settled: true, duplicate: true });

      const secret = Deno.env.get("FLUTTERWAVE_SECRET_KEY");
      if (!flutterwaveModeEnabled(Deno.env.get("FLUTTERWAVE_MODE"), secret)) {
        return json({ error: "Flutterwave server verification is not configured." }, 503);
      }

      // Never settle from webhook body fields alone. Ask Flutterwave's API for
      // the canonical transaction and compare its reference, amount and currency.
      let providerResponse: Response;
      try {
        const verifyUrl = new URL("https://api.flutterwave.com/v3/transactions/verify_by_reference");
        verifyUrl.searchParams.set("tx_ref", reference);
        providerResponse = await fetch(verifyUrl, {
          headers: { "Authorization": "Bearer " + secret, "Content-Type": "application/json" },
        });
      } catch {
        return json({ error: "Flutterwave verification is temporarily unavailable." }, 503);
      }
      let providerResult: any;
      try { providerResult = await providerResponse.json(); } catch {
        return json({ error: "Flutterwave returned an unreadable verification response." }, 503);
      }
      if (!providerResponse.ok || providerResult?.status !== "success" || !providerResult?.data) {
        return json({ error: "Flutterwave transaction verification is pending; retry this webhook." }, 503);
      }

      const transaction = providerResult.data;
      if (String(transaction.tx_ref || "") !== reference) {
        return json({ error: "Flutterwave transaction reference mismatch." }, 409);
      }
      if (successfulFlutterwave(transaction)) {
        if (!matchesFlutterwavePayment(transaction, Number(payment.amount), reference)) {
          return json({ error: "Flutterwave transaction details do not match the stored Academy payment." }, 409);
        }
        const { data, error } = await db.rpc("settle_academy_payment", {
          p_payment_id: payment.id,
          p_reference: reference,
        });
        if (error) throw error;
        return json({ received: true, settled: true, settlement: data });
      }

      const providerState = String(transaction.status || "").trim().toLowerCase();
      if (["failed", "cancelled", "canceled", "expired"].includes(providerState)) {
        await db.from("payments").update({ status: "Failed" })
          .eq("id", payment.id).eq("status", "Pending");
        if (payment.payment_type === "academy_ebook_purchase") {
          await db.from("ebook_purchases").update({ status: "failed" })
            .eq("payment_id", payment.id).eq("status", "pending");
        }
        return json({ received: true, settled: false, status: "failed" });
      }
      return json({ received: true, settled: false, status: "pending" });
    }

    if (req.method === "POST" && path === "/checkout/initialize") {
      const user = await requireUser(req);
      const secret = Deno.env.get("FLUTTERWAVE_SECRET_KEY");
      const mode = Deno.env.get("FLUTTERWAVE_MODE");
      if (!flutterwaveModeEnabled(mode, secret)) return json({ error: "Flutterwave checkout is not enabled for the configured mode and key.", code: "FLUTTERWAVE_MODE_OR_KEY_MISMATCH" }, 503);
      if (!user.email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(user.email)) return json({ error: "Your EDUKEN account needs a valid email address before checkout." }, 400);
      let body: any;
      try { body = await req.json(); } catch { return json({ error: "A valid checkout request is required." }, 400); }
      const type = String(body?.type || "");
      const idempotency = String(body?.idempotency_key || "");
      if (!["ebook_purchase", "premium_membership"].includes(type) || !/^[A-Za-z0-9:_-]{8,100}$/.test(idempotency)) return json({ error: "Choose a valid Academy checkout option and retry." }, 400);
      let amount = 1500;
      let ebook: any = null;
      let paymentType = "academy_membership";
      if (type === "ebook_purchase") {
        const ebookId = String(body?.ebook_id || "");
        if (!/^[0-9a-f-]{36}$/i.test(ebookId)) return json({ error: "Choose a valid ebook." }, 400);
        const { data, error } = await db.from("ebook_products").select("id,title,price_ngn")
          .eq("id", ebookId).eq("is_published", true).maybeSingle();
        if (error) throw error;
        if (!data) return json({ error: "This ebook is no longer available." }, 404);
        ebook = data;
        amount = Number(data.price_ngn);
        paymentType = "academy_ebook_purchase";
        const { data: paidPurchase, error: paidError } = await db.from("ebook_purchases")
          .select("id").eq("user_id", user.id).eq("ebook_id", ebookId).eq("status", "paid").limit(1).maybeSingle();
        if (paidError) throw paidError;
        if (paidPurchase) return json({ error: "You already own this ebook. Open My Ebook Library to download it.", code: "EBOOK_ALREADY_OWNED" }, 409);
      }
      if (!Number.isFinite(amount) || amount <= 0 || amount > 500000) return json({ error: "The Academy price is not valid for checkout." }, 409);
      if (ebook) {
        const { data: pendingPurchase, error: pendingPurchaseError } = await db.from("ebook_purchases")
          .select("payment_id").eq("user_id", user.id).eq("ebook_id", ebook.id).eq("status", "pending").limit(1).maybeSingle();
        if (pendingPurchaseError) throw pendingPurchaseError;
        if (pendingPurchase?.payment_id) {
          const { data: pendingPayment, error: pendingPaymentError } = await db.from("payments")
            .select("amount,status,payment_reference,authorization_url").eq("id", pendingPurchase.payment_id).maybeSingle();
          if (pendingPaymentError) throw pendingPaymentError;
          if (pendingPayment?.authorization_url && Number(pendingPayment.amount) === amount) {
            return json({ authorizationUrl: pendingPayment.authorization_url, reference: pendingPayment.payment_reference, reused: true });
          }
          return json({ error: "An earlier payment for this ebook is still being checked. Do not pay again; retry verification or contact EDUKEN support.", code: "ACADEMY_PAYMENT_ATTEMPT_UNCERTAIN" }, 409);
        }
      } else {
        const { data: pendingMembership, error: pendingMembershipError } = await db.from("payments")
          .select("amount,status,payment_reference,authorization_url").eq("user_id", user.id)
          .eq("payment_type", "academy_membership").eq("payment_provider", "flutterwave").eq("status", "Pending")
          .order("created_at", { ascending: false }).limit(1).maybeSingle();
        if (pendingMembershipError) throw pendingMembershipError;
        if (pendingMembership) {
          if (pendingMembership.authorization_url && Number(pendingMembership.amount) === amount) {
            return json({ authorizationUrl: pendingMembership.authorization_url, reference: pendingMembership.payment_reference, reused: true });
          }
          return json({ error: "An earlier Premium payment is still being checked. Do not pay again; retry verification or contact EDUKEN support.", code: "ACADEMY_PAYMENT_ATTEMPT_UNCERTAIN" }, 409);
        }
      }
      const idempotencyKey = "academy:" + idempotency;
      const { data: existing, error: existingError } = await db.from("payments")
        .select("id,amount,status,payment_reference,authorization_url,payment_type")
        .eq("user_id", user.id).eq("idempotency_key", idempotencyKey).eq("payment_provider", "flutterwave").maybeSingle();
      if (existingError) throw existingError;
      if (existing) {
        if (existing.status === "Paid") return json({ error: "This Academy payment is already complete.", code: "ACADEMY_PAYMENT_ALREADY_PAID" }, 409);
        if (existing.authorization_url && Number(existing.amount) === amount && existing.payment_type === paymentType) {
          return json({ authorizationUrl: existing.authorization_url, reference: existing.payment_reference, reused: true });
        }
        return json({ error: "An earlier Academy payment attempt is still being checked. Do not pay again; refresh or contact EDUKEN support.", code: "ACADEMY_PAYMENT_ATTEMPT_UNCERTAIN" }, 409);
      }
      const reference = "EDK-PAY-" + crypto.randomUUID().replace(/-/g, "").slice(0, 18).toUpperCase();
      const siteUrl = Deno.env.get("PUBLIC_SITE_URL") || "";
      let callbackUrl: string;
      try {
        const origin = new URL(siteUrl);
        if (origin.protocol !== "https:" || origin.pathname !== "/" || origin.search || origin.hash || origin.username || origin.password) throw new Error("invalid site URL");
        const callback = new URL("/my-library", origin.origin);
        callback.searchParams.set("academy_payment", "1");
        callback.searchParams.set("reference", reference);
        callback.searchParams.set("provider", "flutterwave");
        callbackUrl = callback.toString();
      } catch { return json({ error: "Secure Academy payment callback configuration is missing.", code: "PAYMENT_CALLBACK_NOT_CONFIGURED" }, 503); }
      const { data: reservation, error: reservationError } = await db.from("payments").insert({
        user_id: user.id, service_request_id: null, amount, currency: "NGN", status: "Pending",
        payment_reference: reference, authorization_url: null, payment_type: paymentType,
        payment_provider: "flutterwave", idempotency_key: idempotencyKey,
      }).select("id,payment_reference").single();
      if (reservationError) {
        if (reservationError.code === "23505") return json({ error: "This Academy payment attempt already exists. Refresh and check its status before retrying.", code: "ACADEMY_PAYMENT_ATTEMPT_UNCERTAIN" }, 409);
        throw reservationError;
      }
      if (ebook) {
        const { error } = await db.from("ebook_purchases").insert({
          user_id: user.id, ebook_id: ebook.id, payment_id: reservation.id,
          payment_reference: reference, amount_ngn: amount, status: "pending",
        });
        if (error) {
          await db.from("payments").update({ status: "Failed" }).eq("id", reservation.id).eq("status", "Pending");
          throw error;
        }
      }
      let response: Response;
      try {
        response = await fetch("https://api.flutterwave.com/v3/payments", {
          method: "POST",
          headers: { "Authorization": "Bearer " + secret, "Content-Type": "application/json" },
          body: JSON.stringify({
            tx_ref: reference, amount, currency: "NGN", redirect_url: callbackUrl,
            customer: { email: user.email },
            customizations: { title: "EDUKEN ACADEMY", description: ebook ? "Ebook: " + ebook.title : "EDUKEN Premium monthly membership" },
            meta: { type, user_id: user.id, ebook_id: ebook?.id || null },
          }),
        });
      } catch {
        return json({ error: "Flutterwave could not confirm whether checkout was created. Do not start another payment; contact EDUKEN support with reference " + reference + ".", code: "ACADEMY_PAYMENT_ATTEMPT_UNCERTAIN", reference }, 502);
      }
      let result: any;
      try { result = await response.json(); } catch { result = null; }
      const authorizationUrl = flutterwaveCheckoutUrl(result);
      if (!response.ok || !authorizationUrl) {
        const definitive = response.status >= 400 && response.status < 500 && response.status !== 408 && response.status !== 429;
        if (definitive) {
          await db.from("payments").update({ status: "Failed" }).eq("id", reservation.id).eq("status", "Pending");
          if (ebook) await db.from("ebook_purchases").update({ status: "failed" }).eq("payment_id", reservation.id);
          return json({ error: "Flutterwave rejected this Academy checkout. You can start a new attempt.", code: "ACADEMY_PAYMENT_INITIALIZATION_FAILED" }, 502);
        }
        return json({ error: "Flutterwave could not confirm whether checkout was created. Do not start another payment; contact EDUKEN support with reference " + reference + ".", code: "ACADEMY_PAYMENT_ATTEMPT_UNCERTAIN", reference }, 502);
      }
      const { error: saveError } = await db.from("payments").update({ authorization_url: authorizationUrl })
        .eq("id", reservation.id).eq("status", "Pending");
      if (saveError) return json({ error: "Flutterwave checkout was created but needs recovery. Do not create another payment; contact EDUKEN support with reference " + reference + ".", code: "ACADEMY_PAYMENT_ATTEMPT_UNCERTAIN", reference }, 503);
      return json({ authorizationUrl, reference });
    }

    if (req.method === "POST" && path === "/checkout/verify") {
      const user = await requireUser(req);
      const secret = Deno.env.get("FLUTTERWAVE_SECRET_KEY");
      if (!flutterwaveModeEnabled(Deno.env.get("FLUTTERWAVE_MODE"), secret)) return json({ error: "Flutterwave verification is not enabled for the configured mode and key." }, 503);
      let body: any;
      try { body = await req.json(); } catch { return json({ error: "A valid payment reference is required." }, 400); }
      const reference = String(body?.reference || "");
      if (!/^EDK-PAY-[A-Z0-9]{18}$/.test(reference)) return json({ error: "The Academy payment reference is invalid." }, 400);
      const { data: payment, error: paymentError } = await db.from("payments")
        .select("id,amount,status,payment_type,payment_reference,payment_provider")
        .eq("payment_reference", reference).eq("user_id", user.id).eq("payment_provider", "flutterwave")
        .in("payment_type", ["academy_ebook_purchase", "academy_membership"]).maybeSingle();
      if (paymentError) throw paymentError;
      if (!payment) return json({ error: "No Academy payment was found for this account." }, 404);
      if (payment.status === "Paid") return json({ paid: true, status: "Paid" });
      let response: Response;
      try {
        const verifyUrl = new URL("https://api.flutterwave.com/v3/transactions/verify_by_reference");
        verifyUrl.searchParams.set("tx_ref", reference);
        response = await fetch(verifyUrl, { headers: { "Authorization": "Bearer " + secret, "Content-Type": "application/json" } });
      } catch { return json({ error: "Flutterwave verification is temporarily unavailable. Do not pay again immediately." }, 502); }
      let result: any;
      try { result = await response.json(); } catch { return json({ error: "Flutterwave returned an unreadable verification response." }, 502); }
      if (!response.ok || result?.status !== "success" || !result?.data) return json({ error: "Flutterwave could not verify this payment yet." }, 502);
      const transaction = result.data;
      if (String(transaction.tx_ref || "") !== reference) return json({ error: "Flutterwave returned a different payment reference." }, 409);
      if (successfulFlutterwave(transaction)) {
        if (!matchesFlutterwavePayment(transaction, Number(payment.amount), reference)) return json({ error: "The provider payment details do not match the stored Academy payment." }, 409);
        const { data, error } = await db.rpc("settle_academy_payment", { p_payment_id: payment.id, p_reference: reference });
        if (error) throw error;
        return json({ paid: true, status: "Paid", settlement: data });
      }
      const state = String(transaction.status || "").toLowerCase();
      if (["failed", "cancelled", "canceled", "expired"].includes(state)) {
        await db.from("payments").update({ status: "Failed" }).eq("id", payment.id).eq("status", "Pending");
        if (payment.payment_type === "academy_ebook_purchase") await db.from("ebook_purchases").update({ status: "failed" }).eq("payment_id", payment.id);
        return json({ paid: false, status: "Failed" });
      }
      return json({ paid: false, status: "Pending" });
    }

    if (req.method === "GET" && path === "/catalog") {
      const subject = new URL(req.url).searchParams.get("subject");
      let query = db.from("ebook_products")
        .select("id,slug,title,description,subject,question_count,price_ngn,previous_price_ngn,cover_path")
        .eq("is_published", true).order("created_at", { ascending: false }).limit(100);
      if (subject && subject !== "all") query = query.eq("subject", subject);
      const { data, error } = await query;
      if (error) throw error;
      return json({ ebooks: (data || []).map(publicProduct) });
    }

    if (req.method === "GET" && path === "/membership") {
      const user = await requireUser(req);
      const now = new Date().toISOString();
      const { data: membership, error } = await db.from("academy_memberships")
        .select("id,user_id,plan,status,trial_started_at,trial_ends_at,current_period_start,current_period_end")
        .eq("user_id", user.id).maybeSingle();
      if (error) throw error;
      if (!membership) return json({ membership: null, active_period: null, can_claim_ebook: false });
      const { data: period, error: periodError } = await db.from("academy_membership_periods")
        .select("id,period_start,period_end,period_type,status")
        .eq("user_id", user.id).eq("membership_id", membership.id)
        .eq("status", "active").lte("period_start", now).gt("period_end", now)
        .order("period_end", { ascending: false }).limit(1).maybeSingle();
      if (periodError) throw periodError;
      let canClaim = false;
      if (period && membership.plan === "premium" && ["active", "trialing"].includes(membership.status)) {
        const { data: claim, error: claimError } = await db.from("premium_ebook_claims")
          .select("id").eq("user_id", user.id).eq("membership_period_id", period.id).maybeSingle();
        if (claimError) throw claimError;
        canClaim = !claim;
      }
      return json({ membership, active_period: period || null, can_claim_ebook: canClaim });
    }

    if (req.method === "GET" && path === "/my-library") {
      const user = await requireUser(req);
      const [purchases, claims] = await Promise.all([
        db.from("ebook_purchases").select("id,ebook_id,status,purchased_at,ebook_products(id,title,subject,question_count,cover_path)")
          .eq("user_id", user.id).eq("status", "paid").order("purchased_at", { ascending: false }),
        db.from("premium_ebook_claims").select("id,ebook_id,claimed_at,ebook_products(id,title,subject,question_count,cover_path)")
          .eq("user_id", user.id).order("claimed_at", { ascending: false }),
      ]);
      if (purchases.error) throw purchases.error;
      if (claims.error) throw claims.error;
      return json({ purchases: purchases.data || [], premium_claims: claims.data || [] });
    }

    if (req.method === "POST" && path === "/claim-ebook") {
      const user = await requireUser(req);
      const body = await req.json();
      const ebookId = String(body?.ebook_id || "");
      if (!/^[0-9a-f-]{36}$/i.test(ebookId)) return json({ error: "Choose a valid ebook." }, 400);
      const now = new Date().toISOString();
      const { data: membership, error } = await db.from("academy_memberships").select("id,plan,status")
        .eq("user_id", user.id).maybeSingle();
      if (error) throw error;
      if (!membership || membership.plan !== "premium" || !["active", "trialing"].includes(membership.status)) {
        return json({ error: "An active Premium membership is required to claim an ebook." }, 403);
      }
      const { data: period, error: periodError } = await db.from("academy_membership_periods")
        .select("id").eq("user_id", user.id).eq("membership_id", membership.id)
        .eq("status", "active").lte("period_start", now).gt("period_end", now)
        .order("period_end", { ascending: false }).limit(1).maybeSingle();
      if (periodError) throw periodError;
      if (!period) return json({ error: "There is no active Premium subscription period." }, 403);
      const { data: ebook, error: ebookError } = await db.from("ebook_products")
        .select("id").eq("id", ebookId).eq("is_published", true).maybeSingle();
      if (ebookError) throw ebookError;
      if (!ebook) return json({ error: "This ebook is not available for Premium claims." }, 404);
      const { data: claim, error: claimError } = await db.from("premium_ebook_claims")
        .insert({ user_id: user.id, ebook_id: ebookId, membership_period_id: period.id })
        .select("id,ebook_id,claimed_at").single();
      if (claimError?.code === "23505") return json({ error: "An ebook has already been claimed for this Premium period." }, 409);
      if (claimError) throw claimError;
      return json({ claim }, 201);
    }

    if (req.method === "POST" && path === "/library/download") {
      const user = await requireUser(req);
      const body = await req.json();
      const ebookId = String(body?.ebook_id || "");
      if (!/^[0-9a-f-]{36}$/i.test(ebookId)) return json({ error: "Choose a valid ebook." }, 400);
      const [purchase, claim, ebook] = await Promise.all([
        db.from("ebook_purchases").select("id").eq("user_id", user.id).eq("ebook_id", ebookId).eq("status", "paid").limit(1).maybeSingle(),
        db.from("premium_ebook_claims").select("id").eq("user_id", user.id).eq("ebook_id", ebookId).limit(1).maybeSingle(),
        db.from("ebook_products").select("id,storage_path,title").eq("id", ebookId).maybeSingle(),
      ]);
      if (purchase.error) throw purchase.error;
      if (claim.error) throw claim.error;
      if (ebook.error) throw ebook.error;
      if (!ebook.data || (!purchase.data && !claim.data)) return json({ error: "This ebook is not in your library." }, 403);
      const { data, error } = await db.storage.from(BUCKET).createSignedUrl(ebook.data.storage_path, 60, { download: ebook.data.title + ".pdf" });
      if (error) throw error;
      return json({ download_url: data.signedUrl, expires_in: 60 });
    }

    if (req.method === "GET" && path === "/admin/ebooks") {
      await requireAdmin(req);
      const { data, error } = await db.from("ebook_products")
        .select("id,slug,title,description,subject,question_count,price_ngn,previous_price_ngn,is_published,created_at")
        .order("created_at", { ascending: false }).limit(200);
      if (error) throw error;
      return json({ ebooks: data || [] });
    }

    if (req.method === "POST" && path === "/admin/ebooks/upload-url") {
      const admin = await requireAdmin(req);
      const body = await req.json();
      const filename = String(body?.filename || "ebook.pdf").replace(/[^a-zA-Z0-9._-]/g, "_").slice(0, 100);
      if (!filename.toLowerCase().endsWith(".pdf")) return json({ error: "Only PDF ebooks are accepted." }, 400);
      const objectPath = "catalog/" + crypto.randomUUID() + "/" + filename;
      const { data, error } = await db.storage.from(BUCKET).createSignedUploadUrl(objectPath, { upsert: false });
      if (error) throw error;
      return json({ path: objectPath, token: data.token, signed_url: data.signedUrl, expires_in: 7200, issued_to: admin.id }, 201);
    }

    if (req.method === "POST" && path === "/admin/ebooks") {
      const admin = await requireAdmin(req);
      const body = await req.json();
      const title = String(body?.title || "").trim();
      const slug = String(body?.slug || "").trim().toLowerCase();
      const subject = String(body?.subject || "");
      const questionCount = Number(body?.question_count);
      const price = Number(body?.price_ngn);
      const previousPrice = body?.previous_price_ngn == null || body.previous_price_ngn === "" ? null : Number(body.previous_price_ngn);
      const storagePath = String(body?.storage_path || "");
      const licenceConfirmed = body?.licence_confirmed === true;
      if (title.length < 3 || title.length > 180 || !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug)) return json({ error: "Enter a valid ebook title and URL slug." }, 400);
      if (!SUBJECTS.has(subject) || !Number.isInteger(questionCount) || questionCount < 500) return json({ error: "Only verified collections of at least 500 questions and answers can be published." }, 400);
      if (!Number.isFinite(price) || price < 0 || (previousPrice !== null && (!Number.isFinite(previousPrice) || previousPrice <= price))) return json({ error: "Check the ebook price and genuine previous price." }, 400);
      if (!licenceConfirmed) return json({ error: "Confirm that EDUKEN owns or is licensed to distribute this PDF." }, 400);
      if (!storagePath.startsWith("catalog/") || !storagePath.endsWith(".pdf")) return json({ error: "Upload the PDF through the secure upload step first." }, 400);
      const folder = storagePath.split("/").slice(0, -1).join("/");
      const filename = storagePath.split("/").pop()!;
      const { data: objects, error: objectError } = await db.storage.from(BUCKET).list(folder, { search: filename, limit: 5 });
      if (objectError) throw objectError;
      const uploaded = (objects || []).find((item: any) => item.name === filename && Number(item.metadata?.size || 0) <= 20971520);
      if (!uploaded) return json({ error: "The PDF upload could not be verified or exceeds the 20 MB limit." }, 400);
      const { data, error } = await db.from("ebook_products").insert({
        title, slug, subject, question_count: questionCount, price_ngn: price,
        previous_price_ngn: previousPrice, description: String(body?.description || "").slice(0, 4000),
        storage_path: storagePath, cover_path: null, is_published: false,
        licence_confirmed: true, created_by: admin.id,
      }).select("id,slug,title,subject,question_count,price_ngn,is_published").single();
      if (error) throw error;
      return json({ ebook: data, message: "Ebook saved as an unpublished draft. Admin review is still required before it appears in the store." }, 201);
    }

    if (req.method === "POST" && path === "/admin/ebooks/publish") {
      await requireAdmin(req);
      const body = await req.json();
      const id = String(body?.ebook_id || "");
      if (!/^[0-9a-f-]{36}$/i.test(id)) return json({ error: "Choose a valid ebook." }, 400);
      const { data, error } = await db.from("ebook_products").update({ is_published: body?.publish === true, updated_at: new Date().toISOString() })
        .eq("id", id).eq("licence_confirmed", true).select("id,is_published").maybeSingle();
      if (error) throw error;
      if (!data) return json({ error: "Ebook not found or licence confirmation is missing." }, 404);
      return json({ ebook: data });
    }

    return json({ error: "Academy API route not found." }, 404);
  } catch (error) {
    if (error instanceof Response) return error;
    console.error("EDUKEN Academy API error:", error);
    return json({ error: "The Academy request could not be completed. Please try again." }, 500);
  }
});
