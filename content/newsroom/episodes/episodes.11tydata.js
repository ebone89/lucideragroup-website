import { isPublished } from "../../../src/_lib/lib.js";

export default {
  site: "newsroom",
  plexSansWeights: "300;400;500;600",
  layout: "newsroom/_layouts/episode.njk",
  eleventyComputed: {
    pageTitle: (data) => `${data.title} | Lucid Era Media`,
    description: (data) => data.data.newsroom.media.description,
    permalink: (data) => (isPublished(data) ? `/newsroom/media/episodes/${data.page.fileSlug}/index.html` : false),
  },
};
