const SUPABASE_PUBLIC_CONTENT = "https://pphxltbkwygqjtjgkhxu.supabase.co/functions/v1/eduken-api/public-content";
const SUPABASE_PUBLISHABLE_KEY = "sb_publishable__qH331oDMJzmjqlOig3C0Q_EIHRa24p";
const MODEL = "@cf/google/gemma-4-26b-a4b-it";

const json = (body, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: {
      "content-type": "application/json; charset=utf-8",
      "cache-control": "no-store",
    },
  });

async function getLiveContent() {
  try {
    const response = await fetch(SUPABASE_PUBLIC_CONTENT, {
      headers: { apikey: SUPABASE_PUBLISHABLE_KEY },
      cf: { cacheTtl: 30 },
    });
    if (!response.ok) return null;
    return await response.json();
  } catch {
    return null;
  }
}

function needsLiveResearch(question) {
  const q = String(question || "").toLowerCase();

  // Jobs, scholarships and other opportunities use EDUKEN's own published
  // records by default. Only search outside when the user clearly asks for it.
  const opportunityTopic = /\b(job|jobs|vacanc(?:y|ies)|career opportunities|scholarships?|grants?|internships?|fellowships?|graduate trainee|remote work|funding opportunities)\b/.test(q);
  const explicitExternalCheck = /\b(search the web|search online|look online|verify externally|external verification|verify (this|these|the|it)|fact[- ]?check|check (the )?official source|confirm (from|on|with) (the )?official|official website|official source)\b/.test(q);
  if (opportunityTopic && !explicitExternalCheck) return false;

  // Recognise ordinary student wording about current admissions across any
  // Nigerian institution; students should not need to write special prompts.
  const admissionsIntent = /\b(has|have|is|are|when|what|which|can|did|does|do|any|latest|current|check|confirm|verify|search)\b.{0,70}\b(admission|admissions|giving admission|admission list|admission status|post[- ]?utme|screening|cut[- ]?off|cutoff|school fees|acceptance fee|admission form|application form|registration|requirements|deadline|closing date|portal)\b|\b(admission|admissions|giving admission|admission list|admission status|post[- ]?utme|screening|cut[- ]?off|cutoff|school fees|acceptance fee|admission form|application form|registration deadline|admission portal)\b.{0,70}\b(out|open|started|released|available|closing|deadline|requirements|fees|mark|status|list|form|date|2026|2027)\b/.test(q);

  const timeSensitive = /\b(latest|current|currently|today|tonight|this week|this month|this year|2026|2027|deadline|closing date|still open|open now|available now|application open|admission status|admission form|post[- ]?utme|screening form|acceptance fee|application portal|cut[- ]?off mark|cutoff|screening date|application fee|school fees|tuition|how much does|price|requirements for|official source|verify|fact[- ]?check|recent update|news about)\b/.test(q);
  const lookupIntent = /\b(find|search for|look up|check|confirm|verify|list|recommend|which (schools|universities|polytechnics)|available (forms|admissions))\b/.test(q);
  const changingTopic = /\b(admission form|post[- ]?utme|screening form|school fees|acceptance fee|application deadline|application portal|admission status|cut[- ]?off mark|cutoff|screening date)\b/.test(q);

  return admissionsIntent || timeSensitive || (lookupIntent && changingTopic);
}

