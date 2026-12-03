import { isPublished } from "../../../src/_lib/lib.js";

export default {
  site: "strategies",
  layout: "strategies/_layouts/research-entry.njk",
  eleventyComputed: {
    // A false permalink skips the page; the research collection applies the same rule to listings.
    // The head partial needs a description on every page; entries without a summary use the index text.
    description: (data) => data.summary || data.data.strategies.research.description,
    permalink: (data) => (isPublished(data) ? `/strategies/research/${data.page.fileSlug}/index.html` : false),
  },
};
