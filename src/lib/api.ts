import { shouldBlockWrite, PRODUCTION_SUPABASE_URL } from './api-safety.js';

// Use direct Vite env references so the build statically injects preview-scoped values.
const PRODUCTION_SUPABASE_KEY = 'sb_publishable__qH331oDMJzmjqlOig3C0Q_EIHRa24p';
const suppliedSupabaseUrl = String(import.meta.env.VITE_SUPABASE_URL || '').trim();
const suppliedPublishableKey = String(import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY || '').trim();
const SUPABASE_URL = (suppliedSupabaseUrl || PRODUCTION_SUPABASE_URL).replace(/\/+$/, '');
const SUPABASE_KEY = suppliedPublishableKey || PRODUCTION_SUPABASE_KEY;
const ALLOW_TEST_WRITES =
  import.meta.env.VITE_ENABLE_TEST_WRITES === 'true' &&
  Boolean(suppliedSupabaseUrl && suppliedPublishableKey) &&
  SUPABASE_URL !== PRODUCTION_SUPABASE_URL &&
  SUPABASE_KEY !== PRODUCTION_SUPABASE_KEY;
const ALLOW_CBT_TEST_WRITES =
  import.meta.env.VITE_ENABLE_CBT_TEST_WRITES === 'true' &&
  Boolean(suppliedSupabaseUrl && suppliedPublishableKey) &&
  SUPABASE_URL !== PRODUCTION_SUPABASE_URL &&
  SUPABASE_KEY !== PRODUCTION_SUPABASE_KEY;

// Expose the resolved backend mode so preview-only UI reads use the same isolated test project as writes.
export const usesIsolatedTestBackend = ALLOW_TEST_WRITES;
// Production Flutterwave UI is opt-in at build time and never enabled in the isolated test preview.
export const isFlutterwaveLiveUiEnabled = import.meta.env.VITE_ENABLE_FLUTTERWAVE_LIVE === 'true' && !ALLOW_TEST_WRITES;
const API_BASE = SUPABASE_URL + '/functions/v1/eduken-api';
const SESSION_KEY = 'eduken_auth_session';
// Supabase's previous default browser key may still contain returning students' valid
// sessions from before EDUKEN introduced its shared session key. Read it as a
// compatibility fallback and migrate it without deleting or changing the account.
const LEGACY_SESSION_KEYS = ['sb-pphxltbkwygqjtjgkhxu-auth-token'];

// Keep slow mobile connections from leaving controls spinning indefinitely.
// Read requests may be retried safely; writes are never replayed automatically.
const REQUEST_TIMEOUT_MS = 18000;
const READ_RETRY_DELAY_MS = 300;
const inFlightReads = new Map<string, Promise<any>>();

const fetchWithTimeout = async (input: RequestInfo | URL, init: RequestInit = {}, timeoutMs = REQUEST_TIMEOUT_MS) => {
  const controller = new AbortController();
  const externalSignal = init.signal;
  const abortFromCaller = () => controller.abort();
  if (externalSignal?.aborted) controller.abort();
  else externalSignal?.addEventListener('abort', abortFromCaller, { once: true });
  const timeout = window.setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(input, { ...init, signal: controller.signal });
  } catch (error) {
    if (controller.signal.aborted && !externalSignal?.aborted) {
      throw new Error('The request took too long. Check your connection and try again.');
    }
    throw error;
  } finally {
    window.clearTimeout(timeout);
    externalSignal?.removeEventListener('abort', abortFromCaller);
  }
};

type Session = {
  access_token: string;
  refresh_token?: string;
  expires_at?: number;
  user?: any;
};

const getAvailableSessionStores = (): Storage[] => {
  const stores: Storage[] = [];
  // Access each browser storage property separately: some privacy modes can
  // throw while retrieving localStorage itself, before any getItem call.
  try { if (window.localStorage) stores.push(window.localStorage); } catch { /* try sessionStorage */ }
  try { if (window.sessionStorage) stores.push(window.sessionStorage); } catch { /* no tab storage */ }
  return stores;
};