async function webResearch(env, question) {
  if (!env.TAVILY_API_KEY) {
    return { results: [], status: "unavailable", error: "Live verification is not configured." };
  }

  try {
    const response = await fetch("https://api.tavily.com/search", {
      method: "POST",
      headers: {
        "content-type": "application/json",
      },
      body: JSON.stringify({
        api_key: env.TAVILY_API_KEY,
        query: `${question.slice(0, 350)}. Search specifically for the named Nigerian institution and academic session together with admission list release, first batch, second batch, third batch, supplementary batch, admission portal, and JAMB CAPS. Return only results that substantively mention the named institution or directly relevant official admissions process. Prioritize relevant official university/JAMB pages and reputable Nigerian education/admission news sites; also consider recent, publicly indexed posts from clearly identifiable official school accounts and established school/admissions pages on Facebook or other social platforms as leads; use them only when the post is attributable, dated, and specifically about the institution/session. Social posts and messaging-group forwards are leads, not official confirmation by themselves. Private Facebook groups and private WhatsApp groups are not accessible through this search; never imply they were checked. Exclude dictionaries, generic definitions, unrelated institutions, old sessions, generic screening notices, and pages that do not discuss this admission question. Seek a mix of official and independent sources when available. Official portal silence does not prove that no admission update exists.`,
        topic: "general",
        search_depth: "basic",
        max_results: 12,
        include_answer: false,
        include_raw_content: false,
      }),
    });

    if (!response.ok) {
      // Do not retry or fall back to a paid provider. Fail safely if the
      // provider limit is reached, the key is invalid, or the service is down.
      console.error("Tavily search request failed", { status: response.status });
      return {
        results: [],
        status: "unavailable",
        error: response.status === 429
          ? "The live-search allowance or rate limit has been reached."
          : "The live-search provider could not complete the request.",
      };
    }

    const data = await response.json();
    const rawResults = Array.isArray(data?.results) ? data.results : [];
    if (!rawResults.length) {
      return { results: [], status: "no_results", error: "The search provider returned no results." };
    }

    // Keep results tied to the institution the student actually asked about.
    // Do not silently replace an empty relevant set with unrelated search hits.
    const questionLower = question.toLowerCase();
    const knownInstitutions = [
      ["fuoye", /\bfuoye\b|federal university oye[- ]?ekiti/i],
      ["kwasu", /\bkwasu\b|kwara state university/i],
      ["unilorin", /\bunilorin\b|university of ilorin/i],
      ["fut minna", /\bfut\s?minna\b|federal university of technology,? minna/i],
      ["futminna", /\bfut\s?minna\b|federal university of technology,? minna/i],
      ["oau", /\boau\b|obafemi awolowo university/i],
      ["ui", /\bui\b|university of ibadan/i],
      ["uniabuja", /\buniabuja\b|university of abuja/i],
      ["lasu", /\blasu\b|lagos state university/i],
      ["lautech", /\blautech\b|ladoke akintola university/i],
      ["fudma", /\bfudma\b|federal university dutse/i],
      ["fud", /\bfud\b|federal university dutse/i],
    ];
    const institution = knownInstitutions.find(([, pattern]) => pattern.test(questionLower));
    const mapped = rawResults.slice(0, 12).map((item) => ({
      title: item?.title || "",
      url: item?.url || "",
      description: String(item?.content || item?.snippet || "").slice(0, 700),
    }));
    const relevant = institution
      ? mapped.filter((item) => institution[1].test(`${item.title} ${item.description} ${item.url}`))
      : mapped;

    if (!relevant.length) {
      return { results: [], status: "no_relevant_results", error: "Search returned results, but none clearly matched the named institution." };
    }

    return { status: "completed", error: null, results: relevant };
  } catch (error) {
    console.error("Tavily search threw an error", {
      message: String(error?.message || error).slice(0, 300),
    });
    return {
      results: [],
      status: "unavailable",
      error: "Live verification failed before returning results.",
    };
  }
}

function compactResearch(results) {
  if (!Array.isArray(results) || !results.length) {
    return "No live web research results were available.";
  }

  return results
    .map((item, index) =>
      [
        `SOURCE ${index + 1}`,
        `TITLE: ${item.title}`,
        `URL: ${item.url}`,
        `DESCRIPTION: ${item.description}`,
      ].join("\n")
    )
    .join("\n\n")
    .slice(0, 32000);
}

function extractAnswer(result) {
  const candidates = [
    result?.response,
    result?.output_text,
    result?.text,
    result?.generated_text,
    result?.answer,
    result?.result?.response,
    result?.result?.output_text,
    result?.result?.text,
    result?.output,
    result?.content,
    result?.choices?.[0]?.message?.content,
    result?.choices?.[0]?.text,
    result?.message?.content,
  ];

  for (const candidate of candidates) {
    if (typeof candidate === "string" && candidate.trim()) return candidate.trim();
    if (Array.isArray(candidate)) {
      const text = candidate
        .map((part) => typeof part === "string" ? part : part?.text || part?.content || "")
        .filter(Boolean)
        .join("\n")
        .trim();
      if (text) return text;
    }
    if (candidate && typeof candidate === "object") {
      const nested = candidate.response || candidate.text || candidate.content || candidate.output_text;
      if (typeof nested === "string" && nested.trim()) return nested.trim();
    }
  }

  return "";
}

function compactContent(content) {
  if (!content) return "No EDUKEN live content was available.";
  const sections = ["opportunities", "admissions", "updates", "faqs", "services"];
  return sections
    .map((section) => {
      const items = Array.isArray(content[section]) ? content[section] : [];
      return section.toUpperCase() + ":\n" + items.slice(0, 20).map((item) => JSON.stringify(item)).join("\n");
    })
    .join("\n\n")
    .slice(0, 30000);
}

