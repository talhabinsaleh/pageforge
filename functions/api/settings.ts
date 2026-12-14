// Saves the chosen site and writing settings. With wpUrl/wpUser/wpPass it also tests and stores a WordPress connection.
import { Env, activeUser, cleanSiteUrl, encrypt, json, wp } from "../../server/lib";

type Body = { site?: string; about?: string; perWeek?: number; tone?: string; words?: number; wpUrl?: string; wpUser?: string; wpPass?: string; wpDisconnect?: boolean };

export const onRequestPost: PagesFunction<Env> = async ({ request, env }) => {
  const u = await activeUser(env, request);
  if (u instanceof Response) return u;
  const b = (await request.json().catch(() => ({}))) as Body;

  const site = b.site !== undefined ? String(b.site).slice(0, 300) || null : u.site;
  const about = b.about !== undefined ? String(b.about).trim().slice(0, 200) || null : u.about;
  const perWeek = b.perWeek !== undefined ? Math.min(Math.max(Math.round(Number(b.perWeek)) || 2, 1), 7) : u.per_week;
  const tone = b.tone && ["friendly", "expert", "simple"].includes(b.tone) ? b.tone : u.tone;
  const words = b.words !== undefined ? Math.min(Math.max(Math.round(Number(b.words) / 100) * 100 || 1200, 600), 3000) : u.words;
  await env.DB.prepare("UPDATE users SET site = ?, about = ?, per_week = ?, tone = ?, words = ? WHERE id = ?").bind(site, about, perWeek, tone, words, u.id).run();

  if (b.wpDisconnect) {
    await env.DB.prepare("UPDATE users SET wp_url = NULL, wp_user = NULL, wp_pass_enc = NULL WHERE id = ?").bind(u.id).run();
    return json({ ok: true });
  }
  if (b.wpUrl || b.wpPass) {
    const url = cleanSiteUrl(String(b.wpUrl || ""));
    const user = String(b.wpUser || "").trim().slice(0, 100);
    const pass = String(b.wpPass || "").trim().slice(0, 100);
    if (!url) return json({ ok: false, error: "Enter your WordPress address, starting with https://" }, 400);
    if (!user || !pass) return json({ ok: false, error: "Enter your WordPress username and an application password." }, 400);
    try {
      const me = await wp({ url, user, pass }, "users/me?context=edit");
      const caps = (me.capabilities || {}) as Record<string, boolean>;
      if (!caps.publish_posts && !caps.edit_posts) return json({ ok: false, error: "This WordPress user can't write posts. Use an Author, Editor or Admin." }, 400);
    } catch (e) {
      return json({ ok: false, error: `Couldn't connect: ${(e as Error).message}` }, 400);
    }
    await env.DB.prepare("UPDATE users SET wp_url = ?, wp_user = ?, wp_pass_enc = ? WHERE id = ?").bind(url, user, await encrypt(env.SESSION_SECRET, pass), u.id).run();
  }
  return json({ ok: true });
};
