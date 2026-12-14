"use client";

import { useState } from "react";
import { Logo } from "@/components/Logo";

type U = {
  id: string;
  email: string;
  name: string | null;
  plan: string;
  trial_ends: string;
  paid_until: string | null;
  created_at: string;
  last_seen: string | null;
  connected: number;
  site: string | null;
  wp: number;
  posts: number;
  published: number;
  access: { allowed: boolean; status: string; daysLeft: number | null };
};

const day = (s: string | null) => (s ? new Date(s.replace(" ", "T") + (s.includes("Z") || s.includes("+") ? "" : "Z")).toLocaleDateString() : "–");
const badge: Record<string, string> = {
  trial: "bg-sky-100 text-sky-700",
  active: "bg-emerald-100 text-emerald-700",
  expired: "bg-amber-100 text-amber-800",
  disabled: "bg-zinc-200 text-zinc-600",
};

export default function Admin() {
  const [key, setKey] = useState("");
  const [users, setUsers] = useState<U[] | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState("");

  async function load(e?: React.FormEvent) {
    e?.preventDefault();
    setError("");
    const res = await fetch("/api/admin/users", { headers: { "x-admin-key": key }, cache: "no-store" });
    const j = await res.json().catch(() => ({}));
    if (!res.ok) return setError(j.error || "Could not load");
    setUsers(j.users);
  }

  async function act(id: string, action: string, extra: Record<string, number> = {}) {
    setBusy(id + action);
    await fetch("/api/admin/users", { method: "POST", headers: { "x-admin-key": key, "content-type": "application/json" }, body: JSON.stringify({ id, action, ...extra }) });
    await load();
    setBusy("");
  }

  return (
    <div className="min-h-screen">
      <header className="border-b rule"><div className="mx-auto flex h-16 max-w-6xl items-center px-5"><Logo /><span className="ml-3 font-mono text-xs uppercase tracking-widest text-muted">admin</span></div></header>
      <main className="mx-auto max-w-6xl px-5 py-10">
        <h1 className="font-display text-3xl font-bold">Users</h1>
        {!users ? (
          <form onSubmit={load} className="mt-6 flex max-w-md gap-2">
            <input type="password" value={key} onChange={(e) => setKey(e.target.value)} placeholder="Admin password" className="flex-1 rounded-xl border border-line bg-white px-4 py-3 text-sm" />
            <button className="bg-ink px-5 text-sm font-semibold text-paper">Open</button>
          </form>
        ) : (
          <>
            <p className="mt-2 text-sm text-muted">
              {users.length} users · {users.filter((u) => u.access.status === "active").length} paying · {users.filter((u) => u.access.status === "trial").length} on trial · {users.filter((u) => u.access.status === "expired").length} trial ended
            </p>
            <div className="mt-6 overflow-x-auto border border-line bg-white">
              <table className="w-full min-w-[900px] text-left text-sm">
                <thead className="bg-paper text-xs text-muted">
                  <tr><th className="p-3">User</th><th>Site</th><th>Status</th><th>Trial ends</th><th>Paid until</th><th>Joined</th><th>Last seen</th><th className="pr-3">Actions</th></tr>
                </thead>
                <tbody>
                  {users.map((u) => (
                    <tr key={u.id} className="border-t border-line align-middle">
                      <td className="p-3"><b>{u.name || "–"}</b><br /><a className="text-muted underline" href={`mailto:${u.email}`}>{u.email}</a>{!u.connected && <span className="ml-1 text-xs text-amber-700">(not connected)</span>}</td>
                      <td className="text-sm">{u.site?.replace(/^sc-domain:|^https?:\/\//g, "") || "–"}<br /><span className="text-muted">{u.posts} planned · {u.published} live{u.wp ? " · WP" : ""}</span></td>
                      <td><span className={`rounded-full px-2 py-0.5 text-xs font-semibold ${badge[u.access.status]}`}>{u.access.status}{u.access.daysLeft != null && u.access.status !== "expired" ? ` · ${u.access.daysLeft}d` : ""}</span></td>
                      <td>{day(u.trial_ends)}</td>
                      <td>{day(u.paid_until)}</td>
                      <td>{day(u.created_at)}</td>
                      <td>{day(u.last_seen)}</td>
                      <td className="space-x-1 whitespace-nowrap pr-3">
                        <button disabled={!!busy} onClick={() => act(u.id, "activate", { months: 1 })} className="rounded-lg bg-emerald-600 px-2.5 py-1 text-xs font-semibold text-white">+1 month paid</button>
                        <button disabled={!!busy} onClick={() => act(u.id, "activate", { months: 12 })} className="rounded-lg bg-emerald-800 px-2.5 py-1 text-xs font-semibold text-white">+1 year</button>
                        <button disabled={!!busy} onClick={() => act(u.id, "extend-trial", { days: 7 })} className="rounded-lg bg-sky-600 px-2.5 py-1 text-xs font-semibold text-white">Trial +7d</button>
                        <button disabled={!!busy} onClick={() => act(u.id, "disable")} className="rounded-lg bg-zinc-300 px-2.5 py-1 text-xs font-semibold">Disable</button>
                      </td>
                    </tr>
                  ))}
                  {users.length === 0 && <tr><td colSpan={7} className="p-8 text-center text-muted">No users yet.</td></tr>}
                </tbody>
              </table>
            </div>
          </>
        )}
        {error && <p className="mt-3 text-sm text-red-600">{error}</p>}
      </main>
    </div>
  );
}
