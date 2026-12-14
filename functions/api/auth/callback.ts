// Google redirects here. Exchange the code, create or update the user, start a session.
import { Env, createSession, cookie, encrypt, getCookie, googleToken, idTokenPayload } from "../../../server/lib";

export const onRequestGet: PagesFunction<Env> = async ({ request, env }) => {
  const url = new URL(request.url);
  const fail = (why: string) => Response.redirect(`${url.origin}/?error=${encodeURIComponent(why)}`, 302);

  if (url.searchParams.get("error")) return fail("Google sign-in was cancelled.");
  const code = url.searchParams.get("code");
  const state = url.searchParams.get("state");
  if (!code || !state || state !== getCookie(request, "pf_state")) return fail("Sign-in expired. Please try again.");

  let tokens;
  try {
    tokens = await googleToken(env, { code: code, grant_type: "authorization_code", redirect_uri: `${url.origin}/api/auth/callback` });
  } catch (e) {
    return fail((e as Error).message);
  }
  if (!String(tokens.scope || "").includes("webmasters.readonly")) return fail("Please allow Search Console access to use PageForge.");

  const p = idTokenPayload(String(tokens.id_token));
  const refreshEnc = tokens.refresh_token ? await encrypt(env.SESSION_SECRET, String(tokens.refresh_token)) : null;
  const trialEnds = new Date(Date.now() + Number(env.TRIAL_DAYS || 7) * 864e5).toISOString();
  const now = new Date().toISOString();

  // New users start a trial; returning users keep their plan. Keep the old refresh token if Google didn't send a new one.
  await env.DB.prepare(
    `INSERT INTO users (id, email, name, picture, refresh_token_enc, trial_ends, last_seen) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7)
     ON CONFLICT(id) DO UPDATE SET email = ?2, name = ?3, picture = ?4, refresh_token_enc = COALESCE(?5, refresh_token_enc), last_seen = ?7`,
  )
    .bind(p.sub, p.email, p.name ?? null, p.picture ?? null, refreshEnc, trialEnds, now)
    .run();

  const headers = new Headers({ location: `${url.origin}/app` });
  headers.append("set-cookie", await createSession(env, p.sub));
  headers.append("set-cookie", cookie("pf_state", "", 0));
  return new Response(null, { status: 302, headers });
};
