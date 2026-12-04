import { isPublished } from "../../../src/_lib/lib.js";

export default {
  site: "newsroom",
  plexSansWeights: "300;400;500;600",
  layout: "newsroom/_layouts/investigation.njk",
  eleventyComputed: {
    pageTitle: (data) => `${data.title} | Lucid Era Investigations`,
    description: (data) => data.summary || data.data.newsroom.investigations.description,
    permalink: (data) => (isPublished(data) ? `/newsroom/investigations/${data.page.fileSlug}/index.html` : false),
  },
};
