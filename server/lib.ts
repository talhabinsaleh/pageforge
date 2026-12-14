// Shared helpers for the Cloudflare Pages Functions in /functions.

export interface Env {
  DB: D1Database;
  GOOGLE_CLIENT_ID: string;
  GOOGLE_CLIENT_SECRET: string;
  SESSION_SECRET: string;
  ADMIN_KEY: string;
  TRIAL_DAYS?: string;
}

export type User = {
  id: string;
  email: string;
  name: string | null;
  picture: string | null;
  refresh_token_enc: string | null;
  plan: "trial" | "active" | "disabled";
  trial_ends: string;
  paid_until: string | null;
  site: string | null;
  about: string | null;
  per_week: number;
  tone: string;
  words: number;
  wp_url: string | null;
  wp_user: string | null;
  wp_pass_enc: string | null;
  created_at: string;
  last_seen: string | null;
};

export const SCOPES = ["openid", "email", "profile", "https://www.googleapis.com/auth/webmasters.readonly"];
const SESSION_DAYS = 30;

export const json = (data: unknown, status = 200, headers: HeadersInit = {}) =>
  Response.json(data, { status, headers: { "cache-control": "no-store", ...headers } });

export function getCookie(request: Request, name: string): string | null {
  const raw = request.headers.get("cookie") || "";
  for (const part of raw.split(";")) {
    const [k, ...v] = part.trim().split("=");
    if (k === name) return decodeURIComponent(v.join("="));
  }
  return null;
}

export const cookie = (name: string, value: string, maxAgeSec: number) =>
  `${name}=${encodeURIComponent(value)}; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=${maxAgeSec}`;

export const randomId = (bytes = 24) => {
  const a = crypto.getRandomValues(new Uint8Array(bytes));
  return btoa(String.fromCharCode(...a)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
};

/* ---------- encryption for stored refresh tokens ---------- */
async function key(secret: string) {
  const raw = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(secret));
  return crypto.subtle.importKey("raw", raw, "AES-GCM", false, ["encrypt", "decrypt"]);
}
const b64 = (u: Uint8Array) => btoa(String.fromCharCode(...u));
const unb64 = (s: string) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));

export async function encrypt(secret: string, text: string) {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const ct = new Uint8Array(await crypto.subtle.encrypt({ name: "AES-GCM", iv }, await key(secret), new TextEncoder().encode(text)));
  return `${b64(iv)}.${b64(ct)}`;
}
export async function decrypt(secret: string, enc: string) {
  const [iv, ct] = enc.split(".");
  const pt = await crypto.subtle.decrypt({ name: "AES-GCM", iv: unb64(iv) }, await key(secret), unb64(ct));
  return new TextDecoder().decode(pt);
}

/* ---------- sessions ---------- */
export async function createSession(env: Env, userId: string) {
  const id = randomId();
  const expires = new Date(Date.now() + SESSION_DAYS * 864e5).toISOString();
  await env.DB.prepare("INSERT INTO sessions (id, user_id, expires_at) VALUES (?, ?, ?)").bind(id, userId, expires).run();
  return cookie("pf_session", id, SESSION_DAYS * 86400);
}

export async function currentUser(env: Env, request: Request): Promise<User | null> {
  const sid = getCookie(request, "pf_session");
  if (!sid) return null;
  const user = await env.DB.prepare(
    "SELECT u.* FROM sessions s JOIN users u ON u.id = s.user_id WHERE s.id = ? AND s.expires_at > ?",
  )
    .bind(sid, new Date().toISOString())
    .first<User>();
  return user ?? null;
}

/* ---------- plan / trial ---------- */
export type Access = { allowed: boolean; status: "trial" | "active" | "expired" | "disabled"; daysLeft: number | null };

