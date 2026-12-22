import { createClient } from "npm:@supabase/supabase-js@2";
import { DEFAULT_HOMEPAGE_HIGHLIGHTS, normalizeHomepageHighlights } from "./homepage-highlights.mjs";

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "GET,PUT,OPTIONS",
};
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), {
  status, headers: { ...cors, "Content-Type": "application/json", "Cache-Control": "no-store" },
});
const url = Deno.env.get("SUPABASE_URL")!;
const secretKeys = JSON.parse(Deno.env.get("SUPABASE_SECRET_KEYS")!);
const db = createClient(url, secretKeys.default, { auth: { persistSession: false, autoRefreshToken: false } });
const ADMIN_EMAILS = new Set(["timmyjoe385@gmail.com", "edukenconsult00@gmail.com"]);
const DEFAULT_SYSTEM_SETTINGS = {
  subscriberNotificationsEnabled: true,
  deadlineEmailAlertsEnabled: true,
  defaultNotifyOnPublish: false,
};
const tokenOf = (req: Request) => {
  const header = req.headers.get("Authorization") || "";
  return header.startsWith("Bearer ") ? header.slice(7) : "";
};
async function requireAdmin(req: Request) {
  const token = tokenOf(req);
  if (!token) throw new Response(JSON.stringify({ error: "Authentication required." }), { status: 401, headers: { ...cors, "Content-Type": "application/json" } });
  const { data, error } = await db.auth.getUser(token);
  if (error || !data.user) throw new Response(JSON.stringify({ error: "Authentication required." }), { status: 401, headers: { ...cors, "Content-Type": "application/json" } });
  if (!data.user.email || !ADMIN_EMAILS.has(data.user.email.toLowerCase())) {
    throw new Response(JSON.stringify({ error: "Admin access required." }), { status: 403, headers: { ...cors, "Content-Type": "application/json" } });
  }
  return data.user;
}
const pathOf = (req: Request) => {
  const parts = new URL(req.url).pathname.split("/").filter(Boolean);
  const fnIndex = parts.findIndex(part => part === "eduken-homepage-preview");
  return fnIndex >= 0 ? "/" + parts.slice(fnIndex + 1).join("/") : new URL(req.url).pathname;
};

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  const path = pathOf(req);
  try {
    if (path === "/api/homepage-highlights" && req.method === "GET") {
      const { data, error } = await db.from("admin_system_settings").select("settings").eq("id", "global").maybeSingle();
      if (error) {
        console.error("Could not read public homepage highlights.", error.message);
        return json({ highlights: DEFAULT_HOMEPAGE_HIGHLIGHTS });
      }
      return json({ highlights: normalizeHomepageHighlights(data?.settings?.homepageHighlights) });
    }

    if (path === "/api/admin/system-settings") {
      const user = await requireAdmin(req);
      if (req.method === "GET") {
        const { data, error } = await db.from("admin_system_settings").select("settings,updated_at").eq("id", "global").maybeSingle();
        if (error) return json({ error: "System settings are not initialized yet. Retry after the settings table is available." }, 503);
        const saved = data?.settings || {};
        return json({
          settings: {
            ...DEFAULT_SYSTEM_SETTINGS,
            subscriberNotificationsEnabled: saved.subscriberNotificationsEnabled ?? DEFAULT_SYSTEM_SETTINGS.subscriberNotificationsEnabled,
            deadlineEmailAlertsEnabled: saved.deadlineEmailAlertsEnabled ?? DEFAULT_SYSTEM_SETTINGS.deadlineEmailAlertsEnabled,
            defaultNotifyOnPublish: saved.defaultNotifyOnPublish ?? DEFAULT_SYSTEM_SETTINGS.defaultNotifyOnPublish,
            homepageHighlights: normalizeHomepageHighlights(saved.homepageHighlights),
          },
          updated_at: data?.updated_at ?? null,
        });
      }
      if (req.method === "PUT") {
        let body: any;
        try { body = await req.json(); } catch { return json({ error: "A valid JSON request body is required." }, 400); }
        const incoming = body?.settings;
        const booleanKeys = Object.keys(DEFAULT_SYSTEM_SETTINGS);
        const supportedKeys = new Set([...booleanKeys, "homepageHighlights"]);
        if (!incoming || typeof incoming !== "object" || Array.isArray(incoming) ||
            booleanKeys.some(key => typeof incoming[key] !== "boolean") ||
            Object.keys(incoming).some(key => !supportedKeys.has(key))) {
          return json({ error: "Provide all supported boolean settings and optional homepage highlights only." }, 400);
        }
        const { data: current, error: readError } = await db.from("admin_system_settings").select("settings").eq("id", "global").maybeSingle();
        if (readError) return json({ error: "System settings could not be loaded before saving." }, 503);
        const existing = current?.settings || {};
        const settingsToSave = {
          ...DEFAULT_SYSTEM_SETTINGS,
          ...existing,
          ...incoming,
          homepageHighlights: normalizeHomepageHighlights(incoming.homepageHighlights ?? existing.homepageHighlights),
        };
        const { data, error } = await db.from("admin_system_settings")
          .upsert({ id: "global", settings: settingsToSave, updated_by: user.id, updated_at: new Date().toISOString() }, { onConflict: "id" })
          .select("settings,updated_at").single();
        if (error) throw error;
        return json({ ok: true, settings: data.settings, updated_at: data.updated_at });
      }
      return json({ error: "Method not allowed." }, 405);
    }
    return json({ error: "Not found." }, 404);
  } catch (error) {
    if (error instanceof Response) return error;
    console.error("Homepage preview API failed.", error);
    return json({ error: "Homepage settings are temporarily unavailable." }, 500);
  }
});
