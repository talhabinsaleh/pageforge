import { Env, cookie, getCookie, json } from "../../../server/lib";

export const onRequestPost: PagesFunction<Env> = async ({ request, env }) => {
  const sid = getCookie(request, "pf_session");
  if (sid) await env.DB.prepare("DELETE FROM sessions WHERE id = ?").bind(sid).run();
  return json({ ok: true }, 200, { "set-cookie": cookie("pf_session", "", 0) });
};
