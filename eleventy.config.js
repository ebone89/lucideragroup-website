import fs from "node:fs";
import path from "node:path";
import { rel, relHtml, isPublished, embedFor, readableDate, monthYear, isoDate, markdown, md } from "./src/_lib/lib.js";

const config = JSON.parse(fs.readFileSync("sites.config.json", "utf8"));
const siteKeys = Object.keys(config.sites);

function loadContentData() {
  const data = {};
  for (const site of siteKeys) {
    data[site] = {};
    const dir = path.join("content", site, "data");
    if (!fs.existsSync(dir)) continue;
    for (const file of fs.readdirSync(dir).filter((f) => f.endsWith(".json"))) {
      data[site][path.basename(file, ".json")] = JSON.parse(fs.readFileSync(path.join(dir, file), "utf8"));
    }
  }
  return data;
}

export default function (eleventyConfig) {
  for (const ignore of ["docs/", "tools/", "tests/", "node_modules/", "README.md", ".superpowers/",
    "src/*/_layouts/", "src/*/_partials/",
    // Included by the investigation layout through custom_template, never built on its own.
    "src/newsroom/east-palatka.njk"]) {
    eleventyConfig.ignores.add(ignore);
  }

  // Aliases rather than dir.layouts = "src": Eleventy never builds pages inside its layouts directory.
  for (const site of fs.readdirSync("src")) {
    const dir = path.join("src", site, "_layouts");
    if (!fs.existsSync(dir)) continue;
    for (const file of fs.readdirSync(dir)) {
      eleventyConfig.addLayoutAlias(`${site}/_layouts/${file}`, `../../${site}/_layouts/${file}`);
    }
  }

  for (const site of siteKeys) {
    eleventyConfig.addPassthroughCopy({ [`src/${site}/assets`]: `${site}/assets` });
    if (fs.existsSync(`content/${site}/uploads`)) {
      eleventyConfig.addPassthroughCopy({ [`content/${site}/uploads`]: `${site}/uploads` },
        { filter: ["**", "!**/.gitkeep"] });
    }
  }
  for (const name of ["resize-uploads.js", "cms-init.js"]) {
    eleventyConfig.addPassthroughCopy({ [`src/admin/${name}`]: `hq/admin/${name}` });
  }
  // Passthrough copy keeps one destination per source, so the shared files are copied by hand.
  eleventyConfig.on("eleventy.after", ({ directories }) => {
    for (const site of siteKeys) {
      const assets = path.join(directories.output, site, "assets");
      fs.mkdirSync(path.join(assets, "css"), { recursive: true });
      fs.copyFileSync("src/_shared/base.css", path.join(assets, "css", "base.css"));
      fs.cpSync("src/_shared/logos", path.join(assets, "images"), { recursive: true });
    }
  });

  eleventyConfig.addGlobalData("config", config);
  eleventyConfig.addGlobalData("preview", process.env.LUCID_PREVIEW === "1");
  eleventyConfig.addGlobalData("data", loadContentData);
  eleventyConfig.addGlobalData("eleventyComputed", {
    // Permalinks put each page under /<site>/ in dist; siteUrl is that URL with the prefix removed.
    siteUrl: (data) => {
      const url = data.page && data.page.url;
      const prefix = `/${data.site}/`;
      return data.site && typeof url === "string" && url.startsWith(prefix) ? url.slice(prefix.length - 1) : url;
    },
  });

  eleventyConfig.addCollection("research", (api) =>
    api.getFilteredByGlob("content/strategies/research/*.md")
      .filter((item) => isPublished(item.data))
      .sort((a, b) => b.date - a.date));

  for (const [site, name] of [["newsroom", "investigations"], ["newsroom", "commentary"],
    ["media", "episodes"], ["media", "videos"]]) {
    eleventyConfig.addCollection(name, (api) =>
      api.getFilteredByGlob(`content/${site}/${name}/*.md`)
        .filter((item) => isPublished(item.data))
        .sort((a, b) => b.date - a.date));
  }

  const explicitIndex = process.env.LUCID_PREVIEW === "1";
  eleventyConfig.addFilter("rel", (target, pageUrl) => rel(target, pageUrl, { explicitIndex }));
  eleventyConfig.addFilter("relHtml", (html, pageUrl) => relHtml(html, pageUrl, { explicitIndex }));
  eleventyConfig.addFilter("isPublished", isPublished);
  eleventyConfig.addFilter("embedFor", embedFor);
  eleventyConfig.addFilter("readableDate", readableDate);
  eleventyConfig.addFilter("monthYear", monthYear);
  eleventyConfig.addFilter("isoDate", isoDate);
  eleventyConfig.addFilter("markdown", markdown);
  eleventyConfig.setLibrary("md", md);

  return {
    dir: { input: ".", output: "dist", includes: "src/_shared/partials" },
    // CMS-authored Markdown is content, never template code.
    markdownTemplateEngine: false,
  };
}
