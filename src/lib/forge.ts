// PageForge core: a template + a data table = many pages. Pure functions, unit-tested.
import { sanitizeHtml, slugify } from "./seo";

export type Row = Record<string, string>;
export type Mode = "template" | "ai";
export type Template = {
  title: string; // e.g. "Best {{tool}} alternatives in 2027"
  slug: string; // e.g. "{{tool}}-alternatives"
  meta: string;
  body: string; // HTML with {{column}} placeholders (template mode) or extra instructions (ai mode)
};

/* ---------- CSV ---------- */
/** Parses CSV or TSV (auto-detected) with quotes, escaped quotes and newlines inside quotes. First line = column names. */
export function parseTable(text: string): { columns: string[]; rows: Row[] } {
  const src = text.replace(/^﻿/, "").replace(/\r\n?/g, "\n").trim();
  if (!src) return { columns: [], rows: [] };
  const firstLine = src.split("\n")[0];
  const sep = (firstLine.match(/\t/g) || []).length > (firstLine.match(/,/g) || []).length ? "\t" : (firstLine.match(/;/g) || []).length > (firstLine.match(/,/g) || []).length ? ";" : ",";
  const cells: string[][] = [[]];
  let cur = "", q = false;
  for (let i = 0; i < src.length; i++) {
    const c = src[i];
    if (q) {
      if (c === '"' && src[i + 1] === '"') { cur += '"'; i++; }
      else if (c === '"') q = false;
      else cur += c;
    } else if (c === '"' && cur === "") q = true;
    else if (c === sep) { cells[cells.length - 1].push(cur.trim()); cur = ""; }
    else if (c === "\n") { cells[cells.length - 1].push(cur.trim()); cur = ""; cells.push([]); }
    else cur += c;
  }
  cells[cells.length - 1].push(cur.trim());
  const seen = new Map<string, number>();
  const columns = cells[0].map((h, i) => {
    let k = slugify(h).replace(/-/g, "_") || `col_${i + 1}`;
    const n = seen.get(k) || 0;
    seen.set(k, n + 1);
    if (n) k = `${k}_${n + 1}`;
    return k;
  });
  const rows = cells
    .slice(1)
    .filter((r) => r.some((v) => v))
    .map((r) => Object.fromEntries(columns.map((c, i) => [c, r[i] ?? ""])));
  return { columns, rows };
}

