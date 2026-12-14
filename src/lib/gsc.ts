// Browser-side Search Console client. The access token comes from /api/token (our server keeps the refresh token).
import type { GscRow, QueryPage } from "./seo";

export type Site = { siteUrl: string; permissionLevel: string };
export type Dimension = "query" | "page";

export class ApiError extends Error {
  constructor(message: string, public code: string, public status = 0) {
    super(message);
  }
}

let cached: { token: string; until: number } | null = null;

export async function getToken(): Promise<string> {
  if (cached && cached.until > Date.now()) return cached.token;
  const res = await fetch("/api/token", { cache: "no-store" });
  const data = await res.json().catch(() => ({}));
  if (!res.ok || !data.ok) throw new ApiError(data.error || "Could not get access", data.error || "token", res.status);
  cached = { token: data.accessToken, until: Date.now() + (Number(data.expiresIn) - 60) * 1000 };
  return cached.token;
}

async function gsc<T>(path: string, init?: RequestInit): Promise<T> {
  const token = await getToken();
  const res = await fetch(`https://www.googleapis.com/webmasters/v3/${path}`, {
    ...init,
    headers: { authorization: `Bearer ${token}`, "content-type": "application/json", ...(init?.headers || {}) },
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new ApiError(data?.error?.message || `Search Console error ${res.status}`, "gsc", res.status);
  return data as T;
}

export async function listSites(): Promise<Site[]> {
  const data = await gsc<{ siteEntry?: Site[] }>("sites");
  return (data.siteEntry || [])
    .filter((s) => s.permissionLevel !== "siteUnverifiedUser")
    .sort((a, b) => a.siteUrl.localeCompare(b.siteUrl));
}

/** Query+page rows for a period, paging past the 25,000-row limit (up to 100,000). */
export async function fetchQueryPages(siteUrl: string, start: string, end: string): Promise<QueryPage[]> {
  const out: QueryPage[] = [];
  for (let startRow = 0; startRow < 100000; startRow += 25000) {
    const data = await gsc<{ rows?: GscRow[] }>(`sites/${encodeURIComponent(siteUrl)}/searchAnalytics/query`, {
      method: "POST",
      body: JSON.stringify({ startDate: start, endDate: end, dimensions: ["query", "page"], rowLimit: 25000, startRow }),
    });
    const rows = data.rows || [];
    for (const r of rows) out.push({ query: r.keys[0], page: r.keys[1], clicks: r.clicks, impressions: r.impressions, position: r.position });
    if (rows.length < 25000) break;
  }
  return out;
}

/** Average position per page for the last 28 days (for re-checking published articles). */
export async function pagePositions(siteUrl: string, start: string, end: string): Promise<Map<string, number>> {
  const data = await gsc<{ rows?: GscRow[] }>(`sites/${encodeURIComponent(siteUrl)}/searchAnalytics/query`, {
    method: "POST",
    body: JSON.stringify({ startDate: start, endDate: end, dimensions: ["page"], rowLimit: 25000 }),
  });
  return new Map((data.rows || []).map((r) => [r.keys[0], Math.round(r.position * 10) / 10]));
}

export const daysAgo = (n: number) => new Date(Date.now() - n * 864e5).toISOString().slice(0, 10);

/** Clicks, impressions and average position per page for the last 28 days. */
export async function pageStats(siteUrl: string, start: string, end: string): Promise<Map<string, { clicks: number; impressions: number; position: number }>> {
  const data = await gsc<{ rows?: GscRow[] }>(`sites/${encodeURIComponent(siteUrl)}/searchAnalytics/query`, {
    method: "POST",
    body: JSON.stringify({ startDate: start, endDate: end, dimensions: ["page"], rowLimit: 25000 }),
  });
  return new Map((data.rows || []).map((r) => [r.keys[0], { clicks: r.clicks, impressions: r.impressions, position: Math.round(r.position * 10) / 10 }]));
}
