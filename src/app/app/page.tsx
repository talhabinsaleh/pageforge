"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { Logo } from "@/components/Logo";
import { site as brand, waMe } from "@/lib/site";
import { ApiError, daysAgo, listSites, pageStats, type Site } from "@/lib/gsc";
import { generate, getKey, setKey, testKey } from "@/lib/ai";
import { DEMO_SITE, demoPage, demoProject } from "@/lib/demo";
import { parseDraft, sanitizeHtml, wordCount, type Tone } from "@/lib/seo";
import { PRESETS, fill, missingColumns, pageUrl, parseTable, relatedBlock, renderTemplatePage, rowPrompt, slugs, toCsv, type Mode, type Row, type Template } from "@/lib/forge";

type Settings = { site: string | null; about: string | null; perWeek: number; tone: Tone; words: number; wpUrl: string | null; wpUser: string | null; wpConnected: boolean };
type Access = { allowed: boolean; status: "trial" | "active" | "expired" | "disabled"; daysLeft: number | null };
type Me = { signedIn: boolean; user?: { email: string; name: string | null }; access?: Access; settings?: Settings };
type Project = {
  id: string; name: string; preset: string | null; mode: Mode; title_tpl: string; slug_tpl: string; meta_tpl: string; body_tpl: string; data: string;
  publish_as: "pages" | "posts"; base_path: string; related: number;
};
type ProjectSummary = { id: string; name: string; preset: string | null; mode: Mode; pages: number; published: number; updated_at: string };
type Page = {
  id: string; row_key: string; title: string | null; meta: string | null; content: string | null; status: "draft" | "approved" | "published" | "error";
  url: string | null; error: string | null; clicks: number | null; impressions: number | null; position: number | null;
};

const STATUS: Record<Page["status"] | "none", { label: string; cls: string }> = {
  none: { label: "Not written", cls: "text-muted" },
  draft: { label: "Draft", cls: "text-[#1d6fb8]" },
  approved: { label: "Approved", cls: "text-brand font-semibold" },
  published: { label: "Live", cls: "text-[#2f7d4f] font-semibold" },
  error: { label: "Failed", cls: "text-marker font-semibold" },
};