export function access(u: Pick<User, "plan" | "trial_ends" | "paid_until">, now = new Date()): Access {
  const days = (iso: string) => Math.max(0, Math.ceil((new Date(iso).getTime() - now.getTime()) / 864e5));
  if (u.plan === "disabled") return { allowed: false, status: "disabled", daysLeft: null };
  if (u.plan === "active") {
    if (!u.paid_until || new Date(u.paid_until) > now) return { allowed: true, status: "active", daysLeft: u.paid_until ? days(u.paid_until) : null };
    return { allowed: false, status: "expired", daysLeft: 0 };
  }
  if (new Date(u.trial_ends) > now) return { allowed: true, status: "trial", daysLeft: days(u.trial_ends) };
  return { allowed: false, status: "expired", daysLeft: 0 };
}

/* ---------- Google ---------- */
export async function googleToken(env: Env, body: Record<string, string>) {
  const res = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "content-type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({ client_id: env.GOOGLE_CLIENT_ID, client_secret: env.GOOGLE_CLIENT_SECRET, ...body }),
  });
  const data = (await res.json()) as Record<string, string | number>;
  if (!res.ok) throw new Error(String(data.error_description || data.error || "Google token error"));
  return data;
}

/** Reads the payload of a Google id_token. It comes straight from Google's token endpoint over TLS, so no signature check is needed. */
export function idTokenPayload(idToken: string): { sub: string; email: string; name?: string; picture?: string } {
  const part = idToken.split(".")[1].replace(/-/g, "+").replace(/_/g, "/");
  return JSON.parse(new TextDecoder().decode(Uint8Array.from(atob(part), (c) => c.charCodeAt(0))));
}

export const isAdmin = (env: Env, request: Request) => !!env.ADMIN_KEY && request.headers.get("x-admin-key") === env.ADMIN_KEY;

/* ---------- WordPress ---------- */
export type WpCreds = { url: string; user: string; pass: string };

export async function wpCreds(env: Env, u: User): Promise<WpCreds | null> {
  if (!u.wp_url || !u.wp_user || !u.wp_pass_enc) return null;
  return { url: u.wp_url, user: u.wp_user, pass: await decrypt(env.SESSION_SECRET, u.wp_pass_enc) };
}

/** Calls the site's WordPress REST API with an application password. */
export async function wp(c: WpCreds, path: string, init: RequestInit = {}) {
  const res = await fetch(`${c.url.replace(/\/+$/, "")}/wp-json/wp/v2/${path}`, {
    ...init,
    headers: {
      authorization: "Basic " + btoa(`${c.user}:${c.pass.replace(/\s+/g, "")}`),
      "content-type": "application/json",
      "user-agent": "PageForge/1.0",
      ...(init.headers || {}),
    },
  });
  const text = await res.text();
  let data: Record<string, unknown> = {};
  try {
    data = JSON.parse(text);
  } catch {
    if (!res.ok || !text.trim().startsWith("{")) throw new Error(res.ok ? "That address did not answer like WordPress. Check the site URL." : `WordPress answered ${res.status}. Check the site URL.`);
  }
  if (!res.ok) throw new Error(String(data.message || `WordPress error ${res.status}`).replace(/<[^>]+>/g, ""));
  return data;
}

/** Only public https sites, never internal addresses. */
export function cleanSiteUrl(raw: string): string | null {
  try {
    const u = new URL(raw.trim().startsWith("http") ? raw.trim() : `https://${raw.trim()}`);
    if (u.protocol !== "https:") return null;
    if (/^(localhost|127\.|10\.|192\.168\.|169\.254\.|172\.(1[6-9]|2\d|3[01])\.|\[)/i.test(u.hostname) || !u.hostname.includes(".")) return null;
    return `${u.origin}${u.pathname.replace(/\/wp-admin.*$/, "").replace(/\/+$/, "")}`;
  } catch {
    return null;
  }
}

/** Signed-in user whose trial or plan is active, or an error response. */
export async function activeUser(env: Env, request: Request): Promise<User | Response> {
  const u = await currentUser(env, request);
  if (!u) return json({ ok: false, error: "Please sign in." }, 401);
  const a = access(u);
  if (!a.allowed) return json({ ok: false, error: "locked", access: a }, 402);
  return u;
}
