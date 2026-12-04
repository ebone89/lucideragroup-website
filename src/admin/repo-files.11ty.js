import fs from "node:fs";
import path from "node:path";

// Decap's test-repo backend reads files from window.repoFiles nested by path segment, but lists a
// folder collection by its full folder path as one top-level key.
function tree(dir) {
  const node = {};
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) node[entry.name] = tree(full);
    else if (/\.(md|json)$/.test(entry.name)) {
      node[entry.name] = { path: full.split(path.sep).join("/"), content: fs.readFileSync(full, "utf8") };
    }
  }
  return node;
}

export const data = {
  permalink: (data) => (data.preview ? "/hq/admin/repo-files.js" : false),
  eleventyExcludeFromCollections: true,
};

export function render(data) {
  const folders = data.cms.collections.filter((c) => c.folder).map((c) => c.folder);
  // The folder keys share the nested objects, so entries created in the preview appear in their list.
  return `window.repoFiles = ${JSON.stringify({ content: tree("content") })};
for (const folder of ${JSON.stringify(folders)}) {
  window.repoFiles[folder] = folder.split("/").reduce((node, key) => (node[key] = node[key] || {}), window.repoFiles);
}
`;
}
