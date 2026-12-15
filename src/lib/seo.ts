// AutoRank core: turns Search Console rows into a content plan. Pure functions, unit-tested.

export type GscRow = { keys: string[]; clicks: number; impressions: number; ctr: number; position: number };
export type QueryPage = { query: string; page: string; clicks: number; impressions: number; position: number };

export type Kind = "new" | "refresh";
export type Opportunity = {
  keyword: string; // main query of the group
  related: string[]; // other queries the same article should cover
  kind: Kind; // new article, or improve the page that already ranks
  page: string | null; // the page that ranks now (for refresh)
  position: number; // impression-weighted average position
  impressions: number;
  clicks: number;
  question: boolean;
  gain: number; // estimated extra clicks a month if it reaches the top 3
};

/** Rough organic CTR by position (industry averages). */
export function ctrAt(position: number): number {
  const curve = [0, 0.28, 0.16, 0.11, 0.08, 0.065, 0.05, 0.04, 0.032, 0.027, 0.022];
  if (position <= 1) return curve[1];
  if (position <= 10) {
    const lo = Math.floor(position), hi = Math.ceil(position);
    return curve[lo] + (curve[hi] - curve[lo]) * (position - lo);
  }
  return Math.max(0.002, 0.02 * Math.pow(0.8, position - 10));
}

const QUESTION = /^(how|what|why|when|where|which|who|can|does|do|is|are|should|will|best|top|vs\b)|\bvs\b|\?$/i;
export const isQuestion = (q: string) => QUESTION.test(q.trim());

const STOP = new Set("a an the of for to in on and or with by at from is are my your how what why when which who can does do best top near me vs".split(" "));
export const tokens = (q: string) => new Set(q.toLowerCase().replace(/[^\p{L}\p{N}\s]/gu, " ").split(/\s+/).filter((w) => w && !STOP.has(w)));

export function similarity(a: string, b: string): number {
  const A = tokens(a), B = tokens(b);
  if (!A.size || !B.size) return 0;
  let both = 0;
  A.forEach((w) => B.has(w) && both++);
  return both / (A.size + B.size - both);
}

const isHome = (page: string) => {
  try {
    const p = new URL(page).pathname;
    return p === "/" || p === "";
  } catch {
    return false;
  }
};

