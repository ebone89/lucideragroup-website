import fs from "node:fs";

const config = JSON.parse(fs.readFileSync("sites.config.json", "utf8"));
const preview = process.env.LUCID_PREVIEW === "1";

// Card and standards links skip the rel filter: they are public site URLs or /_preview/ paths.
function siteLink(site, path = "") {
  if (preview) return `../${site}/${path || "index.html"}`;
  const url = config.sites[site].url;
  if (url) return url.replace(/\/$/, "") + "/" + path;
  return `/_preview/${site}/${path}`;
}

export default {
  site: "hq",
  layout: "hq/_layouts/base.njk",
  rule: "=".repeat(112),
  eleventyComputed: {
    siteLinks: () => ({
      technologies: siteLink("technologies"),
      strategies: siteLink("strategies"),
      newsroom: siteLink("newsroom"),
      standards: preview ? "../newsroom/standards/index.html" : siteLink("newsroom", "standards/"),
    }),
  },
};