const readSession = (): Session | null => {
  // localStorage is the durable store. Keep a same-tab sessionStorage copy as
  // a recovery path for mobile browsers that intermittently deny localStorage.
  const stores = getAvailableSessionStores();
  for (const storage of stores) {
    try {
      const raw = storage.getItem(SESSION_KEY);
      if (!raw) continue;
      const parsed = JSON.parse(raw);
      if (parsed && typeof parsed.access_token === 'string' && parsed.access_token) return parsed;
    } catch {
      // Try the other browser store rather than treating one storage failure as sign-out.
    }
  }

  // Older releases used Supabase's default storage key. Reuse that same account
  // session and migrate only the local browser copy; never create a new user.
  for (const storage of stores) {
    for (const legacyKey of LEGACY_SESSION_KEYS) {
      try {
        const raw = storage.getItem(legacyKey);
        if (!raw) continue;
        const parsed = JSON.parse(raw);
        if (!parsed || typeof parsed.access_token !== 'string' || !parsed.access_token) continue;
        const migrated: Session = {
          access_token: parsed.access_token,
          refresh_token: typeof parsed.refresh_token === 'string' ? parsed.refresh_token : undefined,
          expires_at: Number.isFinite(Number(parsed.expires_at))
            ? Number(parsed.expires_at)
            : Math.floor(Date.now() / 1000) + Number(parsed.expires_in || 3600),
          user: parsed.user,
        };
        const serialized = JSON.stringify(migrated);
        for (const target of stores) {
          try { target.setItem(SESSION_KEY, serialized); } catch { /* keep the legacy copy available */ }
        }
        return migrated;
      } catch {
        // Continue looking in the other available browser store.
      }
    }
  }
  return null;
};

const writeSession = (session: Session | null) => {
  const serialized = session ? JSON.stringify(session) : null;
  // Mirror sessions so a temporary localStorage failure does not force a
  // returning admin through Google sign-in again on the next page refresh.
  for (const storage of getAvailableSessionStores()) {
    try {
      if (serialized) storage.setItem(SESSION_KEY, serialized);
      else {
        storage.removeItem(SESSION_KEY);
        for (const legacyKey of LEGACY_SESSION_KEYS) storage.removeItem(legacyKey);
      }
    } catch {
      // Continue with the other store. The server still verifies admin access.
    }
  }
  if (typeof window !== 'undefined') window.dispatchEvent(new Event('eduken-auth-changed'));
};

let refreshInFlight: { refreshToken: string; promise: Promise<Session> } | null = null;

const refreshSession = (session: Session): Promise<Session> => {
  if (!session.refresh_token) return Promise.resolve(session);
  if (refreshInFlight?.refreshToken === session.refresh_token) return refreshInFlight.promise;

  const refreshToken = session.refresh_token;
  const pending = (async () => {
    const res = await fetchWithTimeout(
      SUPABASE_URL + '/auth/v1/token?grant_type=refresh_token',
      {
        method: 'POST',
        headers: { apikey: SUPABASE_KEY, 'Content-Type': 'application/json' },
        body: JSON.stringify({ refresh_token: refreshToken }),
      },
      12000
    );
    if (!res.ok) {
      // Never clear a different account's session because an older account's
      // refresh request completed after the user switched accounts.
      const current = readSession();
      if (current?.refresh_token === refreshToken) writeSession(null);
      throw new Error('Session expired. Please sign in again.');
    }
    const next = await res.json();
    const updated = {
      ...session,
      access_token: next.access_token,
      refresh_token: next.refresh_token || refreshToken,
      expires_at: Math.floor(Date.now() / 1000) + Number(next.expires_in || 3600),
      user: next.user || session.user,
    };
    // Persist only when the browser still holds the session that initiated
    // this refresh. The caller still receives its refreshed token for its
    // already-started request, but it cannot overwrite a newer account.
    const current = readSession();
    if (current?.refresh_token === refreshToken) writeSession(updated);
    return updated;
  })();

  refreshInFlight = { refreshToken, promise: pending };
  return pending.finally(() => {
    if (refreshInFlight?.promise === pending) refreshInFlight = null;
  });
};

const validSession = async (sessionOverride?: Session | null) => {
  const session = sessionOverride === undefined ? readSession() : sessionOverride;
  if (!session) return null;
  if (
    !session.expires_at ||
    session.expires_at - 60 > Math.floor(Date.now() / 1000)
  )
    return session;
  return refreshSession(session);
};