/** Brand queries are skipped: the site already wins them. */
export function brandWords(siteUrl: string): string[] {
  const host = siteUrl.replace(/^sc-domain:/, "").replace(/^https?:\/\//, "").replace(/^www\./, "").split(/[/.]/)[0];
  return host.length >= 4 ? [host.toLowerCase(), ...host.toLowerCase().split("-").filter((w) => w.length >= 4)] : [];
}

/**
 * Near wins: queries at positions 4–30 with enough impressions.
 * Groups similar queries so one article covers several, and decides new article vs refresh.
 */
export function findOpportunities(rows: QueryPage[], siteUrl: string, opts: { minImpressions?: number; max?: number } = {}): Opportunity[] {
  const minImp = opts.minImpressions ?? 10;
  const brand = brandWords(siteUrl);

  // 1. one entry per query: totals + the page with most impressions
  const byQuery = new Map<string, { imp: number; clicks: number; posW: number; pages: Map<string, number> }>();
  for (const r of rows) {
    const q = r.query.trim().toLowerCase();
    if (!q || brand.some((b) => q.replace(/\s/g, "").includes(b))) continue;
    const e = byQuery.get(q) || { imp: 0, clicks: 0, posW: 0, pages: new Map() };
    e.imp += r.impressions;
    e.clicks += r.clicks;
    e.posW += r.position * r.impressions;
    e.pages.set(r.page, (e.pages.get(r.page) || 0) + r.impressions);
    byQuery.set(q, e);
  }
  const queries = [...byQuery.entries()]
    .map(([q, e]) => ({
      q,
      imp: e.imp,
      clicks: e.clicks,
      pos: e.imp ? e.posW / e.imp : 100,
      page: [...e.pages.entries()].sort((a, b) => b[1] - a[1])[0]?.[0] ?? null,
    }))
    .filter((x) => x.pos >= 4 && x.pos <= 30 && x.imp >= minImp)
    .sort((a, b) => b.imp - a.imp);

  // 2. group similar queries (greedy, biggest first)
  const used = new Set<string>();
  const out: Opportunity[] = [];
  for (const head of queries) {
    if (used.has(head.q)) continue;
    used.add(head.q);
    const group = [head];
    for (const other of queries) {
      if (used.has(other.q)) continue;
      if (similarity(head.q, other.q) >= 0.5 || (other.page === head.page && head.page && !isHome(head.page) && similarity(head.q, other.q) >= 0.34)) {
        used.add(other.q);
        group.push(other);
      }
    }
    const imp = group.reduce((a, g) => a + g.imp, 0);
    const clicks = group.reduce((a, g) => a + g.clicks, 0);
    const pos = group.reduce((a, g) => a + g.pos * g.imp, 0) / imp;
    // refresh when a real (non-home) page already ranks inside the top 15; otherwise write a new article
    const kind: Kind = head.page && !isHome(head.page) && pos <= 15 ? "refresh" : "new";
    const gain = Math.max(0, Math.round(imp * (ctrAt(3) - ctrAt(pos))));
    out.push({
      keyword: head.q,
      related: group.slice(1, 9).map((g) => g.q),
      kind,
      page: kind === "refresh" ? head.page : null,
      position: Math.round(pos * 10) / 10,
      impressions: imp,
      clicks,
      question: group.some((g) => isQuestion(g.q)),
      gain,
    });
  }
  return out.sort((a, b) => b.gain - a.gain).slice(0, opts.max ?? 60);
}

/** Spreads chosen opportunities over the coming weeks on fixed weekdays (Mon, Thu, Tue, Fri, Wed…). */
export function schedule(count: number, perWeek: number, from: Date): string[] {
  const days = [1, 4, 2, 5, 3, 6, 0].slice(0, Math.min(Math.max(perWeek, 1), 7)).sort();
  const out: string[] = [];
  const d = new Date(Date.UTC(from.getUTCFullYear(), from.getUTCMonth(), from.getUTCDate() + 1));
  while (out.length < count) {
    if (days.includes(d.getUTCDay())) out.push(d.toISOString().slice(0, 10));
    d.setUTCDate(d.getUTCDate() + 1);
  }
  return out;
}

/** Pages worth linking to from an article about `keyword`: related ones first, then the strongest pages. */
export function internalLinks(keyword: string, pages: { page: string; clicks: number }[], exclude: string | null = null, n = 4): string[] {
  const kw = tokens(keyword);
  const scored = pages
    .filter((p) => p.page !== exclude && !isHome(p.page))
    .map((p) => {
      let slug = "";
      try {
        slug = decodeURIComponent(new URL(p.page).pathname).replace(/[-_/]+/g, " ");
      } catch {}
      const t = tokens(slug);
      let overlap = 0;
      kw.forEach((w) => t.has(w) && overlap++);
      return { page: p.page, score: overlap * 1000 + Math.min(p.clicks, 999) };
    })
    .sort((a, b) => b.score - a.score);
  return scored.slice(0, n).map((s) => s.page);
}

export type Tone = "friendly" | "expert" | "simple";
const TONES: Record<Tone, string> = {
  friendly: "warm and conversational, like a helpful expert talking to a customer",
  expert: "confident and precise, for readers who already know the basics",
  simple: "very plain English, short sentences, no jargon",
};

/** Instructions for a new article. The model must answer with JSON {title, meta, slug, html}. */
export function articlePrompt(o: { keyword: string; related: string[]; site: string; links: string[]; tone: Tone; words: number; about?: string }): string {
  return [
    `Write a complete blog article for the website ${o.site}${o.about ? ` (${o.about})` : ""}.`,
    `Main keyword: "${o.keyword}".`,
    o.related.length ? `Also answer these searches naturally inside the article: ${o.related.map((r) => `"${r}"`).join(", ")}.` : "",
    `Length: about ${o.words} words. Tone: ${TONES[o.tone]}.`,
    "Structure: a short intro that answers the main question in the first two sentences (so Google and AI answers can quote it), then H2 and H3 sections, a short FAQ section with 3–5 questions people really ask, and a brief conclusion.",
    o.links.length ? `Add links to these pages of the same site where they genuinely help the reader (use each at most once, descriptive anchor text): ${o.links.join(", ")}.` : "",
    "Rules: no invented statistics, studies, prices or quotes; if a number is needed, describe it in general terms. No 'In conclusion', no 'In today's fast-paced world', no filler. Use the keyword in the title, first paragraph and one H2, not more than reads naturally.",
    'Reply with JSON only: {"title": "...", "meta": "meta description under 155 characters", "slug": "url-slug", "html": "<p>...</p><h2>...</h2>..."}. The html must not include the title as an H1.',
  ]
    .filter(Boolean)
    .join("\n");
}

/** Instructions for improving a page that ranks 4–15. */
export function refreshPrompt(o: { page: string; keyword: string; related: string[]; position: number; links: string[]; tone: Tone }): string {
  return [
    `The page ${o.page} ranks around position ${o.position} on Google for "${o.keyword}".`,
    o.related.length ? `It also shows for: ${o.related.map((r) => `"${r}"`).join(", ")}.` : "",
    "Write NEW content to add to that page so it fully answers these searches: one or two new sections (H2/H3) that cover what is missing, plus an FAQ block with 3–4 questions and short answers.",
    `Tone: ${TONES[o.tone]}.`,
    o.links.length ? `Where useful, link to: ${o.links.join(", ")}.` : "",
    "Also suggest a better title tag and meta description that include the keyword.",
    "Rules: no invented statistics, prices or quotes. No filler.",
    'Reply with JSON only: {"title": "suggested title tag", "meta": "suggested meta description under 155 characters", "slug": "", "html": "<h2>...</h2>..."}.',
  ]
    .filter(Boolean)
    .join("\n");
}

/** Pulls {title, meta, slug, html} out of a model reply, tolerating code fences and stray text. */
export function parseDraft(text: string): { title: string; meta: string; slug: string; html: string } {
  const cleaned = text.replace(/^```(?:json)?\s*/i, "").replace(/```\s*$/, "").trim();
  const start = cleaned.indexOf("{"), end = cleaned.lastIndexOf("}");
  if (start < 0 || end <= start) throw new Error("The AI did not return an article. Please try again.");
  const j = JSON.parse(cleaned.slice(start, end + 1));
  if (!j.html || typeof j.html !== "string") throw new Error("The AI reply had no article text. Please try again.");
  return {
    title: String(j.title || "").trim(),
    meta: String(j.meta || "").trim().slice(0, 160),
    slug: slugify(String(j.slug || j.title || "")),
    html: sanitizeHtml(j.html),
  };
}

export const slugify = (s: string) =>
  s.toLowerCase().normalize("NFKD").replace(/[̀-ͯ]/g, "").replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 80);

