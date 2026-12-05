import { isPublished } from "../../../src/_lib/lib.js";

export default {
  site: "media",
  layout: "media/_layouts/video.njk",
  eleventyComputed: {
    pageTitle: (data) => `${data.title} | Lucid Era Media Videos`,
    description: (data) => data.summary || data.data.media.videos.description,
    permalink: (data) => (isPublished(data) ? `/media/videos/${data.page.fileSlug}/index.html` : false),
  },
};