const request = async (
  path: string,
  options: RequestInit = {},
  retry = true,
  sessionOverride?: Session | null
): Promise<any> => {
  const method = String(options.method || 'GET').toUpperCase();
  const isolatedCbtTestWrite =
    ALLOW_CBT_TEST_WRITES &&
    window.location.origin !== 'https://eduken-consult.timmy385.workers.dev' &&
    SUPABASE_URL !== PRODUCTION_SUPABASE_URL &&
    /^\/api\/(?:admin\/)?cbt(?:\/|$)/.test(path);
  if (!isolatedCbtTestWrite && shouldBlockWrite(window.location.origin, method, {
    supabaseUrl: SUPABASE_URL,
    allowTestWrites: ALLOW_TEST_WRITES,
  })) {
    throw new Error('Preview safety mode: saving is disabled until a separate test database is connected. No changes were sent to the live database.');
  }
  const session = await validSession(sessionOverride);
  const headers = new Headers(options.headers || {});
  if (!(options.body instanceof FormData)) headers.set('Content-Type', 'application/json');
  headers.set('apikey', SUPABASE_KEY);
  if (session?.access_token)
    headers.set('Authorization', 'Bearer ' + session.access_token);
  let response: Response;
  try {
    response = await fetchWithTimeout(API_BASE + path, { ...options, headers });
  } catch (error) {
    // GET requests are idempotent. Retry once after a brief pause for transient
    // mobile-network failures; never automatically replay a POST/PUT/DELETE.
    if (method === 'GET' && retry) {
      await new Promise(resolve => window.setTimeout(resolve, READ_RETRY_DELAY_MS));
      return request(path, options, false, session);
    }
    throw error;
  }
  if (method === 'GET' && retry && [502, 503, 504].includes(response.status)) {
    await new Promise(resolve => window.setTimeout(resolve, READ_RETRY_DELAY_MS));
    return request(path, options, false, session);
  }
  const text = await response.text();
  let data: any = {};
  try {
    data = text ? JSON.parse(text) : {};
  } catch {
    data = { raw: text };
  }
  if (response.status === 401 && retry && session?.refresh_token) {
    const refreshedSession = await refreshSession(session);
    return request(path, options, false, refreshedSession);
  }
  if (!response.ok) {
    const error = new Error(data.error || 'Request failed.') as Error & { status?: number };
    error.status = response.status;
    throw error;
  }
  return { data };
};

const edgeFunctionRequest = async (
  functionName: string,
  method: string,
  body: any,
  route: string,
  retry = true,
  sessionOverride?: Session | null
): Promise<any> => {
  const safeFunctionName = String(functionName || '');
  const safeRoute = String(route || '').replace(/^\\/+/, '');
  if (!/^[a-z0-9-]+$/i.test(safeFunctionName) || !safeRoute || safeRoute.split('?')[0].split('/').some(part => part === '..')) {
    throw new Error('The requested service route is invalid.');
  }
  const verb = String(method || 'GET').toUpperCase();
  if (shouldBlockWrite(window.location.origin, verb, {
    supabaseUrl: SUPABASE_URL,
    allowTestWrites: ALLOW_TEST_WRITES,
  })) {
    throw new Error('Preview safety mode: saving is disabled until a separate test database is connected. No changes were sent to the live database.');
  }
  const session = await validSession(sessionOverride);
  const headers = new Headers();
  headers.set('apikey', SUPABASE_KEY);
  headers.set('Content-Type', 'application/json');
  if (session?.access_token) headers.set('Authorization', 'Bearer ' + session.access_token);
  const options: RequestInit = { method: verb, headers };
  if (verb !== 'GET') options.body = JSON.stringify(body ?? {});
  let response: Response;
  const url = SUPABASE_URL + '/functions/v1/' + encodeURIComponent(safeFunctionName) + '/' + safeRoute;
  try {
    response = await fetchWithTimeout(url, options);
  } catch (error) {
    if (verb === 'GET' && retry) {
      await new Promise(resolve => window.setTimeout(resolve, READ_RETRY_DELAY_MS));
      return edgeFunctionRequest(safeFunctionName, verb, body, safeRoute, false, session);
    }
    throw error;
  }
  if (verb === 'GET' && retry && [502, 503, 504].includes(response.status)) {
    await new Promise(resolve => window.setTimeout(resolve, READ_RETRY_DELAY_MS));
    return edgeFunctionRequest(safeFunctionName, verb, body, safeRoute, false, session);
  }
  const text = await response.text();
  let data: any = {};
  try { data = text ? JSON.parse(text) : {}; } catch { data = { raw: text }; }
  if (response.status === 401 && retry && session?.refresh_token) {
    const refreshedSession = await refreshSession(session);
    return edgeFunctionRequest(safeFunctionName, verb, body, safeRoute, false, refreshedSession);
  }
  if (!response.ok) {
    const error = new Error(data.error || 'The requested service is temporarily unavailable.') as Error & { status?: number };
    error.status = response.status;
    throw error;
  }
  return { data };
};