/** Keeps article markup only: drops scripts, styles, iframes, event handlers and javascript: links. */
const KEEP = new Set("p br hr h2 h3 h4 h5 h6 ul ol li a strong b em i u s blockquote q cite code pre kbd table caption thead tbody tfoot tr th td img figure figcaption span div section article header footer aside sup sub small mark abbr dl dt dd details summary time address".split(" "));
const DROP_WITH_CONTENT = new Set("script style iframe frame frameset object embed applet form textarea select noscript template svg math title head".split(" "));
const ATTRS: Record<string, Set<string>> = { "*": new Set(["class", "id", "title", "style", "dir", "lang"]), a: new Set(["href", "target", "rel", "name"]), img: new Set(["src", "alt", "width", "height", "loading"]), td: new Set(["colspan", "rowspan"]), th: new Set(["colspan", "rowspan", "scope"]), ol: new Set(["start", "type"]), details: new Set(["open"]), time: new Set(["datetime"]) };
const decode = (s: string) =>
  s.replace(/&#x([0-9a-f]+);?/gi, (_, h) => String.fromCodePoint(parseInt(h, 16))).replace(/&#(\d+);?/g, (_, d) => String.fromCodePoint(Number(d)))
    .replace(/&colon;/gi, ":").replace(/&tab;/gi, "\t").replace(/&newline;/gi, "\n").replace(/&amp;/gi, "&");
/** Only http(s), mailto, tel and relative links survive (after decoding entities and removing hidden characters). */
export function safeUrl(v: string, img = false): string | null {
  const plain = decode(v).replace(/[\u0000- \u007f-\u009f]/g, "").toLowerCase();
  const scheme = plain.match(/^([a-z][a-z0-9+.-]*):/)?.[1];
  if (!scheme) return v.trim();
  if (scheme === "http" || scheme === "https" || (!img && (scheme === "mailto" || scheme === "tel"))) return v.trim();
  return null;
}
const esc = (s: string) => s.replace(/&(?!(#\d+|#x[0-9a-f]+|[a-z]+);)/gi, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

/** Allowlist HTML cleaner for AI drafts and templates: every kept tag is rebuilt, everything else becomes text or is removed. */
export function sanitizeHtml(html: string): string {
  let out = "";
  let skip: string | null = null;
  const tagRe = /<!--[\s\S]*?(?:-->|$)|<(\/?)([a-zA-Z][a-zA-Z0-9]*)([^>]*)>/g;
  let last = 0;
  let m: RegExpExecArray | null;
  while ((m = tagRe.exec(html))) {
    if (!skip) out += html.slice(last, m.index).replace(/</g, "&lt;");
    last = tagRe.lastIndex;
    if (!m[2]) continue; // comment
    const closing = m[1] === "/";
    let name = m[2].toLowerCase();
    if (skip) { if (closing && name === skip) skip = null; continue; }
    if (DROP_WITH_CONTENT.has(name)) { if (!closing && !/\/\s*$/.test(m[3])) skip = name; continue; }
    if (name === "h1") name = "h2";
    if (!KEEP.has(name)) continue;
    if (closing) { out += `</${name}>`; continue; }
    let attrs = "";
    const attrRe = /([^\s"'=<>\/`]+)(?:\s*=\s*("[^"]*"|'[^']*'|[^\s"'=<>`]+))?/g;
    let a: RegExpExecArray | null;
    while ((a = attrRe.exec(m[3]))) {
      const key = a[1].toLowerCase();
      if (!(ATTRS["*"].has(key) || ATTRS[name]?.has(key))) continue;
      let val = a[2] === undefined ? "" : a[2].replace(/^["']|["']$/g, "");
      if (key === "href" || key === "src") { const ok = safeUrl(val, key === "src"); if (ok === null) { if (key === "href") val = "#"; else continue; } }
      if (key === "style" && /expression|javascript|behavior|url\s*\(|@import/i.test(decode(val))) continue;
      attrs += a[2] === undefined ? ` ${key}` : ` ${key}="${esc(val)}"`;
    }
    out += `<${name}${attrs}>`;
  }
  if (!skip) out += html.slice(last).replace(/</g, "&lt;");
  return out.trim();
}

export const wordCount = (html: string) => html.replace(/<[^>]+>/g, " ").split(/\s+/).filter(Boolean).length;

/** After 4 weeks live, is the article moving? Compares Search Console position with the position when planned. */
export function recheck(p: { published_at: string | null; base_position: number | null; last_position: number | null }, now = new Date()) {
  if (!p.published_at) return null;
  const days = (now.getTime() - new Date(p.published_at).getTime()) / 864e5;
  if (p.last_position == null) return days >= 28 ? { state: "no-data" as const, days } : { state: "waiting" as const, days };
  if (p.last_position <= 3) return { state: "top3" as const, days };
  if (p.base_position != null && p.last_position < p.base_position - 2) return { state: "moving" as const, days };
  return days >= 28 ? { state: "stuck" as const, days } : { state: "waiting" as const, days };
}
