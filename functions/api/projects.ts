// Projects (template + data table) and their generated pages.
// GET            -> list projects with page counts
// GET ?id=…      -> one project with its pages
// POST actions   -> save, delete, pages (upsert generated pages), page (edit one), approve-all, stats, delete-page
import { Env, activeUser, json, randomId } from "../../server/lib";

type Project = { id: string; user_id: string };
type PageIn = { row_key: string; title: string; meta: string; content: string };

export const onRequestGet: PagesFunction<Env> = async ({ request, env }) => {
  const u = await activeUser(env, request);
  if (u instanceof Response) return u;
  const id = new URL(request.url).searchParams.get("id");
  if (!id) {
    const { results } = await env.DB.prepare(
      `SELECT p.id, p.name, p.preset, p.mode, p.updated_at,
        (SELECT count(*) FROM pages g WHERE g.project_id = p.id) AS pages,
        (SELECT count(*) FROM pages g WHERE g.project_id = p.id AND g.status = 'published') AS published
       FROM projects p WHERE p.user_id = ? ORDER BY p.updated_at DESC`,
    ).bind(u.id).all();
    return json({ ok: true, projects: results });
  }
  const project = await env.DB.prepare("SELECT * FROM projects WHERE id = ? AND user_id = ?").bind(id, u.id).first();
  if (!project) return json({ ok: false, error: "Not found" }, 404);
  const { results } = await env.DB.prepare("SELECT * FROM pages WHERE project_id = ? ORDER BY rowid").bind(id).all();
  return json({ ok: true, project, pages: results });
};

export const onRequestPost: PagesFunction<Env> = async ({ request, env }) => {
  const u = await activeUser(env, request);
  if (u instanceof Response) return u;
  const b = (await request.json().catch(() => ({}))) as Record<string, unknown>;
  const now = new Date().toISOString();
  const own = async (id: unknown) => (await env.DB.prepare("SELECT id, user_id FROM projects WHERE id = ? AND user_id = ?").bind(String(id), u.id).first<Project>()) || null;
  const str = (v: unknown, max: number) => String(v ?? "").slice(0, max);

  switch (b.action) {
    case "save": {
      const fields = [str(b.name, 120) || "Untitled", str(b.preset, 40), b.mode === "ai" ? "ai" : "template", str(b.title_tpl, 300), str(b.slug_tpl, 200), str(b.meta_tpl, 400),
        str(b.body_tpl, 30000), str(b.data, 800000), b.publish_as === "posts" ? "posts" : "pages", str(b.base_path, 100).replace(/[^a-z0-9/_-]/gi, ""), b.related === false ? 0 : 1];
      if (b.id) {
        if (!(await own(b.id))) return json({ ok: false, error: "Not found" }, 404);
        await env.DB.prepare(
          "UPDATE projects SET name=?, preset=?, mode=?, title_tpl=?, slug_tpl=?, meta_tpl=?, body_tpl=?, data=?, publish_as=?, base_path=?, related=?, updated_at=? WHERE id=?",
        ).bind(...fields, now, b.id).run();
        return json({ ok: true, id: b.id });
      }
      const count = await env.DB.prepare("SELECT count(*) AS n FROM projects WHERE user_id = ?").bind(u.id).first<{ n: number }>();
      if ((count?.n || 0) >= 50) return json({ ok: false, error: "You have 50 projects. Delete one first." }, 400);
      const id = randomId(12);
      await env.DB.prepare(
        "INSERT INTO projects (id, user_id, name, preset, mode, title_tpl, slug_tpl, meta_tpl, body_tpl, data, publish_as, base_path, related) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?)",
      ).bind(id, u.id, ...fields).run();
      return json({ ok: true, id });
    }
    case "delete": {
      if (!(await own(b.id))) return json({ ok: false, error: "Not found" }, 404);
      await env.DB.batch([env.DB.prepare("DELETE FROM pages WHERE project_id = ?").bind(b.id), env.DB.prepare("DELETE FROM projects WHERE id = ?").bind(b.id)]);
      return json({ ok: true });
    }
    case "pages": {
      // generated pages from the browser; published pages keep their WordPress link
      if (!(await own(b.id))) return json({ ok: false, error: "Not found" }, 404);
      const items = ((b.items as PageIn[]) || []).slice(0, 100);
      const stmt = env.DB.prepare(
        `INSERT INTO pages (id, project_id, user_id, row_key, title, meta, content, status, updated_at) VALUES (?,?,?,?,?,?,?, 'draft', ?)
         ON CONFLICT(project_id, row_key) DO UPDATE SET title=excluded.title, meta=excluded.meta, content=excluded.content,
           status = CASE WHEN pages.status = 'published' THEN 'published' ELSE 'draft' END, error = NULL, updated_at=excluded.updated_at`,
      );
      if (items.length)
        await env.DB.batch(items.map((i) => stmt.bind(randomId(12), b.id, u.id, str(i.row_key, 120), str(i.title, 300), str(i.meta, 300), str(i.content, 100000), now)));
      return json({ ok: true, saved: items.length });
    }
    case "page": {
      const p = await env.DB.prepare("SELECT id, status FROM pages WHERE id = ? AND user_id = ?").bind(str(b.pageId, 40), u.id).first<{ id: string; status: string }>();
      if (!p) return json({ ok: false, error: "Not found" }, 404);
      // "approved" on a live page queues an update for the next publish
      const status = b.status === "approved" ? "approved" : b.status === "draft" && p.status !== "published" ? "draft" : p.status;
      await env.DB.prepare("UPDATE pages SET title = COALESCE(?, title), meta = COALESCE(?, meta), content = COALESCE(?, content), status = ?, updated_at = ? WHERE id = ?")
        .bind(b.title == null ? null : str(b.title, 300), b.meta == null ? null : str(b.meta, 300), b.content == null ? null : str(b.content, 100000), status, now, p.id)
        .run();
      return json({ ok: true });
    }
    case "approve-all": {
      if (!(await own(b.id))) return json({ ok: false, error: "Not found" }, 404);
      const r = await env.DB.prepare("UPDATE pages SET status = 'approved', updated_at = ? WHERE project_id = ? AND status IN ('draft','error')").bind(now, b.id).run();
      return json({ ok: true, changed: r.meta.changes });
    }
    case "delete-page": {
      await env.DB.prepare("DELETE FROM pages WHERE id = ? AND user_id = ? AND status != 'published'").bind(str(b.pageId, 40), u.id).run();
      return json({ ok: true });
    }
    case "stats": {
      const items = ((b.items as { id: string; clicks: number; impressions: number; position: number | null }[]) || []).slice(0, 1000);
      const stmt = env.DB.prepare("UPDATE pages SET clicks = ?, impressions = ?, position = ?, checked_at = ? WHERE id = ? AND user_id = ?");
      for (let i = 0; i < items.length; i += 100)
        await env.DB.batch(items.slice(i, i + 100).map((x) => stmt.bind(Number(x.clicks) || 0, Number(x.impressions) || 0, x.position == null ? null : Number(x.position), now, x.id, u.id)));
      return json({ ok: true });
    }
  }
  return json({ ok: false, error: "Unknown action" }, 400);
};
