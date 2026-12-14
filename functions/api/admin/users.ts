// Admin: list users and change their plan. Needs header x-admin-key.
import { Env, access, isAdmin, json, type User } from "../../../server/lib";

export const onRequestGet: PagesFunction<Env> = async ({ request, env }) => {
  if (!isAdmin(env, request)) return json({ ok: false, error: "Wrong admin key" }, 401);
  const { results } = await env.DB.prepare(
    "SELECT id, email, name, plan, trial_ends, paid_until, created_at, last_seen, site, refresh_token_enc IS NOT NULL AS connected, wp_pass_enc IS NOT NULL AS wp, (SELECT count(*) FROM pages p WHERE p.user_id = users.id) AS posts, (SELECT count(*) FROM pages p WHERE p.user_id = users.id AND p.status = 'published') AS published FROM users ORDER BY created_at DESC LIMIT 1000",
  ).all<User & { connected: number }>();
  return json({ ok: true, users: results.map((u) => ({ ...u, access: access(u) })) });
};

type Action = { id: string; action: "activate" | "extend-trial" | "disable" | "enable-trial"; months?: number; days?: number };

export const onRequestPost: PagesFunction<Env> = async ({ request, env }) => {
  if (!isAdmin(env, request)) return json({ ok: false, error: "Wrong admin key" }, 401);
  const b = (await request.json().catch(() => ({}))) as Action;
  const u = await env.DB.prepare("SELECT * FROM users WHERE id = ?").bind(b.id).first<User>();
  if (!u) return json({ ok: false, error: "User not found" }, 404);
  const now = Date.now();

  if (b.action === "activate") {
    // Paid: extend from the later of now or the current paid_until
    const months = Math.min(Math.max(Number(b.months) || 1, 1), 24);
    const base = u.plan === "active" && u.paid_until && new Date(u.paid_until).getTime() > now ? new Date(u.paid_until) : new Date(now);
    base.setUTCMonth(base.getUTCMonth() + months);
    await env.DB.prepare("UPDATE users SET plan = 'active', paid_until = ? WHERE id = ?").bind(base.toISOString(), u.id).run();
  } else if (b.action === "extend-trial" || b.action === "enable-trial") {
    const days = Math.min(Math.max(Number(b.days) || 7, 1), 90);
    await env.DB.prepare("UPDATE users SET plan = 'trial', trial_ends = ? WHERE id = ?").bind(new Date(now + days * 864e5).toISOString(), u.id).run();
  } else if (b.action === "disable") {
    await env.DB.prepare("UPDATE users SET plan = 'disabled' WHERE id = ?").bind(u.id).run();
    await env.DB.prepare("DELETE FROM sessions WHERE user_id = ?").bind(u.id).run();
  } else return json({ ok: false, error: "Unknown action" }, 400);

  return json({ ok: true });
};
