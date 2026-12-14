# PageForge

Programmatic SEO pages from one template and a data table: "[tool] alternatives", "[service] in [city]", "A vs B", or a list of blog posts. Build pages from your own HTML template (no AI), or let Google Gemini write each page from that row's facts only, with the customer's own key. Approve, then publish to WordPress with links between related pages, and track clicks and position per page from Search Console.

Live: https://pageforge-atx.pages.dev · Demo: https://pageforge-atx.pages.dev/app?demo=1 · Part of [Talha Labs](https://talha-labs.pages.dev).

## How it works

- `src/lib/forge.ts` (unit-tested): CSV/TSV parsing (quotes, newlines, Google Sheets paste), `{{column}}` templates with HTML-escaped values, unique slugs, per-row AI prompts that forbid invented facts, related-page link blocks, ready-made presets with sample data.
- **Template mode** fills the customer's HTML from the table. **AI mode** calls Gemini from the browser with the customer's key (kept in localStorage, never sent to the server), paced for the free tier.
- Pages are stored in D1, edited and approved in the app, then published one by one through `functions/api/publish.ts` (WordPress REST + application password, encrypted at rest), so large projects show progress and failures are marked per page.
- Live pages are matched with Search Console page stats (clicks, impressions, position, last 28 days).
- CSV export for any other CMS. 7-day trial, then plans are switched on in `/admin`.

| Part | Tech |
|---|---|
| Frontend | Next.js 16 static export, Tailwind v4 |
| API | Cloudflare Pages Functions |
| Database | Cloudflare D1 |
| Auth | Google sign-in with `webmasters.readonly` |
| AI | Google Gemini, customer's own key |

## Run and deploy

```bash
npm install
npm test
npm run deploy
```

Secrets (Pages project `pageforge`): `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, `SESSION_SECRET`, `ADMIN_KEY`.

## License

MIT