const getOnce = (path: string) => {
  // Keep reads from an old signed-in session separate from reads made after
  // sign-out or account switching, even when the endpoint path is identical.
  const session = readSession();
  const sessionKey = session?.access_token || 'anonymous';
  const key = sessionKey + ':' + path;
  const existing = inFlightReads.get(key);
  if (existing) return existing;
  const pending = request(path, {}, true, session).finally(() => {
    if (inFlightReads.get(key) === pending) inFlightReads.delete(key);
  });
  inFlightReads.set(key, pending);
  return pending;
};

export const api = {
  // Identical simultaneous reads share one network request (useful on mobile
  // when multiple dashboard panels mount together).
  get: (path: string) => getOnce(path),
  edgeFunction: (functionName: string, method: string, body: any, route: string) =>
    edgeFunctionRequest(functionName, method, body, route),
  post: (path: string, body: any) =>
    request(path, { method: 'POST', body: JSON.stringify(body ?? {}) }),
  upload: (path: string, body: FormData) =>
    request(path, { method: 'POST', body }),
  put: (path: string, body: any) =>
    request(path, { method: 'PUT', body: JSON.stringify(body ?? {}) }),
  delete: (path: string) => request(path, { method: 'DELETE' }),
};

// Supabase may return to its configured Site URL (often "/") when the
// requested redirect is not in its allow-list. Remember admin intent only for
// this same browser session and for a short period; server-side admin auth still
// decides whether the account can enter the dashboard.
const ADMIN_OAUTH_PENDING_KEY = 'eduken_admin_oauth_pending';
const ADMIN_OAUTH_PENDING_MAX_AGE_MS = 10 * 60 * 1000;

