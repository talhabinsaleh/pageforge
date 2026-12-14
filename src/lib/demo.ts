// Demo project: an invoicing app making "[competitor] alternative" pages.
import { PRESETS } from "./forge";

export const DEMO_SITE = "https://www.invoicely.example/";
export const demoProject = () => {
  const p = PRESETS[0];
  return {
    id: "demo", name: "Competitor alternatives", preset: p.id, mode: p.mode, title_tpl: p.tpl.title, slug_tpl: p.tpl.slug, meta_tpl: p.tpl.meta, body_tpl: p.tpl.body,
    data: `${p.sample}
QuickBooks,small businesses,from $35/month,Invoicely,$5/month,much lower price for simple invoicing
Xero,accountants,from $15/month,Invoicely,$5/month,no learning curve
Invoice Ninja,developers,free self-hosted,Invoicely,$5/month,nothing to host or update`,
    publish_as: "pages", base_path: "", related: 1,
  };
};

export const demoPage = (title: string, facts: Record<string, string>) => ({
  title,
  meta: `${title}: an honest comparison on price and features.`,
  html: `<p><strong>Short answer:</strong> this is a demo page. With your own free Gemini key, PageForge writes a full, original page here using only the facts from this row of your table.</p>
<h2>Facts it will use</h2><ul>${Object.entries(facts).filter(([, v]) => v).map(([k, v]) => `<li><b>${k.replace(/_/g, " ")}</b>: ${v.replace(/</g, "&lt;")}</li>`).join("")}</ul>
<h2>Then you decide</h2><p>Approve the pages you like, and PageForge publishes them all to WordPress with links between them.</p>`,
});
