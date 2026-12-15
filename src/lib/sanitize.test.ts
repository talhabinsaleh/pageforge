import { describe, expect, it } from "vitest";
import { sanitizeHtml } from "./seo";

describe("sanitizeHtml blocks script injection", () => {
  const attacks = ['<img src=x onerror=alert(1)>', '<img/onerror=alert(1) src=x>', '<svg/onload=alert(1)>', '<a href="javascript:alert(1)">x</a>', '<a href=javascript:alert(1)>x</a>',
    '<a href="&#106;avascript:alert(1)">x</a>', '<a href="java&#x09;script:alert(1)">x</a>', '<a href="data:text/html,<script>alert(1)</script>">x</a>', '<iframe src="https://evil"></iframe>',
    '<scr<script>ipt>alert(1)</script>', '<details open ontoggle=alert(1)>x</details>', '<p style="background:url(javascript:alert(1))">x</p>', '<form><button formaction=javascript:alert(1)>x</button></form>',
    '<math><mtext></form><form><mglyph><style></math><img src onerror=alert(1)>', '<!--<img src=x onerror=alert(1)>-->', '<base href="https://evil/">', '<meta http-equiv="refresh" content="0;url=https://evil">'];
  it.each(attacks)("%s", (a) => {
    const o = sanitizeHtml(a);
    const doc = o.replace(/&lt;[^]*?(&gt;|$)/g, ""); // escaped text is harmless
    expect(doc).not.toMatch(/<[^>]*\son\w+=|javascript:|data:text|<(script|iframe|svg|math|form|style|base|meta|button)\b/i);
  });
  it("keeps normal article HTML", () => {
    const html = '<h2>Title</h2><p>Hi <a href="/x" target="_blank" rel="noopener">link</a> &amp; <strong>bold</strong></p><ul><li>a</li></ul><img src="https://x.com/a.png" alt="A"><table><tr><td colspan="2">c</td></tr></table>';
    expect(sanitizeHtml(html)).toBe(html);
    expect(sanitizeHtml("<h1>Big</h1>")).toBe("<h2>Big</h2>");
    expect(sanitizeHtml('<a href="mailto:a@b.co">m</a>')).toBe('<a href="mailto:a@b.co">m</a>');
  });
});