async function api<T = Record<string, unknown>>(path: string, body?: unknown): Promise<T> {
  const res = await fetch(path, body === undefined ? { cache: "no-store" } : { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
  const j = await res.json().catch(() => ({}));
  if (!res.ok || j.ok === false) throw new ApiError(j.error || `Error ${res.status}`, j.error || "api", res.status);
  return j as T;
}
const tplOf = (p: Project): Template => ({ title: p.title_tpl, slug: p.slug_tpl, meta: p.meta_tpl, body: p.body_tpl });
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

export default function AppPage() {
  const router = useRouter();
  const [demo, setDemo] = useState(false);
  const [me, setMe] = useState<Me | null>(null);
  const [sites, setSites] = useState<Site[]>([]);
  const [tab, setTab] = useState<"projects" | "settings">("projects");
  const [list, setList] = useState<ProjectSummary[]>([]);
  const [openId, setOpenId] = useState<string | null>(null);
  const [error, setError] = useState("");

  const loadList = useCallback(async () => setList((await api<{ projects: ProjectSummary[] }>("/api/projects")).projects), []);

  useEffect(() => {
    if (new URLSearchParams(window.location.search).has("demo")) {
      /* eslint-disable react-hooks/set-state-in-effect -- demo mode is decided once from the URL */
      setDemo(true);
      setMe({ signedIn: true, user: { email: "demo@pageforge.app", name: "Demo" }, access: { allowed: true, status: "trial", daysLeft: 7 },
        settings: { site: DEMO_SITE, about: "simple invoicing app for freelancers", perWeek: 2, tone: "friendly", words: 900, wpUrl: null, wpUser: null, wpConnected: false } });
      setList([{ id: "demo", name: "Competitor alternatives", preset: "alternatives", mode: "ai", pages: 0, published: 0, updated_at: new Date().toISOString() }]);
      setOpenId("demo");
      /* eslint-enable react-hooks/set-state-in-effect */
      return;
    }
    (async () => {
      try {
        const m = await api<Me>("/api/me");
        if (!m.signedIn) return router.replace("/");
        setMe(m);
        if (!m.access?.allowed) return;
        await loadList();
        const s = await listSites().catch((e: ApiError) => {
          if (e.code === "reconnect") window.location.href = "/api/auth/google";
          return [] as Site[];
        });
        setSites(s);
        if (!m.settings?.site && s[0]) {
          await api("/api/settings", { site: s[0].siteUrl });
          setMe({ ...m, settings: { ...m.settings!, site: s[0].siteUrl } });
        }
      } catch (e) {
        setError((e as Error).message);
      }
    })();
  }, [router, loadList]);

  async function create(presetId: string) {
    const p = PRESETS.find((x) => x.id === presetId)!;
    const body = { action: "save", name: p.name, preset: p.id, mode: p.mode, title_tpl: p.tpl.title, slug_tpl: p.tpl.slug, meta_tpl: p.tpl.meta, body_tpl: p.tpl.body, data: p.sample, publish_as: "pages", base_path: "", related: true };
    if (demo) return;
    const r = await api<{ id: string }>("/api/projects", body);
    await loadList();
    setOpenId(r.id);
  }

  async function logout() {
    await fetch("/api/auth/logout", { method: "POST" });
    router.replace("/");
  }

  if (!me) return <Centered>{error || <><span className="spin h-5 w-5 rounded-full border-2 border-brand border-t-transparent" /> Loading…</>}</Centered>;
  const a = me.access!;
  if (!a.allowed) {
    return (
      <Centered>
        <div className="max-w-md border-2 border-ink bg-card p-8 text-left">
          <p className="font-display text-3xl font-medium">{a.status === "disabled" ? "This account is paused." : "Your free week has ended."}</p>
          <p className="mt-3 text-ink-2">Your projects and pages are kept. PageForge is {brand.price}. Message me and I&apos;ll switch your account on the same day.</p>
          <div className="mt-6 flex flex-wrap gap-3">
            <a href={waMe(`Hi Talha, I'd like to keep PageForge (${brand.price}) for ${me.user?.email}`)} className="bg-ink px-5 py-3 font-semibold text-paper hover:bg-brand">Message me on WhatsApp</a>
            <button onClick={logout} className="px-2 text-muted underline">Sign out</button>
          </div>
        </div>
      </Centered>
    );
  }
  const settings = me.settings!;

  return (
    <div className="min-h-screen">
      <header className="border-b rule">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-4 px-5 py-4">
          <Logo />
          <div className="flex items-center gap-5 text-[15px] text-muted">
            <span className="hidden md:inline">{me.user?.email}</span>
            {demo ? <Link href="/" className="hover:text-ink">Exit demo</Link> : <button onClick={logout} className="hover:text-ink">Sign out</button>}
          </div>
        </div>
        <nav className="mx-auto flex max-w-6xl gap-6 px-5">
          {([["projects", "Projects"], ["settings", "Settings"]] as const).map(([t, l]) => (
            <button key={t} onClick={() => { setTab(t); if (t === "projects" && !demo) setOpenId(null); }} className={`border-b-2 pb-3 text-[15px] ${tab === t ? "border-ink font-semibold" : "border-transparent text-muted hover:text-ink"}`}>{l}</button>
          ))}
        </nav>
      </header>

      <main className="mx-auto max-w-6xl px-5 py-8">
        {demo && (
          <p className="mb-6 border-l-4 border-brand bg-card px-4 py-3 text-[15px]">
            <b>Demo</b>: an invoicing app making one page per competitor. Change the table or template, then go to Pages and press Write. <a href="/api/auth/google" className="font-semibold underline">Sign in with Google</a> to make your own.
          </p>
        )}
        {a.status === "trial" && !demo && (
          <div className="mb-6 flex flex-wrap items-center justify-between gap-3 border-2 border-ink bg-card px-4 py-3 text-[15px]">
            <span>Free trial: <b>{a.daysLeft} {a.daysLeft === 1 ? "day" : "days"} left</b>.</span>
            <a href={waMe(`Hi Talha, I'd like to keep PageForge (${brand.price}) for ${me.user?.email}`)} className="font-semibold underline decoration-brand decoration-2 underline-offset-4">Keep it for {brand.price} →</a>
          </div>
        )}
        {error && <p className="mb-6 border-l-4 border-marker bg-card px-4 py-3 text-[15px]">{error}</p>}

        {tab === "settings" ? (
          <SettingsTab demo={demo} settings={settings} sites={sites} onSaved={(s) => setMe({ ...me, settings: { ...settings, ...s } })} />
        ) : openId ? (
          <ProjectView key={openId} id={openId} demo={demo} settings={settings} onBack={demo ? null : () => { setOpenId(null); loadList(); }} onSettings={() => setTab("settings")} />
        ) : (
          <Projects list={list} onOpen={setOpenId} onCreate={create} />
        )}
      </main>
    </div>
  );
}

function Centered({ children }: { children: React.ReactNode }) {
  return <div className="flex min-h-screen items-center justify-center gap-3 px-5 text-muted">{children}</div>;
}

/* ---------------- Projects list ---------------- */
function Projects({ list, onOpen, onCreate }: { list: ProjectSummary[]; onOpen: (id: string) => void; onCreate: (preset: string) => Promise<void> }) {
  const [busy, setBusy] = useState("");
  return (
    <>
      {list.length > 0 && (
        <section className="mb-12">
          <h1 className="font-display text-4xl font-medium">Your projects</h1>
          <ul className="mt-5 border-2 border-ink bg-card">
            {list.map((p) => (
              <li key={p.id} className="border-b rule last:border-0">
                <button onClick={() => onOpen(p.id)} className="flex w-full items-center justify-between gap-4 p-4 text-left hover:bg-paper-2/60">
                  <span><b className="text-lg">{p.name}</b><span className="block text-sm text-muted">{p.mode === "ai" ? "AI-written" : "From template"} · {p.pages} pages · {p.published} live</span></span>
                  <span className="text-sm font-semibold underline">Open</span>
                </button>
              </li>
            ))}
          </ul>
        </section>
      )}
      <h2 className="font-display text-3xl font-medium">{list.length ? "Start another" : "Start your first project"}</h2>
      <p className="mt-2 text-ink-2">Pick a template. It comes with sample data, so you can see the pages before adding your own table.</p>
      <div className="mt-6 grid gap-4 sm:grid-cols-2">
        {PRESETS.map((p) => (
          <button key={p.id} disabled={!!busy} onClick={async () => { setBusy(p.id); await onCreate(p.id); setBusy(""); }} className="border-2 border-ink bg-card p-5 text-left transition hover:-translate-y-0.5 hover:shadow-[4px_4px_0_var(--color-ink)] disabled:opacity-60">
            <p className="font-display text-xl font-medium">{p.name}</p>
            <p className="mt-1 text-ink-2">{p.hint}</p>
            <p className="mt-3 font-mono text-xs uppercase tracking-wider text-muted">{busy === p.id ? "Creating…" : p.mode === "ai" ? "AI-written, from your facts" : "Template only, no AI needed"}</p>
          </button>
        ))}
      </div>
    </>
  );
}

/* ---------------- One project ---------------- */
function ProjectView({ id, demo, settings, onBack, onSettings }: { id: string; demo: boolean; settings: Settings; onBack: (() => void) | null; onSettings: () => void }) {
  const [p, setP] = useState<Project | null>(null);
  const [pages, setPages] = useState<Page[]>([]);
  const [step, setStep] = useState<"data" | "template" | "pages">("data");
  const [saved, setSaved] = useState(true);
  const [busy, setBusy] = useState("");
  const [progress, setProgress] = useState<{ done: number; total: number; label: string } | null>(null);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [edit, setEdit] = useState<Page | null>(null);
  const stopRef = useRef(false);

  const load = useCallback(async () => {
    const j = await api<{ project: Project; pages: Page[] }>(`/api/projects?id=${id}`);
    setP(j.project);
    setPages(j.pages);
    // Search Console results for live pages
    const live = j.pages.filter((x) => x.status === "published" && x.url);
    if (live.length && settings.site) {
      try {
        const stats = await pageStats(settings.site, daysAgo(31), daysAgo(3));
        const items = live.map((x) => ({ id: x.id, clicks: stats.get(x.url!)?.clicks ?? 0, impressions: stats.get(x.url!)?.impressions ?? 0, position: stats.get(x.url!)?.position ?? null }));
        await api("/api/projects", { action: "stats", items });
        setPages((all) => all.map((x) => ({ ...x, ...(items.find((i) => i.id === x.id) || {}) })));
      } catch {}
    }
  }, [id, settings.site]);

  useEffect(() => {
    if (demo) {
      /* eslint-disable-next-line react-hooks/set-state-in-effect -- demo project is local */
      setP(demoProject() as Project);
      return;
    }
    load().catch((e) => setMsg({ ok: false, text: (e as Error).message }));
  }, [demo, load]);

  const table = useMemo(() => parseTable(p?.data || ""), [p?.data]);
  const tpl = p ? tplOf(p) : null;
  const keys = useMemo(() => (tpl ? slugs(tpl, table.rows) : []), [tpl?.slug, tpl?.title, table.rows]); // eslint-disable-line react-hooks/exhaustive-deps
  const missing = tpl ? missingColumns(tpl, table.columns) : [];
  const byKey = useMemo(() => new Map(pages.map((x) => [x.row_key, x])), [pages]);
  if (!p || !tpl) return <p className="text-muted">Loading project…</p>;

  const set = (patch: Partial<Project>) => { setP({ ...p, ...patch }); setSaved(false); };
  async function save() {
    if (!demo) await api("/api/projects", { action: "save", id: p!.id, ...p, related: !!p!.related });
    setSaved(true);
  }
  async function go(s: typeof step) {
    if (!saved) await save();
    setStep(s);
  }

  const siteBase = settings.wpUrl || settings.site?.replace(/^sc-domain:/, "https://") || DEMO_SITE;
  const linkList = () => table.rows.map((r, i) => {
    const pg = byKey.get(keys[i]);
    return { title: pg?.title || fill(tpl!.title, r), url: pg?.url || pageUrl(siteBase, keys[i], p!.base_path) };
  });

  async function writeAll(onlyMissing: boolean) {
    if (!saved) await save();
    if (missing.length) return setMsg({ ok: false, text: `The template uses columns your table doesn't have: ${missing.join(", ")}.` });
    if (p!.mode === "ai" && !getKey() && !demo) return setMsg({ ok: false, text: "Add your free Gemini key in Settings first, or switch the template to “Template only”." });
    const todo = table.rows.map((r, i) => ({ r, key: keys[i] })).filter((x) => !onlyMissing || !byKey.get(x.key)?.content);
    if (!todo.length) return setMsg({ ok: true, text: "Every row already has a page." });
    setMsg(null);
    stopRef.current = false;
    let stopped = false;
    const batch: { row_key: string; title: string; meta: string; content: string }[] = [];
    const flush = async () => {
      if (!batch.length) return;
      const items = batch.splice(0);
      if (demo) {
        setPages((all) => {
          const m = new Map(all.map((x) => [x.row_key, x]));
          items.forEach((it) => m.set(it.row_key, { ...(m.get(it.row_key) || { id: it.row_key, url: null, error: null, clicks: null, impressions: null, position: null }), ...it, status: m.get(it.row_key)?.status === "published" ? "published" : "draft" } as Page));
          return [...m.values()];
        });
      } else await api("/api/projects", { action: "pages", id: p!.id, items });
    };
    for (let i = 0; i < todo.length; i++) {
      if (stopped || stopRef.current) { stopped = true; break; }
      setProgress({ done: i, total: todo.length, label: p!.mode === "ai" ? "Writing pages with Gemini…" : "Building pages…" });
      const { r, key } = todo[i];
      try {
        let d: { title: string; meta: string; html: string };
        if (p!.mode === "template") d = renderTemplatePage(tpl!, r);
        else if (demo) { await sleep(500); d = demoPage(fill(tpl!.title, r), r); }
        else {
          const out = parseDraft(await generate(rowPrompt({ tpl: tpl!, row: r, site: settings.site || siteBase, about: settings.about, tone: settings.tone, words: settings.words })));
          d = { title: fill(tpl!.title, r).trim() || out.title, meta: fill(tpl!.meta, r).trim() || out.meta, html: out.html };
        }
        batch.push({ row_key: key, title: d.title, meta: d.meta.slice(0, 160), content: d.html });
        if (batch.length >= (p!.mode === "ai" ? 1 : 50)) await flush();
      } catch (e) {
        await flush();
        setMsg({ ok: false, text: `Stopped at row ${i + 1}: ${(e as Error).message}` });
        stopped = true;
      }
      if (p!.mode === "ai" && !demo) await sleep(2500); // stays inside Gemini's free-tier rate limit
    }
    await flush();
    setProgress(null);
    if (!demo) await load();
    if (!stopped) setMsg({ ok: true, text: `${todo.length} pages ready. Read a few, then approve.` });
    else if (stopRef.current) setMsg({ ok: true, text: "Stopped. Press Write missing pages to continue where you left off." });
  }

  async function approveAll() {
    if (demo) setPages((all) => all.map((x) => (x.status === "draft" || x.status === "error" ? { ...x, status: "approved" } : x)));
    else { await api("/api/projects", { action: "approve-all", id: p!.id }); await load(); }
    setMsg({ ok: true, text: settings.wpConnected || demo ? "Approved. Publish them when you're ready." : "Approved. Connect WordPress in Settings to publish, or download the CSV." });
  }

  async function publishAll(status: "publish" | "draft") {
    if (!settings.wpConnected && !demo) return setMsg({ ok: false, text: "Connect WordPress in Settings first, or download the pages as CSV." });
    const links = linkList();
    const todo = table.rows.map((_, i) => ({ i, pg: byKey.get(keys[i]) })).filter((x) => x.pg && (x.pg.status === "approved" || x.pg.status === "error"));
    if (!todo.length) return setMsg({ ok: false, text: "No approved pages to publish." });
    setMsg(null);
    let ok = 0, failed = 0;
    for (let n = 0; n < todo.length; n++) {
      setProgress({ done: n, total: todo.length, label: "Publishing to WordPress…" });
      const { i, pg } = todo[n];
      if (demo) {
        await sleep(250);
        setPages((all) => all.map((x) => (x.id === pg!.id ? { ...x, status: "published", url: links[i].url } : x)));
        ok++;
        continue;
      }
      try {
        await api("/api/publish", { pageId: pg!.id, status, related: p!.related ? relatedBlock(i, links) : "" });
        ok++;
      } catch {
        failed++;
      }
    }
    setProgress(null);
    if (!demo) await load();
    setMsg({ ok: !failed, text: `${ok} ${status === "draft" ? "sent as drafts" : "published"}${failed ? `, ${failed} failed (see the red rows)` : ""}.` });
  }

  function downloadCsv() {
    const rows = table.rows.map((r, i) => {
      const pg = byKey.get(keys[i]);
      return { slug: keys[i], title: pg?.title || fill(tpl!.title, r), meta: pg?.meta || "", content: pg?.content || "", url: pg?.url || "" };
    });
    const blob = new Blob([toCsv(["slug", "title", "meta", "content", "url"], rows)], { type: "text/csv" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = `${p!.name.replace(/[^a-z0-9]+/gi, "-").toLowerCase()}-pages.csv`;
    a.click();
  }

  const count = (s: Page["status"]) => pages.filter((x) => x.status === s && keys.includes(x.row_key)).length;
  const input = "w-full border-0 border-b-2 border-line bg-transparent px-0 py-2 outline-none focus:border-ink";
  const row0 = table.rows[0] || {};

  return (
    <div>
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          {onBack && <button onClick={onBack} className="text-2xl text-muted hover:text-ink" aria-label="Back">←</button>}
          <input value={p.name} onChange={(e) => set({ name: e.target.value })} onBlur={save} className="border-0 border-b-2 border-transparent bg-transparent font-display text-4xl font-medium outline-none focus:border-ink" />
        </div>
        <span className="text-sm text-muted">{saved ? "Saved" : <button onClick={save} className="font-semibold text-ink underline">Save changes</button>}</span>
      </div>

      <nav className="mt-6 flex gap-2">
        {([["data", `1. Data (${table.rows.length} rows)`], ["template", "2. Template"], ["pages", `3. Pages (${pages.filter((x) => keys.includes(x.row_key)).length})`]] as const).map(([s, l]) => (
          <button key={s} onClick={() => go(s)} className={`px-4 py-2 text-[15px] ${step === s ? "bg-ink text-paper" : "border border-line hover:border-ink"}`}>{l}</button>
        ))}
      </nav>
      {msg && <p className={`mt-5 border-l-4 bg-card px-4 py-3 text-[15px] ${msg.ok ? "border-[#2f7d4f]" : "border-marker"}`}>{msg.text}</p>}

      {step === "data" && (
        <section className="mt-6 grid gap-8 md:grid-cols-[1fr_1fr]">
          <div>
            <p className="text-ink-2">Paste your table: one row per page, first line = column names. Copy straight from Google Sheets or Excel, or paste CSV.</p>
            <textarea value={p.data} onChange={(e) => set({ data: e.target.value })} rows={16} wrap="off" spellCheck={false} className="mt-3 w-full border-2 border-ink bg-white p-3 font-mono text-[13px] outline-none" />
            <div className="mt-2 flex items-center justify-between text-sm">
              <span className="text-muted">{table.rows.length} rows · {table.columns.length} columns{table.rows.length > 1000 ? " · only the first 1,000 rows are used" : ""}</span>
              <button onClick={() => go("template")} className="bg-ink px-4 py-2 font-semibold text-paper hover:bg-brand">Next: template →</button>
            </div>
          </div>
          <div className="overflow-x-auto">
            <p className="font-mono text-xs uppercase tracking-widest text-muted">Preview</p>
            <table className="mt-3 w-full border-2 border-ink bg-card text-left text-sm">
              <thead className="border-b-2 border-ink font-mono text-xs text-muted"><tr>{table.columns.map((c) => <th key={c} className="p-2">{`{{${c}}}`}</th>)}</tr></thead>
              <tbody>{table.rows.slice(0, 8).map((r, i) => <tr key={i} className="border-b rule last:border-0">{table.columns.map((c) => <td key={c} className="max-w-[180px] truncate p-2">{r[c]}</td>)}</tr>)}</tbody>
            </table>
            {table.rows.length > 8 && <p className="mt-2 text-sm text-muted">+ {table.rows.length - 8} more rows</p>}
          </div>
        </section>
      )}

      {step === "template" && (
        <section className="mt-6 grid gap-10 md:grid-cols-[1.2fr_1fr]">
          <div className="space-y-5">
            <div className="grid gap-2 sm:grid-cols-2">
              {([["template", "Template only", "Your HTML, filled from the table. No AI, every fact is yours."], ["ai", "AI-written", "Gemini writes each page using only that row's facts."]] as const).map(([m, t, h]) => (
                <label key={m} className={`cursor-pointer border-2 p-3 ${p.mode === m ? "border-ink bg-card" : "border-line"}`}>
                  <input type="radio" className="sr-only" checked={p.mode === m} onChange={() => set({ mode: m })} />
                  <span className="block font-semibold">{t}</span><span className="block text-sm text-muted">{h}</span>
                </label>
              ))}
            </div>
            <p className="text-sm text-muted">Columns you can use: {table.columns.map((c) => <code key={c} className="mr-1.5 bg-paper-2 px-1">{`{{${c}}}`}</code>)}</p>
            <label className="grid gap-1 text-sm font-medium">Page title<input className={input} value={p.title_tpl} onChange={(e) => set({ title_tpl: e.target.value })} /></label>
            <label className="grid gap-1 text-sm font-medium">URL slug<input className={`${input} font-mono text-sm`} value={p.slug_tpl} onChange={(e) => set({ slug_tpl: e.target.value })} /></label>
            <label className="grid gap-1 text-sm font-medium">Meta description {p.mode === "ai" && <span className="font-normal text-muted">(leave empty and the AI writes one)</span>}<input className={input} value={p.meta_tpl} onChange={(e) => set({ meta_tpl: e.target.value })} /></label>
            <label className="grid gap-1 text-sm font-medium">{p.mode === "ai" ? "Instructions for the AI (optional)" : "Page HTML"}
              <textarea rows={p.mode === "ai" ? 5 : 12} spellCheck={false} value={p.body_tpl} onChange={(e) => set({ body_tpl: e.target.value })} className="w-full border-2 border-ink bg-white p-3 font-mono text-[13px] outline-none" />
            </label>
            <div className="grid gap-4 border-t rule pt-5 sm:grid-cols-3">
              <label className="grid gap-1 text-sm font-medium">Publish as
                <select className={input} value={p.publish_as} onChange={(e) => set({ publish_as: e.target.value as Project["publish_as"] })}><option value="pages">WordPress pages</option><option value="posts">WordPress posts</option></select>
              </label>
              <label className="grid gap-1 text-sm font-medium">URL folder <span className="font-normal text-muted">(for links)</span><input className={`${input} font-mono text-sm`} value={p.base_path} onChange={(e) => set({ base_path: e.target.value })} placeholder="e.g. compare" /></label>
              <label className="flex items-center gap-2 pt-6 text-sm font-medium"><input type="checkbox" checked={!!p.related} onChange={(e) => set({ related: e.target.checked ? 1 : 0 })} className="h-4 w-4 accent-[#c2387a]" /> Link related pages</label>
            </div>
            {missing.length > 0 && <p className="border-l-4 border-marker bg-card px-3 py-2 text-sm">Your table has no column for: <b>{missing.join(", ")}</b>. Add it in Data, or remove it from the template.</p>}
            <button onClick={() => go("pages")} className="bg-ink px-5 py-2.5 font-semibold text-paper hover:bg-brand">Next: pages →</button>
          </div>
          <aside>
            <p className="font-mono text-xs uppercase tracking-widest text-muted">First row as a page</p>
            <div className="mt-3 border-2 border-ink bg-white p-5">
              <p className="font-mono text-xs text-muted">/{keys[0]}/</p>
              <p className="mt-1 font-display text-2xl">{fill(p.title_tpl, row0)}</p>
              {p.meta_tpl && <p className="mt-1 text-sm text-muted">{fill(p.meta_tpl, row0)}</p>}
              {p.mode === "template" ? (
                <div className="article mt-4 text-[15px]" dangerouslySetInnerHTML={{ __html: renderTemplatePage(tpl, row0).html }} />
              ) : (
                <p className="mt-4 text-[15px] text-ink-2">Gemini will write this page from the {Object.values(row0).filter(Boolean).length} facts in this row{p.body_tpl ? ", following your instructions" : ""}.</p>
              )}
            </div>
          </aside>
        </section>
      )}

      {step === "pages" && (
        <section className="mt-6">
          <div className="grid gap-4 sm:grid-cols-4">
            {([["Rows", table.rows.length], ["Drafts", count("draft")], ["Approved", count("approved")], ["Live", count("published")]] as const).map(([l, v]) => (
              <div key={l} className="border-2 border-ink bg-card p-4"><p className="text-sm text-muted">{l}</p><p className="font-display text-3xl font-medium">{v}</p></div>
            ))}
          </div>

          {progress ? (
            <div className="mt-6 border-2 border-ink bg-card p-4">
              <div className="flex items-center justify-between text-[15px]"><span>{progress.label} {progress.done} of {progress.total}</span><button onClick={() => { stopRef.current = true; }} className="text-sm underline">Stop</button></div>
              <div className="mt-2 h-2 bg-paper-2"><div className="h-2 bg-brand transition-all" style={{ width: `${(progress.done / progress.total) * 100}%` }} /></div>
            </div>
          ) : (
            <div className="mt-6 flex flex-wrap items-center gap-3">
              <button disabled={!!busy} onClick={() => writeAll(true)} className="bg-ink px-4 py-2 font-semibold text-paper hover:bg-brand">{p.mode === "ai" ? "Write missing pages" : "Build missing pages"}</button>
              {count("draft") + count("error") > 0 && <button onClick={approveAll} className="bg-brand px-4 py-2 font-semibold text-paper">Approve all drafts</button>}
              {count("approved") + count("error") > 0 && (
                <>
                  <button onClick={() => publishAll("publish")} className="border-2 border-ink px-4 py-1.5 font-semibold hover:bg-card">Publish {count("approved") + count("error")} to WordPress</button>
                  <button onClick={() => publishAll("draft")} className="text-sm underline">or send as drafts</button>
                </>
              )}
              <span className="flex-1" />
              {pages.length > 0 && <button onClick={() => { if (confirm("Rewrite every page that isn't live yet?")) writeAll(false); }} className="text-sm text-muted underline">Rewrite all</button>}
              <button onClick={downloadCsv} className="text-sm underline">Download CSV</button>
            </div>
          )}
          {!settings.wpConnected && !demo && <p className="mt-3 text-sm text-muted">To publish from here, <button onClick={onSettings} className="underline">connect WordPress</button>. Or download the CSV for any CMS.</p>}
          {p.mode === "ai" && !getKey() && !demo && <p className="mt-2 text-sm text-muted">AI-written pages need your free Gemini key: <button onClick={onSettings} className="underline">add it in Settings</button>.</p>}

          <div className="mt-5 overflow-x-auto border-2 border-ink bg-card">
            <table className="w-full min-w-[760px] text-left text-[15px]">
              <thead className="border-b-2 border-ink font-mono text-xs uppercase tracking-wider text-muted">
                <tr><th className="p-3">Page</th><th>Status</th><th className="text-right">Words</th><th className="text-right">Clicks</th><th className="pr-3 text-right">Position</th></tr>
              </thead>
              <tbody>
                {table.rows.slice(0, 1000).map((r, i) => {
                  const pg = byKey.get(keys[i]);
                  const st = STATUS[pg?.status || "none"];
                  return (
                    <tr key={keys[i]} onClick={() => pg?.content && setEdit(pg)} className={`border-b rule last:border-0 ${pg?.content ? "cursor-pointer hover:bg-paper-2/60" : ""}`}>
                      <td className="p-3"><b>{pg?.title || fill(p.title_tpl, r)}</b><span className="block font-mono text-xs text-muted">/{keys[i]}/</span></td>
                      <td className={`text-sm ${st.cls}`}>{st.label}{pg?.error && <span className="block max-w-[260px] truncate font-normal" title={pg.error}>{pg.error}</span>}</td>
                      <td className="text-right font-mono text-sm">{pg?.content ? wordCount(pg.content) : "–"}</td>
                      <td className="text-right font-mono text-sm">{pg?.status === "published" ? pg.clicks ?? "–" : ""}</td>
                      <td className="pr-3 text-right font-mono text-sm">{pg?.status === "published" ? (pg.position != null ? pg.position.toFixed(1) : "not in Google yet") : ""}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          <p className="mt-3 text-sm text-muted">Clicks and position: last 28 days in Search Console, for live pages on the site you chose in Settings.</p>
        </section>
      )}

      {edit && (
        <PageEditor
          page={edit}
          demo={demo}
          onClose={() => setEdit(null)}
          onSave={async (patch) => {
            if (!demo) await api("/api/projects", { action: "page", pageId: edit.id, ...patch });
            setPages((all) => all.map((x) => (x.id === edit.id ? { ...x, ...patch } : x)));
            setEdit(null);
          }}
          onDelete={async () => {
            if (!demo) await api("/api/projects", { action: "delete-page", pageId: edit.id });
            setPages((all) => all.filter((x) => x.id !== edit.id));
            setEdit(null);
          }}
        />
      )}
    </div>
  );
}

function PageEditor({ page, demo, onClose, onSave, onDelete }: { page: Page; demo: boolean; onClose: () => void; onSave: (p: Partial<Page>) => Promise<void>; onDelete: () => Promise<void> }) {
  const [title, setTitle] = useState(page.title || "");
  const [meta, setMeta] = useState(page.meta || "");
  const [html, setHtml] = useState(page.content || "");
  const [raw, setRaw] = useState(false);
  const live = page.status === "published";
  return (
    <div className="fixed inset-0 z-40 flex justify-end bg-ink/40" onClick={onClose}>
      <div className="h-full w-full max-w-3xl overflow-y-auto bg-paper p-6 shadow-2xl" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-start justify-between gap-3">
          <p className="font-mono text-xs uppercase tracking-widest text-muted">/{page.row_key}/ · <span className={STATUS[page.status].cls}>{STATUS[page.status].label}</span>{demo ? " · demo" : ""}</p>
          <button onClick={onClose} className="text-2xl text-muted hover:text-ink" aria-label="Close">×</button>
        </div>
        <input value={title} onChange={(e) => setTitle(e.target.value)} className="mt-2 w-full border-0 border-b-2 border-line bg-transparent py-1.5 font-display text-3xl outline-none focus:border-ink" />
        <label className="mt-4 grid gap-1 text-sm font-medium">Meta description <span className="font-normal text-muted">{meta.length}/155</span>
          <input value={meta} onChange={(e) => setMeta(e.target.value)} className="border-0 border-b-2 border-line bg-transparent py-1.5 outline-none focus:border-ink" />
        </label>
        <div className="mt-5 flex items-center justify-between text-sm"><span className="text-muted">{wordCount(html)} words</span><button onClick={() => setRaw(!raw)} className="underline">{raw ? "Preview" : "Edit HTML"}</button></div>
        {raw ? <textarea value={html} onChange={(e) => setHtml(e.target.value)} rows={24} className="mt-2 w-full border-2 border-ink bg-white p-3 font-mono text-[13px] outline-none" />
          : <article className="article mt-2 border-2 border-ink bg-white p-6" dangerouslySetInnerHTML={{ __html: sanitizeHtml(html) }} />}
        <div className="mt-5 flex flex-wrap items-center gap-3">
          <button onClick={() => onSave({ title, meta, content: sanitizeHtml(html), status: "approved" })} className="bg-brand px-5 py-2.5 font-semibold text-paper">{live ? "Save, publish with the next batch" : "Save and approve"}</button>
          {!live && <button onClick={() => onSave({ title, meta, content: sanitizeHtml(html) })} className="border-2 border-ink px-5 py-2 font-semibold hover:bg-card">Save</button>}
          {live && page.url && <a href={page.url} target="_blank" rel="noreferrer" className="underline">Open live page ↗</a>}
          <span className="flex-1" />
          {!live && <button onClick={onDelete} className="text-sm text-muted underline hover:text-marker">Delete page</button>}
        </div>
      </div>
    </div>
  );
}

/* ---------------- Settings ---------------- */
function SettingsTab({ demo, settings, sites, onSaved }: { demo: boolean; settings: Settings; sites: Site[]; onSaved: (s: Partial<Settings>) => void }) {
  const [f, setF] = useState({ site: settings.site || "", about: settings.about || "", tone: settings.tone, words: settings.words });
  const [key, setK] = useState(getKey());
  const [keyMsg, setKeyMsg] = useState("");
  const [wp, setWp] = useState({ url: settings.wpUrl || "", user: settings.wpUser || "", pass: "" });
  const [wpMsg, setWpMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [saved, setSaved] = useState(false);
  const input = "w-full border-0 border-b-2 border-line bg-transparent px-0 py-2 outline-none focus:border-ink";

  async function saveWriting(e: React.FormEvent) {
    e.preventDefault();
    if (!demo) await api("/api/settings", f);
    onSaved({ ...f, site: f.site || null, about: f.about || null });
    setSaved(true);
    setTimeout(() => setSaved(false), 1800);
  }
  async function saveKey() {
    setKeyMsg("Checking…");
    try {
      const model = await testKey(key.trim());
      setKey(key.trim());
      setKeyMsg(`Works. AutoRank will write with ${model}.`);
    } catch (e) {
      setKeyMsg((e as Error).message);
    }
  }
  async function connectWp(e: React.FormEvent) {
    e.preventDefault();
    if (demo) return setWpMsg({ ok: false, text: "Sign in to connect your own WordPress." });
    setWpMsg({ ok: true, text: "Connecting…" });
    try {
      await api("/api/settings", { wpUrl: wp.url, wpUser: wp.user, wpPass: wp.pass });
      onSaved({ wpUrl: wp.url, wpUser: wp.user, wpConnected: true });
      setWp({ ...wp, pass: "" });
      setWpMsg({ ok: true, text: "Connected. You can publish pages now." });
    } catch (err) {
      setWpMsg({ ok: false, text: (err as Error).message });
    }
  }

  return (
    <div className="grid gap-12 md:grid-cols-2">
      <form onSubmit={saveWriting} className="space-y-5">
        <h2 className="font-display text-2xl font-medium">Your site</h2>
        {sites.length > 0 && (
          <label className="grid gap-1 text-sm font-medium">Search Console site <span className="font-normal text-muted">Used to show clicks and position for your live pages.</span>
            <select className={input} value={f.site} onChange={(e) => setF({ ...f, site: e.target.value })}>{sites.map((s) => <option key={s.siteUrl} value={s.siteUrl}>{s.siteUrl.replace(/^sc-domain:/, "")}</option>)}</select>
          </label>
        )}
        <label className="grid gap-1 text-sm font-medium">What does the business do? <span className="font-normal text-muted">One line, helps the AI write for your readers.</span>
          <input className={input} value={f.about} onChange={(e) => setF({ ...f, about: e.target.value })} placeholder="e.g. family dental clinic in Leeds" />
        </label>
        <div className="grid grid-cols-2 gap-4">
          <label className="grid gap-1 text-sm font-medium">Tone
            <select className={input} value={f.tone} onChange={(e) => setF({ ...f, tone: e.target.value as Tone })}><option value="friendly">Friendly</option><option value="expert">Expert</option><option value="simple">Very simple</option></select>
          </label>
          <label className="grid gap-1 text-sm font-medium">Length
            <select className={input} value={f.words} onChange={(e) => setF({ ...f, words: Number(e.target.value) })}>{[600, 900, 1200, 1600].map((n) => <option key={n} value={n}>{n} words</option>)}</select>
          </label>
        </div>
        <button className="bg-ink px-5 py-2.5 font-semibold text-paper hover:bg-brand">{saved ? "Saved ✓" : "Save"}</button>

        <div className="border-t rule pt-8">
          <h2 className="font-display text-2xl font-medium">Your AI key</h2>
          <p className="mt-2 text-[15px] text-ink-2">
            For AI-written pages, PageForge uses Google Gemini using <b>your own key</b>. It&apos;s free for normal use, and it stays in this browser: it goes straight to Google and never to my server.
          </p>
          <ol className="mt-3 list-decimal space-y-1 pl-5 text-sm text-muted">
            <li>Open <a href="https://aistudio.google.com/apikey" target="_blank" rel="noreferrer" className="font-semibold text-ink underline">aistudio.google.com/apikey</a> and sign in with Google.</li>
            <li>Press <b>Create API key</b> and copy it.</li>
            <li>Paste it here.</li>
          </ol>
          <div className="mt-4 flex gap-2">
            <input type="password" value={key} onChange={(e) => setK(e.target.value)} placeholder="AIza…" className={input} disabled={demo} />
            <button type="button" disabled={demo || !key.trim()} onClick={saveKey} className="bg-ink px-4 font-semibold text-paper hover:bg-brand disabled:opacity-40">Save</button>
          </div>
          {keyMsg && <p className="mt-2 text-sm">{keyMsg}</p>}
          {getKey() && <button type="button" onClick={() => { setKey(""); setK(""); setKeyMsg("Key removed from this browser."); }} className="mt-2 text-sm text-muted underline">Remove key</button>}
        </div>
      </form>

      <div>
        <form onSubmit={connectWp} className="space-y-5">
          <h2 className="font-display text-2xl font-medium">Publish to WordPress</h2>
          {settings.wpConnected ? (
            <p className="border-l-4 border-[#2f7d4f] bg-card px-4 py-3 text-[15px]">Connected to <b>{settings.wpUrl}</b> as {settings.wpUser}.</p>
          ) : (
            <ol className="list-decimal space-y-1 pl-5 text-sm text-muted">
              <li>In WordPress go to <b>Users → Profile</b>.</li>
              <li>Under <b>Application Passwords</b>, type “PageForge” and press <b>Add New Application Password</b>.</li>
              <li>Copy the password it shows and paste it below. You can revoke it there at any time.</li>
            </ol>
          )}
          <label className="grid gap-1 text-sm font-medium">Site address<input className={input} value={wp.url} onChange={(e) => setWp({ ...wp, url: e.target.value })} placeholder="https://yoursite.com" /></label>
          <label className="grid gap-1 text-sm font-medium">WordPress username<input className={input} value={wp.user} onChange={(e) => setWp({ ...wp, user: e.target.value })} /></label>
          <label className="grid gap-1 text-sm font-medium">Application password<input type="password" className={input} value={wp.pass} onChange={(e) => setWp({ ...wp, pass: e.target.value })} placeholder={settings.wpConnected ? "•••• saved, paste a new one to change" : "xxxx xxxx xxxx xxxx xxxx xxxx"} /></label>
          {wpMsg && <p className={`border-l-4 bg-card px-3 py-2 text-sm ${wpMsg.ok ? "border-[#2f7d4f]" : "border-marker"}`}>{wpMsg.text}</p>}
          <div className="flex items-center gap-4">
            <button className="bg-ink px-5 py-2.5 font-semibold text-paper hover:bg-brand">{settings.wpConnected ? "Update connection" : "Connect WordPress"}</button>
            {settings.wpConnected && !demo && (
              <button type="button" onClick={async () => { await api("/api/settings", { wpDisconnect: true }); onSaved({ wpConnected: false, wpUrl: null, wpUser: null }); setWpMsg(null); }} className="text-sm text-muted underline">Disconnect</button>
            )}
          </div>
        </form>
        <p className="mt-8 border-t rule pt-6 text-sm text-muted">
          <b className="text-ink">Webflow and Framer</b> publishing are coming next. Until then, download your pages as CSV from any project and import them into the Webflow CMS.
        </p>
      </div>
    </div>
  );
}