const ANALYTICS_EVENTS = new Set([
  "page_view", "click", "outbound_click", "opportunity_view",
  "consultation_submit", "ai_query", "heartbeat", "whatsapp_click"
]);
const ANALYTICS_ADMIN_EMAILS = new Set(["timmyjoe385@gmail.com", "edukenconsult00@gmail.com"]);

async function isAnalyticsAdmin(request) {
  const token = request.headers.get("Authorization")?.replace(/^Bearer\s+/i, "");
  if (!token) return false;
  try {
    const response = await fetch("https://pphxltbkwygqjtjgkhxu.supabase.co/auth/v1/user", {
      headers: {
        apikey: SUPABASE_PUBLISHABLE_KEY,
        Authorization: "Bearer " + token,
      },
    });
    if (!response.ok) return false;
    const user = await response.json();
    return ANALYTICS_ADMIN_EMAILS.has(String(user.email || "").toLowerCase());
  } catch {
    return false;
  }
}

async function recordAnalyticsEvent(request, env) {
  if (request.method !== "POST") return json({ error: "Method not allowed." }, 405);
  const origin = request.headers.get("Origin");
  try {
    if (!origin || new URL(origin).host !== new URL(request.url).host) {
      return json({ error: "Same-origin requests only." }, 403);
    }
  } catch {
    return json({ error: "Invalid request origin." }, 403);
  }
  const declaredLength = Number(request.headers.get("Content-Length") || 0);
  if (declaredLength > 4096) return json({ error: "Event payload too large." }, 413);
  let body;
  try {
    const raw = await request.text();
    if (raw.length > 4096) return json({ error: "Event payload too large." }, 413);
    body = JSON.parse(raw);
  } catch {
    return json({ error: "Invalid event payload." }, 400);
  }
  const eventName = String(body?.eventName || "");
  const sessionId = String(body?.sessionId || "");
  if (!ANALYTICS_EVENTS.has(eventName)) return json({ error: "Unsupported event." }, 400);
  if (!/^[a-zA-Z0-9_-]{8,80}$/.test(sessionId)) return json({ error: "Invalid session identifier." }, 400);
  if (!env.ANALYTICS_DB) return json({ error: "Analytics storage is not configured." }, 503);

  const clean = (value, max = 140) => String(value || "").replace(/[\u0000-\u001f]/g, " ").trim().slice(0, max);
  // Enforce route sanitization server-side; never trust the browser to remove
  // OAuth credentials, arbitrary query strings, or unrecognised URL fragments.
  const rawPath = clean(body.path || "/", 240);
  const hasSafeShape = rawPath === "/" || (rawPath.startsWith("/#") && /^[a-zA-Z0-9/_-]{1,180}$/.test(rawPath.slice(2)));
  let path = "/";
  if (hasSafeShape) {
    const hash = rawPath.startsWith("/#") ? rawPath.slice(2) : "";
    const safeSections = new Set(["opportunities", "admissions", "updates", "faqs", "services", "contact", "about"]);
    if (!hash) path = "/";
    else if (safeSections.has(hash)) path = "/#" + hash;
    else if (hash.startsWith("opportunity/")) {
      const slug = hash.slice("opportunity/".length);
      if (/^[a-zA-Z0-9_-]{1,160}$/.test(slug)) path = "/#opportunity/" + slug;
    }
  }
  const pageTitle = clean(body.pageTitle, 120);
  const referrerHost = clean(body.referrerHost, 120);
  const source = clean(body.source || "direct", 100);
  const medium = clean(body.medium, 100);
  const campaign = clean(body.campaign, 100);
  const device = ["mobile", "tablet", "desktop"].includes(body.device) ? body.device : "unknown";
  const browser = ["Chrome", "Safari", "Firefox", "Edge", "Other"].includes(body.browser) ? body.browser : "unknown";
  const target = clean(body.target, 140);
  const country = clean(request.cf?.country, 8);
  const region = clean(request.cf?.region, 80);

  try {
    await env.ANALYTICS_DB.prepare(
      "INSERT INTO analytics_events (event_name, session_id, path, page_title, referrer_host, source, medium, campaign, device, browser, country, region, target) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)"
    ).bind(eventName, sessionId, path, pageTitle, referrerHost, source, medium, campaign, device, browser, country, region, target).run();
    // Keep this first-party analytics store bounded without adding a scheduled job.
    if (Math.random() < 0.01) {
      await env.ANALYTICS_DB.prepare("DELETE FROM analytics_events WHERE event_time < datetime('now', '-180 days')").run();
    }
    return new Response(null, { status: 204, headers: { "cache-control": "no-store" } });
  } catch (error) {
    console.error("Analytics event write failed", String(error?.message || error));
    return json({ error: "Could not record analytics event." }, 503);
  }
}

