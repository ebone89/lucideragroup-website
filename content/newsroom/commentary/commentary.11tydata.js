import { isPublished } from "../../../src/_lib/lib.js";

export default {
  site: "newsroom",
  layout: "newsroom/_layouts/commentary.njk",
  eleventyComputed: {
    pageTitle: (data) => `${data.title} | Lucid Era Newsroom Commentary`,
    description: (data) => data.summary || data.data.newsroom.commentary.description,
    permalink: (data) => (isPublished(data) ? `/newsroom/commentary/${data.page.fileSlug}/index.html` : false),
  },
};
