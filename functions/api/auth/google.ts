// Starts Google sign-in. Asks for read-only Search Console access and a refresh token.
import { Env, SCOPES, cookie, randomId } from "../../../server/lib";

export const onRequestGet: PagesFunction<Env> = async ({ request, env }) => {
  const url = new URL(request.url);
  if (!env.GOOGLE_CLIENT_ID) return Response.redirect(`${url.origin}/?error=${encodeURIComponent("Google sign-in opens very soon. Try the demo for now.")}`, 302);
  const state = randomId(16);
  const params = new URLSearchParams({
    client_id: env.GOOGLE_CLIENT_ID,
    redirect_uri: `${url.origin}/api/auth/callback`,
    response_type: "code",
    scope: SCOPES.join(" "),
    access_type: "offline",
    prompt: "consent",
    include_granted_scopes: "true",
    state,
  });
  return new Response(null, {
    status: 302,
    headers: { location: `https://accounts.google.com/o/oauth2/v2/auth?${params}`, "set-cookie": cookie("pf_state", state, 600) },
  });
};
