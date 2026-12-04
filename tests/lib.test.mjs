import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { rel, relHtml, isPublished, embedFor, readableDate, monthYear, isoDate, markdown } from "../src/_lib/lib.js";

test("rel makes site-root paths relative to the page", () => {
  assert.equal(rel("/investigations/", "/"), "investigations/");
  assert.equal(rel("/", "/investigations/east-palatka/"), "../../");
  assert.equal(rel("/assets/css/base.css", "/services/"), "../assets/css/base.css");
  assert.equal(rel("/", "/"), "./");
});

test("rel leaves absolute URLs, mailto, and fragments unchanged", () => {
  assert.equal(rel("https://lucideragroup.com", "/"), "https://lucideragroup.com");
  assert.equal(rel("mailto:ethan@lucideragroup.com", "/x/"), "mailto:ethan@lucideragroup.com");
  assert.equal(rel("#tips", "/"), "#tips");
});

test("rel keeps a query string and fragment after the relative path", () => {
  assert.equal(rel("/research/?q=1", "/services/"), "../research/?q=1");
  assert.equal(rel("/standards/#firewall", "/"), "standards/#firewall");
  assert.equal(rel("/a/?q=1#top", "/a/b/"), "../?q=1#top");
  assert.equal(rel("/stand/?x=1", "/", { explicitIndex: true }), "stand/index.html?x=1");
});

test("rel with explicitIndex appends index.html to directory targets", () => {
  assert.equal(rel("/investigations/", "/", { explicitIndex: true }), "investigations/index.html");
  assert.equal(rel("/", "/a/", { explicitIndex: true }), "../index.html");
});

test("isPublished hides only explicit drafts", () => {
  assert.equal(isPublished({ draft: true }), false);
  assert.equal(isPublished({ draft: false }), true);
  assert.equal(isPublished({}), true);
});

test("embedFor builds player URLs for supported podcast hosts", () => {
  assert.deepEqual(embedFor("https://open.spotify.com/episode/4rOoJ6Egrf8K2IrywzwOMk"), {
    provider: "spotify",
    src: "https://open.spotify.com/embed/episode/4rOoJ6Egrf8K2IrywzwOMk",
  });
  const youtube = { provider: "youtube", src: "https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ" };
  assert.deepEqual(embedFor("https://www.youtube.com/watch?v=dQw4w9WgXcQ"), youtube);
  assert.deepEqual(embedFor("https://youtu.be/dQw4w9WgXcQ"), youtube);
  assert.deepEqual(embedFor("https://podcasts.apple.com/us/podcast/show/id123?i=456"), {
    provider: "apple",
    src: "https://embed.podcasts.apple.com/us/podcast/show/id123?i=456",
  });
  assert.deepEqual(embedFor("https://www.buzzsprout.com/12345/67890"), {
    provider: "buzzsprout",
    src: "https://www.buzzsprout.com/12345/67890?client_source=small_player&iframe=true",
  });
});

test("embedFor returns null for bad or unsupported URLs", () => {
  for (const url of [
    "not a url", "", undefined, "https://example.com/ep1", "javascript:alert(1)",
    "https://open.spotify.com.evil.com/episode/4rOoJ6Egrf8K2IrywzwOMk",
    "https://evil.com/open.spotify.com/episode/4rOoJ6Egrf8K2IrywzwOMk",
    "https://youtube.com.evil.com/watch?v=dQw4w9WgXcQ",
    "http://open.spotify.com/episode/4rOoJ6Egrf8K2IrywzwOMk",
    "http://www.youtube.com/watch?v=dQw4w9WgXcQ",
    "https://www.youtube.com/watch?v=short",
    "https://www.youtube.com/watch?v=dQw4w9WgXcQ%22%3E",
    "https://youtu.be/dQw4w9WgXc!",
    "https://www.youtube.com/watch",
  ]) {
    assert.equal(embedFor(url), null, String(url));
  }
});

test("readableDate formats in UTC", () => {
  assert.equal(readableDate("2026-04-29"), "April 29, 2026");
});

test("markdown renders formatting and escapes raw HTML", () => {
  assert.match(markdown("**a**"), /<strong>a<\/strong>/);
  assert.doesNotMatch(markdown("<script>x</script>"), /<script>/);
});

test("relHtml makes root-relative href and src values relative", () => {
  const html = '<p><a href="/stand/">a</a> <img src="/uploads/x.png" alt=""> <a href="mailto:e@x">m</a> ' +
    '<a href="https://x.test/">x</a> <a href="//cdn.test/">c</a></p>';
  assert.equal(relHtml(html, "/standards/"),
    '<p><a href="../stand/">a</a> <img src="../uploads/x.png" alt=""> <a href="mailto:e@x">m</a> ' +
    '<a href="https://x.test/">x</a> <a href="//cdn.test/">c</a></p>');
  assert.equal(relHtml('<a href="/stand/">a</a>', "/standards/", { explicitIndex: true }),
    '<a href="../stand/index.html">a</a>');
  assert.equal(relHtml(undefined, "/"), "");
});

test("monthYear formats month and year in UTC, empty for missing dates", () => {
  assert.equal(monthYear("2026-04-01"), "April 2026");
  assert.equal(monthYear(new Date("2026-04-29")), "April 2026");
  assert.equal(monthYear(undefined), "");
  assert.equal(monthYear("not a date"), "");
});

test("rel never returns a scheme-like first segment", () => {
  assert.equal(rel("/standards/javascript:alert(1)", "/standards/"), "./javascript:alert(1)");
  assert.equal(rel("/standards/javascript:alert(1)", "/standards/", { explicitIndex: true }), "./javascript:alert(1)");
  const html = relHtml(markdown("[x](/standards/javascript:alert(1))"), "/standards/");
  assert.doesNotMatch(html, /href="javascript:/i);
});

test("CMS Markdown links and images render relative on a nested page", () => {
  const html = relHtml(markdown("[x](/contact/)\n\n![i](/uploads/c.png)"), "/services/");
  assert.match(html, /<a href="\.\.\/contact\/">x<\/a>/);
  assert.match(html, /<img src="\.\.\/uploads\/c\.png" alt="i">/);
  assert.doesNotMatch(html, /(href|src)="\//);
  assert.match(relHtml(markdown("[x](/contact/)"), "/research/a/", { explicitIndex: true }),
    /href="\.\.\/\.\.\/contact\/index\.html"/);
});

test("every markdown filter and Markdown entry body in src goes through relHtml", () => {
  const files = fs.readdirSync("src", { recursive: true }).filter((f) => f.endsWith(".njk"));
  for (const f of files) {
    const text = fs.readFileSync(path.join("src", f), "utf8");
    for (const m of text.matchAll(/\|\s*markdown\s*\|\s*(\w+)/g)) {
      assert.equal(m[1], "relHtml", `${f}: markdown output skips relHtml`);
    }
    if (f.includes("_layouts") && !f.endsWith("base.njk")) {
      for (const m of text.matchAll(/\{\{\s*content\s*\|\s*(\w+)/g)) {
        assert.equal(m[1], "relHtml", `${f}: content skips relHtml`);
      }
    }
  }
});

test("isoDate gives YYYY-MM-DD in UTC, empty for missing or bad dates", () => {
  assert.equal(isoDate("2026-04-29"), "2026-04-29");
  assert.equal(isoDate(new Date(Date.UTC(2026, 3, 29))), "2026-04-29");
  assert.equal(isoDate(""), "");
  assert.equal(isoDate(undefined), "");
  assert.equal(isoDate("not a date"), "");
});
