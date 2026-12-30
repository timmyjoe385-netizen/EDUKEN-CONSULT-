import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, apikey, content-type, x-client-info",
  "Access-Control-Allow-Methods": "GET, POST, PATCH, OPTIONS",
};
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { ...cors, "Content-Type": "application/json" } });
const ADMIN_EMAILS = new Set(["timmyjoe385@gmail.com", "edukenconsult00@gmail.com"]);
const pathOf = (req: Request) => new URL(req.url).pathname.split("/").filter(Boolean).slice(-1)[0] || "";
const clean = (value: unknown, max: number) => String(value || "").trim().replace(/\s+/g, " ").slice(0, max);
const hashCode = async (value: string) => {
  const bytes = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(value));
  return Array.from(new Uint8Array(bytes), b => b.toString(16).padStart(2, "0")).join("");
};
const makeCode = () => {
  const alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  const bytes = crypto.getRandomValues(new Uint8Array(10));
  return Array.from(bytes, b => alphabet[b % alphabet.length]).join("");
};

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (!["GET", "POST", "PATCH"].includes(req.method)) return json({ error: "Method not allowed." }, 405);
  try {
    const url = Deno.env.get("SUPABASE_URL")!;
    const anon = Deno.env.get("SUPABASE_ANON_KEY")!;
    const service = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
    const token = (req.headers.get("Authorization") || "").replace(/^Bearer\s+/i, "");
    if (!token) return json({ error: "Please sign in to continue." }, 401);
    const authClient = createClient(url, anon, { auth: { persistSession: false } });
    const { data: authData, error: authError } = await authClient.auth.getUser(token);
    if (authError || !authData.user) return json({ error: "Your session has expired. Please sign in again." }, 401);
    const user = authData.user;
    const isAdmin = Boolean(user.email && ADMIN_EMAILS.has(user.email.toLowerCase()));
    const db = createClient(url, service, { auth: { persistSession: false } });
    const route = pathOf(req);
    const body = req.method === "GET" ? {} : await req.json().catch(() => ({}));

    if (req.method === "POST" && route === "apply") {
      const name = clean(body.name, 120);
      const location = clean(body.location, 160);
      const centreType = clean(body.centre_type, 30);
      if (name.length < 2 || location.length < 2 || !["school", "tutorial_centre"].includes(centreType)) {
        return json({ error: "Enter the centre name, location and centre type." }, 400);
      }
      const { data: existing, error: existingError } = await db.from("eduken_centres")
        .select("id,status").eq("owner_user_id", user.id).in("status", ["pending", "approved"]).limit(1);
      if (existingError) throw existingError;
      if (existing?.length) return json({ error: "You already have a pending or approved centre application." }, 409);
      const { data, error } = await db.from("eduken_centres")
        .insert({ owner_user_id: user.id, name, location, centre_type: centreType })
        .select("id,name,location,centre_type,status,created_at").single();
      if (error) throw error;
      return json({ centre: data }, 201);
    }

    if (req.method === "POST" && route === "join") {
      if (body.consent !== true) return json({ error: "Please confirm that you want to share your EDUKEN learning activity with this centre." }, 400);
      const code = clean(body.invite_code, 24).toUpperCase().replace(/[^A-Z0-9]/g, "");
      if (code.length !== 10) return json({ error: "Enter a valid 10-character centre invite code." }, 400);
      const { data: centre, error: centreError } = await db.from("eduken_centres")
        .select("id,name,location").eq("invite_code_hash", await hashCode(code)).eq("status", "approved").maybeSingle();
      if (centreError) throw centreError;
      if (!centre) return json({ error: "That invite code is invalid or no longer active." }, 404);
      const { data: profile, error: profileError } = await db.from("cbt_student_profiles")
        .select("username").eq("user_id", user.id).maybeSingle();
      if (profileError) throw profileError;
      if (!profile?.username) return json({ error: "Create your EDUKEN CBT username before joining a centre." }, 409);
      const { data: current, error: currentError } = await db.from("eduken_centre_memberships")
        .select("id,centre_id").eq("user_id", user.id).is("left_at", null).limit(1);
      if (currentError) throw currentError;
      if (current?.length) return json({ error: "You are already linked to a centre. Leave that centre before joining another." }, 409);
      const { error } = await db.from("eduken_centre_memberships").upsert({ centre_id: centre.id, user_id: user.id, joined_at: new Date().toISOString(), left_at: null }, { onConflict: "centre_id,user_id" });
      if (error) throw error;
      return json({ membership: { centre_id: centre.id, centre_name: centre.name, location: centre.location, username: profile.username } }, 201);
    }

    if (req.method === "POST" && route === "leave") {
      const { data, error } = await db.from("eduken_centre_memberships")
        .update({ left_at: new Date().toISOString() }).eq("user_id", user.id).is("left_at", null)
        .select("id").maybeSingle();
      if (error) throw error;
      return json({ left: Boolean(data) });
    }

    if (req.method === "GET" && route === "mine") {
      const { data: owned, error: ownedError } = await db.from("eduken_centres")
        .select("id,name,location,centre_type,status,invite_code_last4,created_at,approved_at")
        .eq("owner_user_id", user.id).order("created_at", { ascending: false }).limit(5);
      if (ownedError) throw ownedError;
      const { data: membership, error: memberError } = await db.from("eduken_centre_memberships")
        .select("centre_id,joined_at,eduken_centres(id,name,location,status)")
        .eq("user_id", user.id).is("left_at", null).maybeSingle();
      if (memberError) throw memberError;
      return json({ applications: owned || [], membership: membership || null });
    }

    if (req.method === "GET" && route === "dashboard") {
      const centreId = new URL(req.url).searchParams.get("centre_id") || "";
      const { data: centre, error: centreError } = await db.from("eduken_centres")
        .select("id,name,location,owner_user_id,status").eq("id", centreId).maybeSingle();
      if (centreError) throw centreError;
      if (!centre || centre.status !== "approved") return json({ error: "Approved centre not found." }, 404);
      if (!isAdmin && centre.owner_user_id !== user.id) return json({ error: "Centre owner access is required." }, 403);
      const { data: members, error: membersError } = await db.from("eduken_centre_memberships")
        .select("user_id,joined_at").eq("centre_id", centreId).is("left_at", null).order("joined_at", { ascending: true }).limit(500);
      if (membersError) throw membersError;
      const ids = (members || []).map((m: any) => m.user_id);
      if (!ids.length) return json({ centre: { id: centre.id, name: centre.name, location: centre.location }, summary: { students: 0, attempts: 0, questions: 0, accuracy: 0 }, students: [] });
      const [{ data: profiles, error: profilesError }, { data: attempts, error: attemptsError }] = await Promise.all([
        db.from("cbt_student_profiles").select("user_id,username").in("user_id", ids),
        db.from("cbt_attempts").select("user_id,score,total,submitted_at,subject,mode").in("user_id", ids).not("submitted_at", "is", null).order("submitted_at", { ascending: false }).limit(10000),
      ]);
      if (profilesError) throw profilesError;
      if (attemptsError) throw attemptsError;
      const profileMap = new Map((profiles || []).map((p: any) => [p.user_id, p.username]));
      const grouped = new Map<string, any>();
      for (const attempt of attempts || []) {
        if (!profileMap.has(attempt.user_id)) continue;
        const row = grouped.get(attempt.user_id) || { username: profileMap.get(attempt.user_id), attempts: 0, questions: 0, correct: 0, last_active: null, subjects: {} };
        const total = Math.max(0, Number(attempt.total) || 0);
        const score = Math.max(0, Math.min(total, Number(attempt.score) || 0));
        row.attempts += 1; row.questions += total; row.correct += score;
        if (!row.last_active || attempt.submitted_at > row.last_active) row.last_active = attempt.submitted_at;
        const subject = clean(attempt.subject || "Mixed mock", 80);
        row.subjects[subject] ||= { attempts: 0, questions: 0, correct: 0 };
        row.subjects[subject].attempts += 1; row.subjects[subject].questions += total; row.subjects[subject].correct += score;
        grouped.set(attempt.user_id, row);
      }
      const students = ids.map(id => {
        const row = grouped.get(id);
        const username = profileMap.get(id);
        if (!username) return null;
        if (!row) return { username, attempts: 0, questions: 0, correct: 0, accuracy: 0, last_active: null, subjects: [] };
        return { username: row.username, attempts: row.attempts, questions: row.questions, correct: row.correct, accuracy: row.questions ? Math.round(row.correct / row.questions * 1000) / 10 : 0, last_active: row.last_active, subjects: Object.entries(row.subjects).map(([subject, v]: [string, any]) => ({ subject, ...v, accuracy: v.questions ? Math.round(v.correct / v.questions * 1000) / 10 : 0 })) };
      }).filter(Boolean).sort((a: any, b: any) => b.attempts - a.attempts);
      const summary = students.reduce((s: any, row: any) => ({ students: s.students + 1, attempts: s.attempts + row.attempts, questions: s.questions + row.questions, correct: s.correct + row.correct }), { students: 0, attempts: 0, questions: 0, correct: 0 });
      return json({ centre: { id: centre.id, name: centre.name, location: centre.location }, summary: { ...summary, accuracy: summary.questions ? Math.round(summary.correct / summary.questions * 1000) / 10 : 0 }, students });
    }

    if (!isAdmin) return json({ error: "Administrator access is required." }, 403);
    if (req.method === "GET" && route === "admin") {
      const { data, error } = await db.from("eduken_centres")
        .select("id,name,location,centre_type,status,invite_code_last4,created_at,owner_user_id")
        .order("created_at", { ascending: false }).limit(100);
      if (error) throw error;
      const centres = await Promise.all((data || []).map(async (centre: any) => {
        const { data: owner, error: ownerError } = await db.auth.admin.getUserById(centre.owner_user_id);
        if (ownerError) console.error("Could not load centre applicant account email.", ownerError.message);
        return { ...centre, owner_email: owner?.user?.email || null };
      }));
      return json({ centres });
    }
    if (req.method === "PATCH" && route === "review") {
      const id = clean(body.id, 50);
      const status = clean(body.status, 20);
      if (!/^[0-9a-f-]{36}$/i.test(id) || !["approved", "rejected", "suspended"].includes(status)) return json({ error: "Choose a valid centre and review decision." }, 400);
      const { data: target, error: targetError } = await db.from("eduken_centres").select("id,status").eq("id", id).maybeSingle();
      if (targetError) throw targetError;
      if (!target) return json({ error: "Centre application not found." }, 404);
      const update: Record<string, unknown> = { status, updated_at: new Date().toISOString() };
      let inviteCode: string | null = null;
      if (status === "approved") {
        inviteCode = makeCode();
        update.invite_code_hash = await hashCode(inviteCode);
        update.invite_code_last4 = inviteCode.slice(-4);
        update.approved_at = new Date().toISOString();
      } else {
        update.invite_code_hash = null;
        update.invite_code_last4 = null;
      }
      const { data, error } = await db.from("eduken_centres").update(update).eq("id", id)
        .select("id,name,location,centre_type,status,invite_code_last4,approved_at").single();
      if (error) throw error;
      return json({ centre: data, invite_code: inviteCode });
    }
    return json({ error: "Route not found." }, 404);
  } catch (error) {
    console.error("EDUKEN centre dashboard error", error);
    return json({ error: "Centre dashboard is temporarily unavailable. Please try again." }, 500);
  }
});
