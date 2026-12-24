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
