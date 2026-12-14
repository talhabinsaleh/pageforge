// Gives the browser a short-lived Google access token so it can call the Search Console API directly.
// Refuses when the trial has ended and the account isn't active.
import { Env, access, currentUser, decrypt, googleToken, json } from "../../server/lib";

export const onRequestGet: PagesFunction<Env> = async ({ request, env }) => {
  const u = await currentUser(env, request);
  if (!u) return json({ ok: false, error: "Please sign in." }, 401);
  const a = access(u);
  if (!a.allowed) return json({ ok: false, error: "locked", access: a }, 402);
  if (!u.refresh_token_enc) return json({ ok: false, error: "reconnect" }, 409);

  try {
    const t = await googleToken(env, { grant_type: "refresh_token", refresh_token: await decrypt(env.SESSION_SECRET, u.refresh_token_enc) });
    await env.DB.prepare("UPDATE users SET last_seen = ? WHERE id = ?").bind(new Date().toISOString(), u.id).run();
    return json({ ok: true, accessToken: t.access_token, expiresIn: t.expires_in });
  } catch {
    // Google revoked the token (user removed access, or the app is in testing and the token aged out)
    await env.DB.prepare("UPDATE users SET refresh_token_enc = NULL WHERE id = ?").bind(u.id).run();
    return json({ ok: false, error: "reconnect" }, 409);
  }
};
