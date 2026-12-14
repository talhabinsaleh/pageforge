import { describe, expect, it } from "vitest";
import { PRESETS, fill, missingColumns, pageUrl, parseTable, relatedBlock, renderTemplatePage, rowPrompt, slugs, toCsv, variables } from "./forge";
import { parseDraft, slugify } from "./seo";

describe("parseTable", () => {
  it("reads CSV with quotes, commas and newlines in cells", () => {
    const t = parseTable('Name,City Name,Note\n"Smith, J",Leeds,"line1\nline2"\n,,\nAnn,"York","say ""hi"""');
    expect(t.columns).toEqual(["name", "city_name", "note"]);
    expect(t.rows).toEqual([{ name: "Smith, J", city_name: "Leeds", note: "line1\nline2" }, { name: "Ann", city_name: "York", note: 'say "hi"' }]);
  });
  it("detects tabs (pasted from Google Sheets) and semicolons", () => {
    expect(parseTable("a\tb\n1\t2").rows).toEqual([{ a: "1", b: "2" }]);
    expect(parseTable("a;b\n1;2").rows).toEqual([{ a: "1", b: "2" }]);
  });
  it("names duplicate and empty headers", () => {
    expect(parseTable("x,x,\n1,2,3").columns).toEqual(["x", "x_2", "col_3"]);
  });
  it("round-trips with toCsv", () => {
    const t = parseTable('a,b\n"1,5",two');
    expect(parseTable(toCsv(t.columns, t.rows)).rows).toEqual(t.rows);
  });
});

describe("templates", () => {
  const tpl = { title: "{{service}} in {{ City }}", slug: "{{service}}-{{city}}", meta: "", body: "<p>{{service}} <b>{{note}}</b></p>" };
  it("lists variables and missing columns", () => {
    expect(variables(tpl.title)).toEqual(["service", "city"]);
    expect(missingColumns(tpl, ["service", "city"])).toEqual(["note"]);
  });
  it("escapes table values inside HTML", () => {
    expect(fill(tpl.body, { service: "Clean", note: "<script>x</script>" }, true)).toBe("<p>Clean <b>&lt;script&gt;x&lt;/script&gt;</b></p>");
  });
  it("makes unique slugs", () => {
    expect(slugs(tpl, [{ service: "Deep Cleaning", city: "Leeds" }, { service: "Deep cleaning", city: "Leeds" }, { service: "Ovens", city: "São Paulo" }])).toEqual([
      "deep-cleaning-leeds", "deep-cleaning-leeds-2", "ovens-sao-paulo",
    ]);
  });
  it("renders a template page", () => {
    const p = renderTemplatePage(tpl, { service: "Ovens", city: "York", note: "fast" });
    expect(p).toEqual({ title: "Ovens in York", meta: "", html: "<p>Ovens <b>fast</b></p>" });
  });
  it("every preset's sample covers its template", () => {
    for (const p of PRESETS) {
      const t = parseTable(p.sample);
      expect(missingColumns(p.tpl, t.columns), p.id).toEqual([]);
      expect(t.rows.length, p.id).toBeGreaterThan(0);
    }
  });
});

describe("AI prompt", () => {
  it("carries the facts and forbids invention", () => {
    const p = rowPrompt({ tpl: PRESETS[0].tpl, row: { competitor: "Wave", audience: "shops", our_product: "Invoicely", empty: "" }, site: "https://x.com", tone: "friendly", words: 900 });
    expect(p).toContain("- competitor: Wave");
    expect(p).not.toContain("- empty:");
    expect(p).toContain("never invent");
    expect(p).toContain('"Best Wave alternative for shops"');
  });
  it("model replies parse", () => {
    expect(parseDraft('{"title":"T","meta":"m","slug":"","html":"<p>x</p>"}').slug).toBe("t");
  });
});

describe("links", () => {
  it("related block links siblings, never itself", () => {
    const pages = ["a", "b", "c"].map((s) => ({ title: s.toUpperCase(), url: `https://x.com/${s}/` }));
    const h = relatedBlock(2, pages, 5);
    expect(h).toContain("https://x.com/a/");
    expect(h).toContain("https://x.com/b/");
    expect(h).not.toContain("https://x.com/c/");
    expect(relatedBlock(0, pages.slice(0, 1))).toBe("");
  });
  it("page urls", () => {
    expect(pageUrl("https://x.com/", "a-b")).toBe("https://x.com/a-b/");
    expect(pageUrl("https://x.com", "a", "/compare/")).toBe("https://x.com/compare/a/");
    expect(slugify("A & B")).toBe("a-b");
  });
});