export const toCsv = (columns: string[], rows: Row[]) =>
  [columns, ...rows.map((r) => columns.map((c) => r[c] ?? ""))]
    .map((r) => r.map((v) => (/[",\n]/.test(v) ? `"${v.replace(/"/g, '""')}"` : v)).join(","))
    .join("\n");

/* ---------- templates ---------- */
const VAR = /\{\{\s*([a-z0-9_]+)\s*\}\}/gi;
const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

export const variables = (t: string) => [...new Set([...t.matchAll(VAR)].map((m) => m[1].toLowerCase()))];

/** Fills {{column}} placeholders. In HTML the values are escaped so table data can't inject markup. */
export function fill(t: string, row: Row, html = false): string {
  return t.replace(VAR, (_, k: string) => {
    const v = row[k.toLowerCase()] ?? "";
    return html ? esc(v) : v;
  });
}

/** Columns used by the template that the table doesn't have. */
export function missingColumns(tpl: Template, columns: string[]): string[] {
  const used = variables([tpl.title, tpl.slug, tpl.meta, tpl.body].join(" "));
  return used.filter((v) => !columns.includes(v));
}

/** Slugs for every row, made unique with -2, -3… */
export function slugs(tpl: Template, rows: Row[]): string[] {
  const seen = new Map<string, number>();
  return rows.map((r, i) => {
    const base = slugify(fill(tpl.slug || tpl.title, r)) || `page-${i + 1}`;
    const n = seen.get(base) || 0;
    seen.set(base, n + 1);
    return n ? `${base}-${n + 1}` : base;
  });
}

/** Page built purely from the template (no AI): every fact comes from the table. */
export function renderTemplatePage(tpl: Template, row: Row) {
  return {
    title: fill(tpl.title, row).trim(),
    meta: fill(tpl.meta, row).trim().slice(0, 160),
    html: sanitizeHtml(fill(tpl.body, row, true)),
  };
}

/** Instructions for an AI-written page: only the row's facts may be used. Reply JSON {title, meta, slug, html}. */
export function rowPrompt(o: { tpl: Template; row: Row; site: string; about?: string | null; tone: string; words: number }): string {
  const facts = Object.entries(o.row).filter(([, v]) => v).map(([k, v]) => `- ${k}: ${v}`).join("\n");
  return [
    `Write one page for the website ${o.site}${o.about ? ` (${o.about})` : ""}.`,
    `Page title: "${fill(o.tpl.title, o.row)}".`,
    `Facts for this page (use ONLY these facts for specific claims; never invent prices, numbers, features, ratings or quotes):\n${facts}`,
    o.tpl.body.trim() ? `Instructions from the site owner:\n${fill(o.tpl.body, o.row)}` : "",
    `Length: about ${o.words} words. Tone: ${o.tone}. Start with a two-sentence answer to the search behind the title. Use H2/H3 sections, short paragraphs, and a short FAQ (3 questions). If the facts are thin, keep the page shorter rather than padding it.`,
    'Reply with JSON only: {"title": "...", "meta": "meta description under 155 characters", "slug": "", "html": "<p>...</p>"}. No H1 in the html.',
  ]
    .filter(Boolean)
    .join("\n\n");
}

/** A "Related pages" block linking each page to a few siblings, so search engines find them all. */
export function relatedBlock(index: number, pages: { title: string; url: string }[], n = 5): string {
  if (pages.length < 2) return "";
  const picks: { title: string; url: string }[] = [];
  for (let step = 1; picks.length < Math.min(n, pages.length - 1); step++) {
    const j = (index + step) % pages.length;
    if (j === index) break;
    picks.push(pages[j]);
  }
  return `<h2>Related pages</h2><ul>${picks.map((p) => `<li><a href="${esc(p.url)}">${esc(p.title)}</a></li>`).join("")}</ul>`;
}

export const pageUrl = (site: string, slug: string, base = "") =>
  `${site.replace(/\/+$/, "")}${base ? "/" + base.replace(/^\/+|\/+$/g, "") : ""}/${slug}/`;

/* ---------- ready-made templates ---------- */
export type Preset = { id: string; name: string; hint: string; mode: Mode; tpl: Template; sample: string };

export const PRESETS: Preset[] = [
  {
    id: "alternatives",
    name: "[Tool] alternatives",
    hint: "One page per competitor: people searching “X alternative” are ready to switch.",
    mode: "ai",
    tpl: {
      title: "Best {{competitor}} alternative for {{audience}}",
      slug: "{{competitor}}-alternative",
      meta: "Looking for a {{competitor}} alternative? See how {{our_product}} compares on price, features and fit.",
      body: "Compare {{competitor}} with our product {{our_product}} fairly. Mention where {{competitor}} is a good choice too. End with a short call to try {{our_product}}.",
    },
    sample: `competitor,audience,their_price,our_product,our_price,main_difference
FreshBooks,freelancers,from $19/month,Invoicely,$5/month,simpler invoices and lower price
Wave,small businesses,free with paid add-ons,Invoicely,$5/month,no ads and faster setup
Zoho Invoice,agencies,free plan,Invoicely,$5/month,cleaner client portal`,
  },
  {
    id: "service-city",
    name: "[Service] in [city]",
    hint: "Local pages for each city or area you serve.",
    mode: "template",
    tpl: {
      title: "{{service}} in {{city}}",
      slug: "{{service}}-{{city}}",
      meta: "{{service}} in {{city}} from {{business}}. {{price}}. Call {{phone}}.",
      body: `<p><strong>{{business}}</strong> offers {{service}} in {{city}} and nearby areas like {{nearby}}.</p>
<h2>What's included</h2>
<p>{{included}}</p>
<h2>Price</h2>
<p>{{price}}.</p>
<h2>Book in {{city}}</h2>
<p>Call <a href="tel:{{phone}}">{{phone}}</a> to book.</p>`,
    },
    sample: `service,city,nearby,business,included,price,phone
Deep cleaning,Leeds,Headingley and Roundhay,Sparkle Cleaners,"Kitchen, bathrooms and all floors",From £120,+44 113 000 0000
Deep cleaning,York,Acomb and Heworth,Sparkle Cleaners,"Kitchen, bathrooms and all floors",From £110,+44 1904 000000`,
  },
  {
    id: "versus",
    name: "[A] vs [B]",
    hint: "Comparison pages for searches like “A vs B”.",
    mode: "ai",
    tpl: {
      title: "{{a}} vs {{b}}: which is better for {{use_case}}?",
      slug: "{{a}}-vs-{{b}}",
      meta: "{{a}} vs {{b}} for {{use_case}}: an honest comparison.",
      body: "Give a fair verdict: when to choose {{a}}, when to choose {{b}}. Include a comparison table built only from the facts.",
    },
    sample: `a,b,use_case,a_price,b_price,a_best_for,b_best_for
Notion,Obsidian,personal notes,free plan,free for personal use,teams and shared docs,private local notes`,
  },
  {
    id: "blog",
    name: "Blog posts",
    hint: "One full article per keyword, like a writer working through a list.",
    mode: "ai",
    tpl: {
      title: "{{keyword}}",
      slug: "{{keyword}}",
      meta: "",
      body: "Write a complete, helpful article for the search “{{keyword}}”. {{notes}}",
    },
    sample: `keyword,notes
how to write an invoice,for freelancers new to invoicing
invoice vs receipt,explain the difference with simple examples`,
  },
];
