import { isPublished } from "../../../src/_lib/lib.js";

export default {
  site: "newsroom",
  plexSansWeights: "300;400;500;600",
  layout: "newsroom/_layouts/commentary.njk",
  eleventyComputed: {
    pageTitle: (data) => `${data.title} | Lucid Era Newsroom Commentary`,
    description: (data) => data.summary || data.data.newsroom.commentary.description,
    permalink: (data) => (isPublished(data) ? `/newsroom/commentary/${data.page.fileSlug}/index.html` : false),
  },
};
