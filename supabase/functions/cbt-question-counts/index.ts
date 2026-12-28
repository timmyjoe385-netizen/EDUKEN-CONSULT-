import { createClient } from "npm:@supabase/supabase-js@2";

const SUBJECTS = [
  "Use of English",
  "Mathematics",
  "Biology",
  "Chemistry",
  "Physics",
  "Government",
  "Economics",
  "Literature in English",
  "Christian Religious Studies",
  "Commerce",
  "Principles of Accounts",
];

const CORS_HEADERS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "apikey, authorization, content-type, x-client-info",
  "Access-Control-Allow-Methods": "GET, OPTIONS",
  "Cache-Control": "public, max-age=60",
};

const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), {
  status,
  headers: { ...CORS_HEADERS, "Content-Type": "application/json" },
});

Deno.serve(async (request: Request) => {
  if (request.method === "OPTIONS") return new Response("ok", { headers: CORS_HEADERS });
  if (request.method !== "GET") return json({ error: "Method not allowed." }, 405);

  const supabaseUrl = Deno.env.get("SUPABASE_URL");
  const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  if (!supabaseUrl || !serviceRoleKey) {
    return json({ error: "Published question counts are temporarily unavailable." }, 503);
  }

  try {
    const db = createClient(supabaseUrl, serviceRoleKey, {
      auth: { autoRefreshToken: false, persistSession: false },
    });
    const entries = await Promise.all(SUBJECTS.map(async subject => {
      const { count, error } = await db.from("cbt_questions")
        .select("id", { count: "exact", head: true })
        .eq("status", "published")
        .eq("subject", subject);
      if (error) throw error;
      return [subject, count ?? 0] as const;
    }));
    return json({ counts: Object.fromEntries(entries) });
  } catch {
    return json({ error: "Published question counts are temporarily unavailable." }, 503);
  }
});
