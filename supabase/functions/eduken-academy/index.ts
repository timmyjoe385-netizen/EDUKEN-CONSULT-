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
const PREMIUM_PLAN_PRICES_NGN: Record<number, number> = { 1: 1000, 3: 2500, 6: 4500, 12: 7500 };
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

const publicProduct = (row: any) => ({
  id: row.id, slug: row.slug, title: row.title, description: row.description,
  subject: row.subject, question_count: row.question_count, price_ngn: row.price_ngn,
  previous_price_ngn: row.previous_price_ngn, cover_path: row.cover_path, cover_url: null as string | null,
});

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  try {
    const path = pathOf(req);

    if (req.method === "GET" && path === "/checkout/status") {
      // Public, non-disclosing readiness check: never return secret values or key fragments.
      // Preview checkout is available only when a TEST key and sufficiently long webhook hash are present.
      // Presence does not prove the matching hash is configured at Flutterwave; delivery must be tested separately.
      const mode = Deno.env.get("FLUTTERWAVE_MODE");
      const secret = Deno.env.get("FLUTTERWAVE_SECRET_KEY");
      const webhookHash = (Deno.env.get("FLUTTERWAVE_WEBHOOK_HASH") || "").trim();
      const testModeConfigured = String(mode || "").trim().toLowerCase() === "test"
        && flutterwaveModeEnabled(mode, secret);
      const webhookHashPresent = webhookHash.length >= 32;
      return json({
        test_mode_configured: testModeConfigured,
        webhook_hash_present: webhookHashPresent,
        test_checkout_available: testModeConfigured && webhookHashPresent,
        live_checkout_available: String(mode || "").trim().toLowerCase() !== "test"
          && Deno.env.get("ACADEMY_LIVE_CHECKOUT_ENABLED") === "true"
          && flutterwaveModeEnabled(mode, secret) && webhookHashPresent,
      });
    }

    if (req.method === "GET" && path === "/health") {
      return json({ ok: true, service: "EDUKEN Academy API", version: 1 });
    }

    if (req.method === "POST" && path === "/checkout/initialize") {
      const user = await requireUser(req);
      const secret = Deno.env.get("FLUTTERWAVE_SECRET_KEY");
      const mode = Deno.env.get("FLUTTERWAVE_MODE");
      const isTestMode = String(mode || "").trim().toLowerCase() === "test";
      if (!isTestMode && Deno.env.get("ACADEMY_LIVE_CHECKOUT_ENABLED") !== "true") {
        return json({ error: "EDUKEN Academy paid checkout is coming soon. No payment has been started.", code: "ACADEMY_LIVE_CHECKOUT_DISABLED" }, 503);
      }
      if (!flutterwaveModeEnabled(mode, secret)) return json({ error: "Flutterwave checkout is not enabled for the configured mode and key.", code: "FLUTTERWAVE_MODE_OR_KEY_MISMATCH" }, 503);
      if ((Deno.env.get("FLUTTERWAVE_WEBHOOK_HASH") || "").trim().length < 32) {
        return json({ error: "Secure Flutterwave webhook verification must be configured before Academy checkout can be enabled.", code: "FLUTTERWAVE_WEBHOOK_NOT_CONFIGURED" }, 503);
      }
      if (!user.email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(user.email)) return json({ error: "Your EDUKEN account needs a valid email address before checkout." }, 400);
      let body: any;
      try { body = await req.json(); } catch { return json({ error: "A valid checkout request is required." }, 400); }
      const type = String(body?.type || "");
      const idempotency = String(body?.idempotency_key || "");
      if (!["ebook_purchase", "premium_membership"].includes(type) || !/^[A-Za-z0-9:_-]{8,100}$/.test(idempotency)) return json({ error: "Choose a valid Academy checkout option and retry." }, 400);
      let amount = 0;
      let ebook: any = null;
      let paymentType = "academy_membership";
      let membershipMonths: number | null = null;
      if (type === "premium_membership") {
        const requestedMonths = Number(body?.duration_months);
        if (![1, 3, 6, 12].includes(requestedMonths)) {
          return json({ error: "Choose a valid Premium duration: 1, 3, 6 or 12 months." }, 400);
        }
        membershipMonths = requestedMonths;
        amount = PREMIUM_PLAN_PRICES_NGN[requestedMonths];
      }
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
          .select("id,amount,status,payment_reference,authorization_url").eq("user_id", user.id)
          .eq("payment_type", "academy_membership").eq("payment_provider", "flutterwave").eq("status", "Pending")
          .order("created_at", { ascending: false }).limit(1).maybeSingle();
        if (pendingMembershipError) throw pendingMembershipError;
        if (pendingMembership) {
          const { data: pendingTerms, error: pendingTermsError } = await db.from("academy_membership_payment_terms")
            .select("duration_months").eq("payment_id", pendingMembership.id).maybeSingle();
          if (pendingTermsError) throw pendingTermsError;
          if (pendingMembership.authorization_url && Number(pendingMembership.amount) === amount
              && Number(pendingTerms?.duration_months) === membershipMonths) {
            return json({ authorizationUrl: pendingMembership.authorization_url, reference: pendingMembership.payment_reference, reused: true });
          }
          return json({ error: "An earlier Premium payment is still being checked. Do not pay again; retry verification or contact EDUKEN support.", code: "ACADEMY_PAYMENT_ATTEMPT_UNCERTAIN" }, 409);
        }
      }
      const idempotencyKey = "academy:" + (membershipMonths ? "premium:" + membershipMonths + ":" : "ebook:") + idempotency;
      const { data: existing, error: existingError } = await db.from("payments")
        .select("id,amount,status,payment_reference,authorization_url,payment_type")
        .eq("user_id", user.id).eq("idempotency_key", idempotencyKey).eq("payment_provider", "flutterwave").maybeSingle();
      if (existingError) throw existingError;
      if (existing) {
        if (existing.status === "Paid") return json({ error: "This Academy payment is already complete.", code: "ACADEMY_PAYMENT_ALREADY_PAID" }, 409);
        let matchingTerm = true;
        if (membershipMonths) {
          const { data: term, error: termError } = await db.from("academy_membership_payment_terms")
            .select("duration_months").eq("payment_id", existing.id).maybeSingle();
          if (termError) throw termError;
          matchingTerm = Number(term?.duration_months) === membershipMonths;
        }
        if (existing.authorization_url && Number(existing.amount) === amount
            && existing.payment_type === paymentType && matchingTerm) {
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
      if (membershipMonths) {
        const { error } = await db.from("academy_membership_payment_terms").insert({
          payment_id: reservation.id, duration_months: membershipMonths,
        });
        if (error) {
          await db.from("payments").update({ status: "Failed" }).eq("id", reservation.id).eq("status", "Pending");
          throw error;
        }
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
            customizations: { title: "EDUKEN ACADEMY", description: ebook ? "Ebook: " + ebook.title : "EDUKEN Premium " + membershipMonths + "-month membership" },
            meta: { type, user_id: user.id, ebook_id: ebook?.id || null, duration_months: membershipMonths },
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
      const ebooks = await Promise.all((data || []).map(async (row: any) => {
        const item = publicProduct(row);
        if (row.cover_path) {
          const { data: signedCover } = await db.storage.from(BUCKET).createSignedUrl(row.cover_path, 3600);
          item.cover_url = signedCover?.signedUrl || null;
        }
        return item;
      }));
      return json({ ebooks });
    }

    if (req.method === "POST" && path === "/membership/claim-trial") {
      const user = await requireUser(req);
      const { data, error } = await db.rpc("claim_academy_trial", { p_user_id: user.id });
      if (error) {
        const message = String(error.message || "");
        if (message.includes("ACADEMY_TRIAL_ALREADY_CLAIMED")) {
          return json({ error: "Your 3-day free trial has already been claimed on this account." }, 409);
        }
        if (message.includes("ACADEMY_PREMIUM_ALREADY_ACTIVE")) {
          return json({ error: "Your Premium membership is already active." }, 409);
        }
        throw error;
      }
      return json(data, 201);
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
      if (period && period.period_type === "paid" && membership.plan === "premium" && membership.status === "active") {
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
      if (!membership || membership.plan !== "premium" || membership.status !== "active") {
        return json({ error: "An active paid Premium membership is required to claim an ebook." }, 403);
      }
      const { data: period, error: periodError } = await db.from("academy_membership_periods")
        .select("id,period_type").eq("user_id", user.id).eq("membership_id", membership.id)
        .eq("period_type", "paid").eq("status", "active").lte("period_start", now).gt("period_end", now)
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
        .select("id,slug,title,description,subject,question_count,price_ngn,previous_price_ngn,is_published,verification_status,verification_notes,verified_at,created_at")
        .order("created_at", { ascending: false }).limit(200);
      if (error) throw error;
      return json({ ebooks: data || [] });
    }

    if (req.method === "POST" && path === "/admin/ebooks/review-url") {
      await requireAdmin(req);
      const body = await req.json();
      const id = String(body?.ebook_id || "");
      if (!/^[0-9a-f-]{36}$/i.test(id)) return json({ error: "Choose a valid ebook." }, 400);
      const { data: ebook, error: ebookError } = await db.from("ebook_products")
        .select("id,title,storage_path").eq("id", id).maybeSingle();
      if (ebookError) throw ebookError;
      if (!ebook || !String(ebook.storage_path || "").startsWith("catalog/") || !String(ebook.storage_path || "").endsWith(".pdf")) {
        return json({ error: "The private PDF for this ebook could not be found." }, 404);
      }
      const { data: signed, error: signedError } = await db.storage.from(BUCKET).createSignedUrl(ebook.storage_path, 1200);
      if (signedError) throw signedError;
      return json({ preview_url: signed.signedUrl, expires_in: 1200, title: ebook.title });
    }

    if (req.method === "POST" && path === "/admin/ebooks/upload-url") {
      const admin = await requireAdmin(req);
      const body = await req.json();
      const filename = String(body?.filename || "ebook.pdf").replace(/[^a-zA-Z0-9._-]/g, "_").slice(0, 100);
      const kind = String(body?.kind || "pdf");
      const isCover = kind === "cover";
      const allowedCover = /\.(png|jpe?g|webp)$/i.test(filename);
      if (isCover ? !allowedCover : !filename.toLowerCase().endsWith(".pdf")) return json({ error: isCover ? "Use a PNG, JPG or WebP cover image." : "Only PDF ebooks are accepted." }, 400);
      const objectPath = (isCover ? "covers/" : "catalog/") + crypto.randomUUID() + "/" + filename;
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
      const coverPath = String(body?.cover_path || "");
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
      if (coverPath) {
        if (!coverPath.startsWith("covers/") || !/\.(png|jpe?g|webp)$/i.test(coverPath)) return json({ error: "The cover upload path is invalid." }, 400);
        const coverFolder = coverPath.split("/").slice(0, -1).join("/");
        const coverName = coverPath.split("/").pop()!;
        const { data: coverObjects, error: coverError } = await db.storage.from(BUCKET).list(coverFolder, { search: coverName, limit: 5 });
        if (coverError) throw coverError;
        const cover = (coverObjects || []).find((item: any) => item.name === coverName && Number(item.metadata?.size || 0) <= 5242880);
        if (!cover) return json({ error: "The cover image could not be verified or exceeds the 5 MB limit." }, 400);
      }
      const { data, error } = await db.from("ebook_products").insert({
        title, slug, subject, question_count: questionCount, price_ngn: price,
        previous_price_ngn: previousPrice, description: String(body?.description || "").slice(0, 4000),
        storage_path: storagePath, cover_path: coverPath || null, is_published: false,
        licence_confirmed: true, created_by: admin.id,
      }).select("id,slug,title,subject,question_count,price_ngn,is_published").single();
      if (error) throw error;
      return json({ ebook: data, message: "Ebook saved as an unpublished draft. Admin review is still required before it appears in the store." }, 201);
    }

    if (req.method === "POST" && path === "/admin/ebooks/verify") {
      const admin = await requireAdmin(req);
      const body = await req.json();
      const id = String(body?.ebook_id || "");
      const decision = String(body?.decision || "");
      const notes = String(body?.notes || "").trim().slice(0, 2000);
      if (!/^[0-9a-f-]{36}$/i.test(id)) return json({ error: "Choose a valid ebook." }, 400);
      if (!["verified", "rejected"].includes(decision) || notes.length < 20) {
        return json({ error: "Choose a review decision and provide at least 20 characters of review notes." }, 400);
      }
      const { data, error } = await db.from("ebook_products").update({
        verification_status: decision, verification_notes: notes,
        verified_at: decision === "verified" ? new Date().toISOString() : null,
        verified_by: admin.id, is_published: false, updated_at: new Date().toISOString(),
      }).eq("id", id).eq("licence_confirmed", true)
        .select("id,verification_status,verification_notes,verified_at,is_published").maybeSingle();
      if (error) throw error;
      if (!data) return json({ error: "Ebook not found or licence confirmation is missing." }, 404);
      return json({ ebook: data, message: decision === "verified" ? "Review recorded. The ebook can now be published." : "Review recorded as rejected. The ebook remains unpublished." });
    }

    if (req.method === "POST" && path === "/admin/ebooks/publish") {
      await requireAdmin(req);
      const body = await req.json();
      const id = String(body?.ebook_id || "");
      const publish = body?.publish === true;
      if (!/^[0-9a-f-]{36}$/i.test(id)) return json({ error: "Choose a valid ebook." }, 400);
      let query = db.from("ebook_products").update({ is_published: publish, updated_at: new Date().toISOString() })
        .eq("id", id).eq("licence_confirmed", true);
      if (publish) query = query.eq("verification_status", "verified").not("verified_at", "is", null);
      const { data, error } = await query.select("id,is_published,verification_status").maybeSingle();
      if (error) throw error;
      if (!data) return json({ error: publish ? "Complete and record the PDF verification review before publishing." : "Ebook not found or licence confirmation is missing." }, 409);
      return json({ ebook: data });
    }

    return json({ error: "Academy API route not found." }, 404);
  } catch (error) {
    if (error instanceof Response) return error;
    console.error("EDUKEN Academy API error:", error);
    return json({ error: "The Academy request could not be completed. Please try again." }, 500);
  }
});