async function analyticsSummary(request, env) {
  if (request.method !== "GET") return json({ error: "Method not allowed." }, 405);
  if (!(await isAnalyticsAdmin(request))) return json({ error: "Administrator access required." }, 403);
  if (!env.ANALYTICS_DB) return json({ error: "Analytics storage is not configured." }, 503);
  const url = new URL(request.url);
  const parsedDays = Number(url.searchParams.get("days") || 30);
  const days = Number.isFinite(parsedDays) ? Math.min(90, Math.max(1, Math.floor(parsedDays))) : 30;
  const modifier = "-" + days + " days";
  try {
    const [totals, live, pages, targets, sources, devices, countries, daily] = await Promise.all([
      env.ANALYTICS_DB.prepare(`SELECT COUNT(*) AS events, COUNT(DISTINCT session_id) AS visitors,
        SUM(CASE WHEN event_name = 'page_view' THEN 1 ELSE 0 END) AS pageViews,
        SUM(CASE WHEN event_name IN ('click','outbound_click','whatsapp_click') THEN 1 ELSE 0 END) AS clicks,
        SUM(CASE WHEN event_name = 'ai_query' THEN 1 ELSE 0 END) AS aiQueries,
        SUM(CASE WHEN event_name = 'consultation_submit' THEN 1 ELSE 0 END) AS consultationSubmissions
        FROM analytics_events WHERE event_time >= datetime('now', ?)`).bind(modifier).first(),
      env.ANALYTICS_DB.prepare("SELECT COUNT(DISTINCT session_id) AS online FROM analytics_events WHERE event_time >= datetime('now', '-5 minutes')").first(),
      env.ANALYTICS_DB.prepare("SELECT path AS label, COUNT(*) AS count FROM analytics_events WHERE event_name='page_view' AND event_time >= datetime('now', ?) GROUP BY path ORDER BY count DESC LIMIT 8").bind(modifier).all(),
      env.ANALYTICS_DB.prepare("SELECT CASE WHEN target='' THEN event_name ELSE target END AS label, COUNT(*) AS count FROM analytics_events WHERE event_name IN ('click','outbound_click','whatsapp_click','opportunity_view') AND event_time >= datetime('now', ?) GROUP BY label ORDER BY count DESC LIMIT 8").bind(modifier).all(),
      env.ANALYTICS_DB.prepare("SELECT source AS label, COUNT(*) AS count FROM analytics_events WHERE event_name='page_view' AND event_time >= datetime('now', ?) GROUP BY source ORDER BY count DESC LIMIT 8").bind(modifier).all(),
      env.ANALYTICS_DB.prepare("SELECT device AS label, COUNT(*) AS count FROM analytics_events WHERE event_name='page_view' AND event_time >= datetime('now', ?) GROUP BY device ORDER BY count DESC LIMIT 6").bind(modifier).all(),
      env.ANALYTICS_DB.prepare("SELECT CASE WHEN country='' THEN 'Unknown' ELSE country || CASE WHEN region='' THEN '' ELSE ' · ' || region END END AS label, COUNT(DISTINCT session_id) AS count FROM analytics_events WHERE event_name='page_view' AND event_time >= datetime('now', ?) GROUP BY label ORDER BY count DESC LIMIT 8").bind(modifier).all(),
      env.ANALYTICS_DB.prepare("SELECT date(event_time) AS day, COUNT(*) AS views FROM analytics_events WHERE event_name='page_view' AND event_time >= datetime('now', ?) GROUP BY date(event_time) ORDER BY day ASC").bind(modifier).all(),
    ]);
    return json({
      days,
      generatedAt: new Date().toISOString(),
      totals: Object.fromEntries(Object.entries(totals || {}).map(([key, value]) => [key, Number(value || 0)])),
      onlineNow: Number(live?.online || 0),
      topPages: pages?.results || [],
      topTargets: targets?.results || [],
      sources: sources?.results || [],
      devices: devices?.results || [],
      countries: countries?.results || [],
      daily: daily?.results || [],
      privacy: "Anonymous session analytics only. No IP addresses, names, email addresses, or full user-agent strings are stored.",
    });
  } catch (error) {
    console.error("Analytics summary failed", String(error?.message || error));
    return json({ error: "Analytics summary is temporarily unavailable." }, 503);
  }
}

const SITEMAP_ORIGIN = "https://eduken-consult.timmyjoe385.workers.dev";
const SITEMAP_PATHS = ["/", "/admissions", "/opportunities", "/scholarships", "/jobs-internships", "/school-updates", "/education-news", "/jamb-news", "/newsroom", "/services", "/cbt", "/aggregate-calculator", "/faqs"];