export const auth = {
  isSignedIn: () => Boolean(readSession()?.access_token),
  isGoogleSignedIn: () => {
    const user = readSession()?.user;
    const providers = user?.app_metadata?.providers;
    // Supabase may keep the original provider as app_metadata.provider after
    // identity linking. The complete linked-provider list is app_metadata.providers.
    return Boolean(user && (
      user.app_metadata?.provider === 'google' ||
      (Array.isArray(providers) && providers.includes('google')) ||
      (Array.isArray(user.identities) && user.identities.some((identity: any) => identity?.provider === 'google'))
    ));
  },
  signIn: async (_options?: any) => {
    // Supabase may fall back to its configured site-root URL instead of /admin.
    // Preserve the private-route intent before leaving this origin.
    try {
      if (window.location.pathname.replace(/\/+$/, '') === '/admin') {
        window.sessionStorage.setItem(ADMIN_OAUTH_PENDING_KEY, String(Date.now()));
      } else {
        window.sessionStorage.removeItem(ADMIN_OAUTH_PENDING_KEY);
      }
    } catch { /* session storage can be unavailable in hardened browser contexts */ }
    const redirectTo = window.location.origin + window.location.pathname;
    const currentSession = readSession();

    // Preserve CBT history for students who already have an anonymous preview account:
    // link Google to that same Supabase user instead of creating a second identity.
    if (currentSession?.user?.is_anonymous) {
      const linkUrl = new URL(SUPABASE_URL + '/auth/v1/user/identities/authorize');
      linkUrl.searchParams.set('provider', 'google');
      linkUrl.searchParams.set('redirect_to', redirectTo);
      linkUrl.searchParams.set('scopes', 'openid email profile');
      linkUrl.searchParams.set('skip_http_redirect', 'true');
      const linkResponse = await fetch(linkUrl.toString(), {
        method: 'GET',
        headers: {
          apikey: SUPABASE_KEY,
          Authorization: 'Bearer ' + currentSession.access_token,
        },
      });
      const linkResult = await linkResponse.json().catch(() => ({}));
      if (!linkResponse.ok || typeof linkResult.url !== 'string') {
        const reason = String(linkResult.msg || linkResult.message || linkResult.error_description || linkResult.error || '');
        throw new Error(reason || 'We could not connect Google to your existing EDUKEN account. Account linking must be enabled before continuing.');
      }
      window.location.assign(linkResult.url);
      return new Promise(() => undefined);
    }

    // Supabase's OAuth authorize endpoint responds with an HTTP redirect.
    // Start it as a top-level browser navigation (the same flow used by
    // supabase-js) instead of fetch(), which follows the redirect in the
    // background and leaves this page in place.
    const url = new URL(SUPABASE_URL + '/auth/v1/authorize');
    url.searchParams.set('provider', 'google');
    url.searchParams.set('redirect_to', redirectTo);
    url.searchParams.set('scopes', 'openid email profile');
    window.location.assign(url.toString());
    return new Promise(() => undefined);
  },
  completeOAuthCallback: async () => {
    const hash = new URLSearchParams(window.location.hash.replace(/^#/, ''));
    const accessToken = hash.get('access_token');
    const refreshToken = hash.get('refresh_token');
    const isOAuthResponse = hash.has('access_token') || hash.has('refresh_token') ||
      hash.has('error') || hash.has('error_description');
    if (!isOAuthResponse) return null;
    // Supabase can fall back to its configured site URL (often "/") when the
    // requested redirect is not in its allow-list. Restore /admin only when this
    // same browser session explicitly started sign-in there and the marker is fresh.
    let callbackPath = window.location.pathname;
    try {
      const startedAt = Number(window.sessionStorage.getItem(ADMIN_OAUTH_PENDING_KEY));
      const ageMs = Date.now() - startedAt;
      if (
        callbackPath.replace(/\/+$/, '') === '' &&
        Number.isFinite(startedAt) && startedAt > 0 &&
        ageMs >= 0 && ageMs <= ADMIN_OAUTH_PENDING_MAX_AGE_MS
      ) {
        callbackPath = '/admin';
      }
      window.sessionStorage.removeItem(ADMIN_OAUTH_PENDING_KEY);
    } catch { /* continue with the provider-returned path if storage is unavailable */ }
    // Clear OAuth response data before making network requests, but preserve
    // ordinary SPA hashes such as #opportunities and #opportunity/article-slug.
    window.history.replaceState({}, document.title, callbackPath);
    if (!accessToken) {
      const oauthError = hash.get('error_description') || hash.get('error');
      if (oauthError) {
        const readableError = oauthError.replace(/\+/g, ' ').replace(/_/g, ' ');
        throw new Error('Google sign-in could not finish: ' + readableError + '. Check the Supabase Auth redirect URL allowlist if this is a preview deployment.');
      }
      return null;
    }
    const response = await fetch(SUPABASE_URL + '/auth/v1/user', {
      headers: { apikey: SUPABASE_KEY, Authorization: 'Bearer ' + accessToken },
    });
    const user = await response.json();
    if (!response.ok || !user.email) {
      writeSession(null);
      throw new Error('Could not verify the Google account.');
    }
    // Customer accounts are allowed to sign in. Admin endpoints independently enforce
    // the server-side ADMIN_EMAILS allowlist; client-side UI visibility is not authorization.
    const session = {
      access_token: accessToken,
      refresh_token: refreshToken || undefined,
      expires_at: Math.floor(Date.now() / 1000) + Number(hash.get('expires_in') || 3600),
      user,
    };
    writeSession(session);
    window.history.replaceState({}, document.title, window.location.pathname);
    return { user, session };
  },
  signOut: async () => {
    const session = readSession();
    if (session?.access_token) {
      await fetch(SUPABASE_URL + '/auth/v1/logout', {
        method: 'POST',
        headers: {
          apikey: SUPABASE_KEY,
          Authorization: 'Bearer ' + session.access_token,
        },
      }).catch(() => undefined);
    }
    writeSession(null);
  },
  getUser: () => readSession()?.user || null,
};

export const getCbtQuestionCounts = async (): Promise<Record<string, number>> => {
  const response = await fetchWithTimeout(SUPABASE_URL + '/functions/v1/cbt-question-counts', {
    headers: { apikey: SUPABASE_KEY },
  });
  const text = await response.text();
  let payload: any = {};
  try { payload = text ? JSON.parse(text) : {}; } catch { payload = { error: text }; }
  if (!response.ok) throw new Error(payload.error || 'Could not verify published CBT question counts.');
  if (!payload.counts || typeof payload.counts !== 'object' || Array.isArray(payload.counts)) {
    throw new Error('The published CBT question count response is invalid.');
  }
  return payload.counts as Record<string, number>;
};

export const notifications = {
  onMessage: (_callback: () => void) => () => undefined,
  subscribe: async (_options?: any) => {
    if (!('Notification' in window)) return { permission: 'unsupported' };
    const permission = await Notification.requestPermission();
    return { permission };
  },
};


const workerRequest = async (path: string): Promise<any> => {
  const session = await validSession();
  const headers = new Headers({ 'Content-Type': 'application/json' });
  if (session?.access_token) headers.set('Authorization', 'Bearer ' + session.access_token);
  const response = await fetch(path, { headers, cache: 'no-store' });
  const text = await response.text();
  let data: any = {};
  try { data = text ? JSON.parse(text) : {}; } catch { data = { error: text }; }
  if (!response.ok) throw new Error(data.error || 'Analytics request failed.');
  return { data };
};

const academyRequest = async (path: string, method = 'GET', body?: any): Promise<any> => {
  const session = await validSession();
  const headers = new Headers({ apikey: SUPABASE_KEY, 'Content-Type': 'application/json' });
  if (session?.access_token) headers.set('Authorization', 'Bearer ' + session.access_token);
  const response = await fetch(SUPABASE_URL + '/functions/v1/eduken-academy' + path, {
    method,
    headers,
    body: body === undefined ? undefined : JSON.stringify(body),
    cache: 'no-store',
  });
  const raw = await response.text();
  let data: any = {};
  try { data = raw ? JSON.parse(raw) : {}; } catch { data = { error: raw }; }
  if (!response.ok) throw new Error(data.error || 'Academy request failed.');
  return data;
};

export const academyApi = {
  catalog: (subject = 'all') => academyRequest('/catalog?subject=' + encodeURIComponent(subject)),
  membership: () => academyRequest('/membership'),
  claimTrial: () => academyRequest('/membership/claim-trial', 'POST', {}),
  library: () => academyRequest('/my-library'),
  claimEbook: (ebookId: string) => academyRequest('/claim-ebook', 'POST', { ebook_id: ebookId }),
  downloadEbook: (ebookId: string) => academyRequest('/library/download', 'POST', { ebook_id: ebookId }),
  adminCatalog: () => academyRequest('/admin/ebooks'),
  previewEbook: (ebookId: string) => academyRequest('/admin/ebooks/review-url', 'POST', { ebook_id: ebookId }),
  createEbookUploadUrl: (filename: string, kind: 'pdf' | 'cover' = 'pdf') => academyRequest('/admin/ebooks/upload-url', 'POST', { filename, kind }),
  uploadEbookFile: async (file: File, signed: { path: string; token: string }, contentType = 'application/pdf') => {
    const objectPath = String(signed.path || '').split('/').map(encodeURIComponent).join('/');
    if (!objectPath.startsWith('catalog/') && !objectPath.startsWith('covers/')) throw new Error('The secure upload path is invalid.');
    const response = await fetch(SUPABASE_URL + '/storage/v1/object/upload/sign/eduken-ebooks/' + objectPath + '?token=' + encodeURIComponent(signed.token), {
      method: 'PUT',
      headers: { 'Content-Type': contentType, 'x-upsert': 'false' },
      body: file,
    });
    if (!response.ok) {
      let message = 'The PDF could not be uploaded. Please try again.';
      try { const payload = await response.json(); message = payload.message || payload.error || message; } catch { /* use safe fallback */ }
      throw new Error(message);
    }
    return { path: signed.path };
  },
  saveEbookDraft: (details: Record<string, any>) => academyRequest('/admin/ebooks', 'POST', details),
  verifyEbook: (ebookId: string, decision: 'verified' | 'rejected', notes: string) => academyRequest('/admin/ebooks/verify', 'POST', { ebook_id: ebookId, decision, notes }),
  publishEbook: (ebookId: string, publish: boolean) => academyRequest('/admin/ebooks/publish', 'POST', { ebook_id: ebookId, publish }),
  initializeCheckout: (details: { type: 'ebook_purchase' | 'premium_membership'; ebook_id?: string; duration_months?: 1 | 3 | 6 | 12; idempotency_key: string }) => academyRequest('/checkout/initialize', 'POST', details),
  verifyCheckout: (reference: string) => academyRequest('/checkout/verify', 'POST', { reference }),
};


export const analyticsApi = {
  summary: (days = 30) => workerRequest('/api/analytics/summary?days=' + encodeURIComponent(String(days))),
};
