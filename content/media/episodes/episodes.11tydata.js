import { isPublished } from "../../../src/_lib/lib.js";

export default {
  site: "media",
  layout: "media/_layouts/episode.njk",
  eleventyComputed: {
    pageTitle: (data) => `${data.title} | Lucid Era Media Podcast`,
    description: (data) => data.data.media.podcast.description,
    permalink: (data) => (isPublished(data) ? `/media/podcast/${data.page.fileSlug}/index.html` : false),
  },
};
