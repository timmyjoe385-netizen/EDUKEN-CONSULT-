import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, apikey, content-type, x-client-info",
  "Access-Control-Allow-Methods": "GET, POST, PATCH, OPTIONS",
};
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { ...cors, "Content-Type": "application/json" } });
const ADMIN_EMAILS = new Set(["timmyjoe385@gmail.com", "edukenconsult00@gmail.com"]);
const REASONS = new Set(["incorrect_answer", "unclear_question", "wrong_options", "duplicate_question", "formatting_issue", "other"]);
const STATUSES = new Set(["open", "reviewing", "resolved", "dismissed"]);

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (!["GET", "POST", "PATCH"].includes(req.method)) return json({ error: "Method not allowed." }, 405);
  try {
    const url = Deno.env.get("SUPABASE_URL")!;
    const anon = Deno.env.get("SUPABASE_ANON_KEY")!;
    const service = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
    const authHeader = req.headers.get("Authorization") || "";
    const token = authHeader.replace(/^Bearer\s+/i, "");
    if (!token) return json({ error: "Please sign in to continue." }, 401);
    const authClient = createClient(url, anon, { auth: { persistSession: false } });
    const { data: authData, error: authError } = await authClient.auth.getUser(token);
    if (authError || !authData.user) return json({ error: "Your session has expired. Please sign in again." }, 401);
    const user = authData.user;
    const admin = Boolean(user.email && ADMIN_EMAILS.has(user.email.toLowerCase()));
    const db = createClient(url, service, { auth: { persistSession: false } });

    if (req.method === "POST") {
      const body = await req.json().catch(() => null);
      if (!body || typeof body !== "object") return json({ error: "A valid report is required." }, 400);
      const questionId = String(body.question_id || "").trim().slice(0, 120);
      const subject = String(body.subject || "").trim().slice(0, 100);
      const questionText = String(body.question_text || "").trim().slice(0, 4000);
      const reason = String(body.reason || "");
      const details = String(body.details || "").trim().slice(0, 1200);
      const options = Array.isArray(body.options) ? body.options.slice(0, 6).map((v: unknown) => String(v).slice(0, 500)) : [];
      const selected = Number.isInteger(body.selected_option) && body.selected_option >= 0 && body.selected_option < 6 ? body.selected_option : null;
      if (!questionId || !subject || !questionText || !REASONS.has(reason)) return json({ error: "Choose a report reason and submit the question details." }, 400);
      const { count, error: countError } = await db.from("cbt_question_reports").select("id", { count: "exact", head: true }).eq("user_id", user.id).gte("created_at", new Date(Date.now() - 86400000).toISOString());
      if (countError) throw countError;
      if ((count || 0) >= 10) return json({ error: "You have reached the daily report limit. Please try again tomorrow." }, 429);
      const { data, error } = await db.from("cbt_question_reports").insert({
        user_id: user.id, student_username: String(body.student_username || "").trim().slice(0, 40) || null,
        question_id: questionId, subject, question_text: questionText, options,
        selected_option: selected, reason, details: details || null,
        attempt_token: String(body.attempt_token || "").slice(0, 160) || null
      }).select("id,created_at,status").single();
      if (error) throw error;
      return json({ report: data }, 201);
    }

    if (!admin) return json({ error: "Administrator access is required." }, 403);
    if (req.method === "GET") {
      const status = new URL(req.url).searchParams.get("status") || "open";
      if (!STATUSES.has(status) && status !== "all") return json({ error: "Invalid report status." }, 400);
      let query = db.from("cbt_question_reports").select("id,user_id,student_username,question_id,subject,question_text,options,selected_option,reason,details,status,admin_note,created_at,updated_at").order("created_at", { ascending: false }).limit(100);
      if (status !== "all") query = query.eq("status", status);
      const { data, error } = await query;
      if (error) throw error;
      return json({ items: data || [] });
    }
    const body = await req.json().catch(() => null);
    const id = String(body?.id || "");
    const status = String(body?.status || "");
    const adminNote = String(body?.admin_note || "").trim().slice(0, 1200);
    if (!/^[0-9a-f-]{36}$/i.test(id) || !STATUSES.has(status)) return json({ error: "A valid report and status are required." }, 400);
    const { data, error } = await db.from("cbt_question_reports").update({ status, admin_note: adminNote || null, updated_at: new Date().toISOString() }).eq("id", id).select("id,status,admin_note,updated_at").maybeSingle();
    if (error) throw error;
    if (!data) return json({ error: "Report not found." }, 404);
    return json({ report: data });
  } catch (error) {
    console.error("CBT question report error", error);
    return json({ error: "Question reporting is temporarily unavailable. Please try again later." }, 500);
  }
});
