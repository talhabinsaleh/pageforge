import Link from "next/link";
import { site, waMe } from "@/lib/site";
import { SignInError } from "@/components/SignInError";
import { Logo } from "@/components/Logo";

const G = (
  <svg viewBox="0 0 48 48" className="h-5 w-5" aria-hidden="true"><path fill="#FFC107" d="M43.6 20.5H42V20H24v8h11.3C33.7 32.7 29.2 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 12.9 4 4 12.9 4 24s8.9 20 20 20 20-8.9 20-20c0-1.3-.1-2.4-.4-3.5z"/><path fill="#FF3D00" d="m6.3 14.7 6.6 4.8C14.7 15.1 19 12 24 12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 16.3 4 9.7 8.3 6.3 14.7z"/><path fill="#4CAF50" d="M24 44c5.2 0 9.9-2 13.4-5.2l-6.2-5.2C29.2 35.1 26.7 36 24 36c-5.2 0-9.6-3.3-11.3-7.9l-6.5 5C9.5 39.6 16.2 44 24 44z"/><path fill="#1976D2" d="M43.6 20.5H42V20H24v8h11.3c-.8 2.2-2.2 4.2-4.1 5.6l6.2 5.2C37 39.2 44 34 44 24c0-1.3-.1-2.4-.4-3.5z"/></svg>
);

const steps = [
  ["Pick a template", "Competitor alternatives, service in city, A vs B, or a list of blog posts. Or write your own."],
  ["Paste your table", "One row per page, straight from Google Sheets or Excel. The facts come from you."],
  ["Build the pages", "Fill the template as-is, or let Gemini write each page using only that row's facts, with your own free key."],
  ["Approve and publish", "Read them, edit any, approve. PageForge publishes them to WordPress with links between related pages."],
  ["See which pages work", "Clicks and Google position for every live page, from your Search Console."],
];

const rows = [
  ["FreshBooks alternative for freelancers", "/freshbooks-alternative/", "Live"],
  ["Wave alternative for small businesses", "/wave-alternative/", "Live"],
  ["QuickBooks alternative for small businesses", "/quickbooks-alternative/", "Approved"],
  ["Xero alternative for accountants", "/xero-alternative/", "Draft"],
];

export default function Home() {
  return (
    <div className="min-h-screen">
      <header className="mx-auto flex max-w-6xl items-center justify-between px-5 py-5">
        <Logo />
        <a href={site.productUrl} className="text-[15px] text-muted hover:text-ink">by {site.by}</a>
      </header>

      <main className="mx-auto max-w-6xl px-5">
        <section className="grid items-center gap-12 pb-16 pt-8 md:grid-cols-[1.1fr_1fr] md:pt-14">
          <div className="fade-up">
            <p className="font-hand text-2xl text-brand">for founders with more searches than writers</p>
            <h1 className="mt-2 font-display text-5xl font-medium leading-[1.05] tracking-tight md:text-6xl">
              One template, a table, and <span className="hi">200 useful pages</span>.
            </h1>
            <p className="mt-6 max-w-xl text-[17px] leading-relaxed text-ink-2">
              People search “FreshBooks alternative”, “plumber in Leeds”, “Notion vs Obsidian”. PageForge turns one template and your data table into a page for every one of those searches, then publishes them to WordPress after you approve.
            </p>
            <SignInError />
            <div className="mt-8 flex flex-wrap items-center gap-4">
              <a href="/api/auth/google" className="inline-flex items-center gap-3 bg-ink px-6 py-3.5 font-semibold text-paper transition hover:bg-brand">
                <span className="grid h-7 w-7 place-items-center rounded-full bg-white">{G}</span> Sign in with Google
              </a>
              <Link href="/app?demo=1" className="font-semibold underline decoration-brand decoration-2 underline-offset-4">Look around the demo</Link>
            </div>
            <p className="mt-3 text-sm text-muted">{site.trialDays} days free, no card. Then {site.price}.</p>
          </div>

          <div className="border-2 border-ink bg-card p-5 shadow-[6px_6px_0_var(--color-ink)]">
            <p className="font-mono text-xs uppercase tracking-widest text-muted">Competitor alternatives · 24 rows</p>
            <table className="mt-3 w-full text-left text-[14px]">
              <tbody>
                {rows.map(([t, u, st]) => (
                  <tr key={u} className="border-t rule first:border-0">
                    <td className="py-2.5 pr-2"><b>{t}</b><span className="block font-mono text-xs text-muted">{u}</span></td>
                    <td className={`py-2.5 text-right text-sm ${st === "Live" ? "font-semibold text-[#2f7d4f]" : st === "Approved" ? "font-semibold text-brand" : "text-[#1d6fb8]"}`}>{st}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            <p className="mt-3 font-hand text-lg text-muted">every fact from your own table</p>
          </div>
        </section>

        <section className="grid gap-10 border-t rule py-14 md:grid-cols-[220px_1fr]">
          <h2 className="font-display text-3xl font-medium">How it works</h2>
          <ol className="space-y-6">
            {steps.map(([t, b], i) => (
              <li key={t} className="grid grid-cols-[36px_1fr] gap-3">
                <span className="font-display text-3xl italic text-brand">{i + 1}</span>
                <span><span className="block font-semibold">{t}</span><span className="mt-1 block leading-relaxed text-ink-2">{b}</span></span>
              </li>
            ))}
          </ol>
        </section>

        <section className="grid gap-6 border-t rule py-14 md:grid-cols-3">
          {[
            ["Facts from your table", "In AI mode, Gemini may only use the facts in that row for prices, numbers and features. Thin data means a shorter page, not invented filler."],
            ["No AI needed", "Template mode fills your own HTML from the table: perfect for city pages and directories. Zero AI cost, every word yours."],
            ["Your own AI key", "AI pages use Google Gemini with your own free key. It stays in your browser; my server never sees it."],
          ].map(([t, b]) => (
            <div key={t} className="border-2 border-ink bg-card p-5">
              <p className="font-display text-xl font-medium">{t}</p>
              <p className="mt-2 leading-relaxed text-ink-2">{b}</p>
            </div>
          ))}
        </section>

        <section className="mb-16 border-2 border-ink bg-card p-8">
          <p className="font-display text-2xl font-medium">Want me to set it up with you?</p>
          <p className="mt-2 text-ink-2">Send me your idea for the pages. I&apos;ll help you shape the template and the table, free.</p>
          <p className="mt-1 font-hand text-xl text-brand">— Talha, who built PageForge</p>
          <div className="mt-5 flex gap-3">
            <a href={waMe("Hi Talha, I'd like help setting up PageForge")} className="bg-ink px-5 py-2.5 font-semibold text-paper hover:bg-brand">WhatsApp</a>
            <a href={`mailto:${site.email}?subject=PageForge`} className="border-2 border-ink px-5 py-2 font-semibold hover:bg-paper-2">Email</a>
          </div>
        </section>
      </main>

      <footer className="border-t rule py-8 text-center font-mono text-xs text-muted">
        © 2026 <a href={site.byUrl} className="hover:text-ink">Talha Labs</a> · <Link href="/privacy" className="hover:text-ink">Privacy</Link> · <a href={`mailto:${site.email}`} className="hover:text-ink">Contact</a>
      </footer>
    </div>
  );
}
