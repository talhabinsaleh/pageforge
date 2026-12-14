// Who is signed in, their plan, and their settings (never the WordPress password).
import { Env, access, currentUser, json } from "../../server/lib";

export const onRequestGet: PagesFunction<Env> = async ({ request, env }) => {
  const u = await currentUser(env, request);
  if (!u) return json({ signedIn: false });
  return json({
    signedIn: true,
    user: { email: u.email, name: u.name, picture: u.picture },
    access: access(u),
    trialEnds: u.trial_ends,
    settings: {
      site: u.site, about: u.about, perWeek: u.per_week, tone: u.tone, words: u.words,
      wpUrl: u.wp_url, wpUser: u.wp_user, wpConnected: !!u.wp_pass_enc,
    },
  });
};
