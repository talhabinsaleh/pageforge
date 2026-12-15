// Publishes one approved page to WordPress (the browser calls this page by page, so large projects show progress).
// The "Related pages" block is added here, from the other pages of the same project.
import { Env, activeUser, json, wp, wpCreds } from "../../server/lib";

type Page = { id: string; project_id: string; row_key: string; title: string | null; meta: string | null; content: string | null; status: string; wp_id: number | null };
type Project = { publish_as: string; related: number; base_path: string };

export const onRequestPost: PagesFunction<Env> = async ({ request, env }) => {
  const u = await activeUser(env, request);
  if (u instanceof Response) return u;
  const b = (await request.json().catch(() => ({}))) as { pageId?: string; related?: string; status?: "draft" | "publish" };
  const p = await env.DB.prepare("SELECT * FROM pages WHERE id = ? AND user_id = ?").bind(b.pageId, u.id).first<Page>();
  if (!p) return json({ ok: false, error: "Not found" }, 404);
  if (p.status !== "approved" && p.status !== "published" && p.status !== "error") return json({ ok: false, error: "Approve the page first." }, 400);
  if (!p.title || !p.content) return json({ ok: false, error: "This page is empty." }, 400);
  const pr = await env.DB.prepare("SELECT publish_as, related, base_path FROM projects WHERE id = ?").bind(p.project_id).first<Project>();
  const c = await wpCreds(env, u);
  if (!c) return json({ ok: false, error: "Connect WordPress in Settings first." }, 400);

  const type = pr?.publish_as === "posts" ? "posts" : "pages";
  // related-links HTML is built in the browser from this project's own page titles and URLs; keep only plain links
  const related = pr?.related && b.related ? String(b.related).slice(0, 5000).replace(/<(?!\/?(h2|ul|li|a)\b)[^>]*>/gi, "").replace(/\son\w+\s*=\s*("[^"]*"|'[^']*'|[^\s>]+)/gi, "").replace(/href\s*=\s*(["']?)\s*(javascript|data|vbscript):[^"'\s>]*\1/gi, 'href="#"') : "";
  const body = JSON.stringify({ title: p.title, content: p.content + related, excerpt: p.meta || "", slug: p.row_key, status: b.status === "draft" ? "draft" : "publish" });
  const now = new Date().toISOString();
  try {
    let res: Record<string, unknown>;
    try {
      res = p.wp_id ? await wp(c, `${type}/${p.wp_id}`, { method: "POST", body }) : await wp(c, type, { method: "POST", body });
    } catch (e) {
      if (!p.wp_id) throw e;
      res = await wp(c, type, { method: "POST", body }); // the old WordPress page was deleted
    }
    const live = res.status === "publish";
    await env.DB.prepare(
      "UPDATE pages SET wp_id = ?, url = ?, status = ?, error = NULL, published_at = CASE WHEN ? THEN COALESCE(published_at, ?) ELSE published_at END, updated_at = ? WHERE id = ?",
    ).bind(Number(res.id), String(res.link || ""), live ? "published" : "approved", live ? 1 : 0, now, now, p.id).run();
    return json({ ok: true, status: res.status, link: res.link });
  } catch (e) {
    const msg = (e as Error).message.slice(0, 300);
    await env.DB.prepare("UPDATE pages SET status = 'error', error = ?, updated_at = ? WHERE id = ?").bind(msg, now, p.id).run();
    return json({ ok: false, error: `WordPress said: ${msg}` }, 502);
  }
};