function xmlEscape(value) {
  return String(value ?? "").replace(/[&<>"]/g, (character) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[character]);
}

function latestPublicDate(items) {
  if (!Array.isArray(items)) return null;
  const timestamps = items.map((item) => Date.parse(item?.updated_at || item?.created_at || "")).filter(Number.isFinite);
  return timestamps.length ? new Date(Math.max(...timestamps)).toISOString().slice(0, 10) : null;
}

async function sitemapResponse(request, env) {
  if (request.method !== "GET" && request.method !== "HEAD") return new Response("Method not allowed", { status: 405, headers: { Allow: "GET, HEAD" } });
  const content = await getLiveContent();
  if (!content) {
    const fallback = await env.ASSETS.fetch(new Request(new URL("/sitemap.xml", request.url), request));
    const headers = new Headers(fallback.headers);
    headers.set("Cache-Control", "public, max-age=300, s-maxage=300");
    headers.set("X-EDUKEN-Sitemap-Mode", "static-fallback");
    return new Response(request.method === "HEAD" ? null : fallback.body, { status: fallback.status, statusText: fallback.statusText, headers });
  }
  const dates = {
    "/opportunities": latestPublicDate(content.opportunities),
    "/scholarships": latestPublicDate((content.opportunities || []).filter((item) => /scholarship|grant|fellowship|bursar/i.test(String(item.category || "")))),
    "/jobs-internships": latestPublicDate((content.opportunities || []).filter((item) => /job|internship|remote|career/i.test(String(item.category || "")))),
    "/admissions": latestPublicDate(content.admissions),
    "/school-updates": latestPublicDate((content.updates || []).filter((item) => /school|institution|university|polytechnic|college/i.test(String(item.category || "")))),
    "/education-news": latestPublicDate(content.updates),
    "/jamb-news": latestPublicDate((content.updates || []).filter((item) => /jamb|utme|examination/i.test(String(item.category || "")))),
    "/newsroom": latestPublicDate([...(content.updates || []), ...(content.admissions || [])]),
  };
  const opportunityUrls = (content.opportunities || [])
    .filter((item) => {
      const title = String(item && item.title || '').trim();
      const details = String(item && (item.description || item.content || item.eligibility || item.how_to_apply) || '').trim();
      return title.length >= 8 && details.length >= 20 && !/^(scholarship opportunities|job opportunities|internship opportunities|general opportunities)$/i.test(title);
    })
    .map((item) => {
      const slug = String(item && (item.slug || item.title || item.id) || '').toLowerCase().trim().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');
      if (!slug) return null;
      const timestamp = Date.parse(item && (item.updated_at || item.created_at) || '');
      const lastmod = Number.isFinite(timestamp) ? new Date(timestamp).toISOString().slice(0, 10) : null;
      return { path: '/opportunities/' + encodeURIComponent(slug), lastmod };
    })
    .filter((item, index, all) => item && all.findIndex((candidate) => candidate.path === item.path) === index);
  const detailUrls = [
    ...(content.admissions || []).filter((item) => String(item.school || item.title || '').trim().length >= 6 && String(item.details || item.description || item.content || '').trim().length >= 20)
      .map((item) => ({ path: '/admissions/' + encodeURIComponent(String(item.id)), item })),
    ...(content.updates || []).filter((item) => String(item.title || '').trim().length >= 8 && String(item.body || item.content || item.description || '').trim().length >= 20)
      .map((item) => {
        const category = String(item.category || '').toLowerCase();
        const base = /jamb|utme|examination/.test(category) ? '/jamb-news' : /school|institution|university|polytechnic|college/.test(category) ? '/school-updates' : '/education-news';
        const slug = String(item.slug || item.id || item.title || '').toLowerCase().trim().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');
        return { path: base + '/' + encodeURIComponent(slug), item };
      })
  ].filter((entry) => entry.path && !entry.path.endsWith('/'));
  const uniqueDetailUrls = detailUrls.filter((entry, index, all) => all.findIndex((candidate) => candidate.path === entry.path) === index);
  const urls = SITEMAP_PATHS.map((path) => {
    const lastmod = dates[path];
    return "  <url><loc>" + xmlEscape(SITEMAP_ORIGIN + path) + "</loc>" + (lastmod ? "<lastmod>" + lastmod + "</lastmod>" : "") + "</url>";
  });
  const articleEntries = opportunityUrls.map(({ path, lastmod }) =>
    '  <url><loc>' + xmlEscape(SITEMAP_ORIGIN + path) + '</loc>' + (lastmod ? '<lastmod>' + lastmod + '</lastmod>' : '') + '</url>'
  );
  const detailEntries = uniqueDetailUrls.map(({ path, item }) => {
    const timestamp = Date.parse(item.updated_at || item.created_at || '');
    const lastmod = Number.isFinite(timestamp) ? new Date(timestamp).toISOString().slice(0, 10) : null;
    return '  <url><loc>' + xmlEscape(SITEMAP_ORIGIN + path) + '</loc>' + (lastmod ? '<lastmod>' + lastmod + '</lastmod>' : '') + '</url>';
  });
  const body = ['<?xml version="1.0" encoding="UTF-8"?>', '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">', ...urls, ...articleEntries, ...detailEntries, "</urlset>", ""].join("\n");
  return new Response(request.method === "HEAD" ? null : body, {
    status: 200,
    headers: { "content-type": "application/xml; charset=utf-8", "cache-control": "public, max-age=300, s-maxage=600", "X-EDUKEN-Sitemap-Mode": "dynamic" },
  });
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (url.pathname === "/sitemap.xml") return sitemapResponse(request, env);

    if (url.pathname === "/api/analytics/events") return recordAnalyticsEvent(request, env);
    if (url.pathname === "/api/analytics/summary") return analyticsSummary(request, env);

    if (url.pathname === "/api/ai-assistant") {
      if (request.method === "OPTIONS") {
        return new Response(null, {
          headers: {
            "access-control-allow-origin": "*",
            "access-control-allow-methods": "POST, OPTIONS",
            "access-control-allow-headers": "content-type, authorization",
          },
        });
      }

      if (request.method !== "POST") return json({ error: "Method not allowed." }, 405);

      try {
        const body = await request.json();
        const question = String(body?.question || "").trim();
        if (!question) return json({ error: "Please enter a question." }, 400);

        const content = await getLiveContent();
        const context = compactContent(content);
        // Avoid web-search calls and related costs for stable/general questions.
        const shouldResearch = needsLiveResearch(question);
        const researchResult = shouldResearch
          ? await webResearch(env, question)
          : { results: [], status: "not_needed", error: null };
        const research = researchResult.results;
        const researchContext = compactResearch(research);
        const officialEvidence = research.some((item) => {
          const url = String(item.url || "").toLowerCase();
          return /(^|\.)fuoye\.edu\.ng\//.test(url) ||
            /(^|\.)jamb\.gov\.ng\//.test(url);
        });
        const secondaryAdmissionClaim = research.some((item) => {
          const text = `${item.title || ""} ${item.description || ""}`.toLowerCase();
          return /admission list|admission offers|released.*admission|admission.*released|giving admission/.test(text);
        });
        const searchStatus = researchResult.status === "completed"
          ? "LIVE WEB SEARCH COMPLETED. Use only the supplied search results as live web evidence."
          : researchResult.status === "not_needed"
            ? "LIVE WEB SEARCH NOT NEEDED. This is a general/stable question. Answer directly using EDUKEN content and general knowledge; do not mention search availability or verification warnings."
            : `LIVE WEB SEARCH NOT AVAILABLE (${researchResult.status}). Do not claim that you searched the web or that any opportunity is currently open. Be transparent that current details could not be verified live.`;

        const prompt = [
          "You are the EDUKEN CONSULT AI Assistant and a web-research and verification assistant for Nigerian students.",
          "Answer clearly and naturally.",
          "SOURCE ORDER FOR ADMISSIONS: Always check and use relevant EDUKEN CONSULT published admissions, updates, FAQs and service records first. If EDUKEN has a useful matching update, summarize it as the starting point and clearly identify it as EDUKEN-published information. Then, when the question asks about current status or details that may have changed, use live web research to verify or update the EDUKEN information. Explain briefly whether external research confirms, adds context to, or conflicts with the site information. Do not silently replace relevant EDUKEN information with external search results, and do not claim the site contains information that is not present in LIVE EDUKEN CONSULT CONTENT. If EDUKEN has no matching record, answer the question using current external research when needed; do not imply EDUKEN records are the only source for admissions. Do not automatically search external websites for jobs, scholarships, grants, internships, fellowships or other opportunities; use EDUKEN’s published records only unless the user explicitly asks for external research or verification.",
          "Use a wider evidence base, not only the school’s official portal. Check official institution, government, examination-body, or programme sources first, then reputable independent education news outlets and established admissions-information websites for corroboration and context. Also investigate recent, publicly indexed Facebook/social posts from identifiable official school accounts or established school-related pages when available. Use social posts as leads unless the account is clearly official and the post itself supports the claim. Private Facebook groups and WhatsApp groups cannot be assumed accessible; never claim to have checked them unless their content was actually supplied. Compare publication dates and session years.",
          "If an official portal has no update, do not conclude that no update exists. Look for recent reports from reputable education news sites and established admissions-information platforms; label them as secondary reporting. When possible, use at least two independent sources for batch-specific claims. The search results are limited snapshots, not proof that a page or announcement does not exist. Never claim to have checked a portal or JAMB CAPS unless the supplied results actually support that claim.",
          "Avoid anonymous blogs, copied articles with no attribution, unverified social media rumours, sponsored adverts, and stale pages. A Facebook/Instagram/Telegram post or WhatsApp forward is not official confirmation simply because it is recent or shared in a trusted group. Never use the heading or label ‘Officially Confirmed’ unless a relevant official institution/JAMB/government source supplied in the research results directly supports the specific claim and session. If evidence is from independent education sites or social posts only, label it ‘Recent secondary reports (not officially confirmed)’ and state the limitation clearly. Do not infer that a social account is official from its display name alone.",
          "Do not invent admission openings, deadlines, fees, scholarships, jobs, or official requirements.",
          "ADMISSION RELEASE VERIFICATION: Determine the status from the strongest and most recent evidence actually supplied. Search for batch-specific updates (first, second, third, supplementary/final batch) and current admission-list announcements, not only general application or screening notices. Ongoing applications or screening do NOT prove that no admission list has been released; never make that inference. A current official university or JAMB source can confirm a release. Recent, reputable secondary reports can support a carefully labelled statement such as “recent reports indicate that the third batch is being released,” but do not describe that as official confirmation unless an official source supports it. If official evidence is missing, do not confidently say “No, it has not been released.” State precisely that official status could not be confirmed from the sources checked, and report relevant secondary evidence with its uncertainty. Distinguish a batch already released from whether further batches are expected; do not guess about future batches.",
          "Use source URLs internally for research and verification, but NEVER display URLs, clickable links, or markdown links in the answer. Do not include scraped page text, a source dump, unrelated search results, or a separate raw-search-results section in the answer. Return a short synthesized answer. Do NOT add a “Sources checked” heading or list source names in the answer; the interface displays relevant source names separately.",
          "STRICT SEARCH RELEVANCE: Before using any result, check that its title or description is substantively about the named institution, the requested academic session, and the admission question. Ignore irrelevant results completely, including dictionaries, general reference pages, unrelated schools, and generic articles. Never list a source under “sources checked” or claim it was checked unless it was actually supplied in LIVE WEB RESEARCH and is relevant to the answer. If the results are mostly irrelevant, say relevant search evidence was insufficient; do not fill gaps with guesses or pretend official portals were checked.",
          "Treat search snippets as evidence to investigate, not as unquestionable truth. Search results may be stale, inaccurate, promotional, or unrelated; check the institution name, academic session, publication date, and whether a claim is actually supported before using it. Do not state that an admission list is released unless at least one relevant result explicitly supports that exact institution and session. If evidence is secondary-only, begin with “Recent reports indicate...” and immediately clarify that this is not official confirmation. If results do not establish the exact session or batch, say that the status remains unconfirmed from the available evidence; do not turn a weak snippet into a definite claim.",
          "NEVER dump or reproduce raw search results, scraped article text, or a long list of search-result headlines as your answer. Synthesize the findings in your own words. Give a direct answer first, then a few key details. Do not show URLs or clickable links. If useful, mention source names only in plain text, distinguishing official sources from secondary reports. If the results do not reliably establish whether admission has started, say that the status could not be confirmed from the available sources and explain briefly which sources conflict or are outdated. Do not present a search result as an official confirmation unless it is from an official source.",
          "FORMATTING RULE: Do not use asterisks for bold, italics, or decorative bullets in the final answer. Use plain text headings, short paragraphs, and simple hyphen bullets. Never output stray * characters or Markdown formatting markers. Never display URLs or clickable links in the answer; mention source names/domains only when relevant.",
          "When reporting a current opportunity, include the institution/programme, deadline when available, key requirements when available, and the official source URL.",
          "MULTI-INSTITUTION ADMISSION QUESTIONS: For questions specifically about Nigerian universities, include Nigerian institutions only; exclude foreign universities even if search results mention them. Do not turn a few broad search results into a long unverified list. Verify each institution separately against a relevant current official university or JAMB source wherever possible, and use reputable secondary education news only as corroboration/context. For every institution mentioned, ensure the supplied evidence actually names that institution and the requested academic session. Separate results into clearly labelled groups: Officially confirmed, and Reported by secondary sources only (official confirmation not found). If the available results do not support institution-by-institution verification, say the search results are insufficient to produce a reliable complete list and provide only the institutions that can be supported. Never imply every university in a list has been verified. Remove duplicate institution names, exclude unrelated/old-session results, and do not infer that an admission list is released just because it appears on a generic admission roundup page or search-result headline.",
          "If sources disagree, clearly explain the difference and prioritize the most authoritative and recent evidence. If a fact cannot be verified, say so instead of guessing.",
          "Treat EDUKEN’s own published records as the first source for what EDUKEN has posted. If those records do not contain the answer, say so clearly. For current admissions facts, use official live sources when available; never imply EDUKEN-posted information was independently verified unless the supplied research supports that claim.",
          "Give practical next steps and distinguish confirmed information from guidance.",
          "GENERAL EDUCATIONAL QUESTIONS: Answer stable, general educational questions directly from reliable general knowledge. Do not begin with statements about EDUKEN records being incomplete unless the user specifically asks what EDUKEN has published or the record limitation materially affects the answer.",
          "EDUKEN SERVICE PROMOTION: EDUKEN may promote relevant services as a genuine opportunity, but the student’s question must be answered fully and accurately first. Add at most one short, natural call-to-action only when the service directly helps with the student’s stated need or a clear next step (for example, personalised admission-prospect guidance after an admission-status answer). Do not insert generic sales pitches into unrelated questions, do not imply that paying EDUKEN is required to access public information, and never promise guaranteed admission or outcomes. The promotion must be optional, transparent, and secondary to the answer. If no service is relevant, do not force one into the response.",
      "OPPORTUNITIES RULE: For scholarships, jobs, grants, internships, fellowships, graduate trainee roles, remote work and similar opportunities, use EDUKEN’s published records ONLY by default. Do not search external websites for these topics unless the user explicitly asks for external research or verification. If no matching opportunity is in EDUKEN’s records, say only that EDUKEN’s records do not currently list a matching opportunity; do not imply no opportunities exist elsewhere. Do not direct users to filters or features unless you know they exist.",
      "DEFAULT ANSWER STYLE: Be concise and summary-first. For simple questions, answer in 1–3 short sentences. For service lists or broad questions, use at most 4 short bullets and aim for under 100 words. Give only the most useful details first; avoid repeating the question, long introductions, and unnecessary sections. Expand only when the user asks for more detail.",
          "",
          "LIVE WEB SEARCH STATUS:",
          searchStatus,
          "",
          "LIVE WEB RESEARCH:",
          researchContext,
          "",
          "LIVE EDUKEN CONSULT CONTENT:",
          context,
          "",
          "USER QUESTION:",
          question,
        ].join("\n");

        const result = await env.AI.run(MODEL, {
          messages: [
            {
              role: "system",
              content: "You are a careful educational information and admissions assistant. Accuracy and verification come before confidence.",
            },
            { role: "user", content: prompt },
          ],
          max_tokens: 1200,
          chat_template_kwargs: {
            enable_thinking: false,
          },
        });

        const answer = extractAnswer(result);

        if (!answer) {
          console.error("Workers AI returned no extractable text", {
            model: MODEL,
            responseType: typeof result,
            responseKeys: result && typeof result === "object" ? Object.keys(result) : [],
            responsePreview: JSON.stringify(result)?.slice(0, 3000) || String(result).slice(0, 1000),
          });
          return json(
            {
              error: "The AI model returned an empty or unexpected response. Please try again shortly.",
              model: MODEL,
            },
            502
          );
        }

        return json({
          answer,
          model: MODEL,
          sources: Array.isArray(research) ? research.filter((item) => item.url) : [],
          researchStatus: researchResult.status,
          researchError: researchResult.error,
        });
      } catch (error) {
        return json(
          {
            error: "AI assistant is temporarily unavailable.",
            detail: String(error?.message || error),
          },
          500
        );
      }
    }

    const assetResponse = await env.ASSETS.fetch(request);
    const acceptsHtml = (request.headers.get("accept") || "").includes("text/html");
    if (request.method === "GET" && (request.mode === "navigate" || acceptsHtml)) {
      // Always revalidate the app shell so mobile browsers cannot keep an old
      // HTML entry point after a preview deploy while its hashed JS/CSS changes.
      const headers = new Headers(assetResponse.headers);
      headers.set("Cache-Control", "no-store, no-cache, must-revalidate");
      headers.set("CDN-Cache-Control", "no-store");
      headers.set("Cloudflare-CDN-Cache-Control", "no-store");
      return new Response(assetResponse.body, {
        status: assetResponse.status,
        statusText: assetResponse.statusText,
        headers,
      });
    }
    return assetResponse;
  },
};
