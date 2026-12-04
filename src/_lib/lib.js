import MarkdownIt from "markdown-it";

export const md = new MarkdownIt({ html: false, linkify: true });

export function rel(target, pageUrl, opts = {}) {
  if (typeof target !== "string" || !target.startsWith("/") || target.startsWith("//")) {
    return target;
  }
  const cut = target.search(/[?#]/);
  let path = cut === -1 ? target : target.slice(0, cut);
  const suffix = cut === -1 ? "" : target.slice(cut);
  if (opts.explicitIndex && path.endsWith("/")) path += "index.html";

  const fromDirs = String(pageUrl || "/").split("/").slice(1, -1);
  const toParts = path.split("/").slice(1);
  const file = toParts.pop();
  let common = 0;
  while (common < fromDirs.length && common < toParts.length && fromDirs[common] === toParts[common]) {
    common++;
  }
  const out = "../".repeat(fromDirs.length - common) +
    toParts.slice(common).map((d) => d + "/").join("") + file;
  // A first segment with a colon would read as a URL scheme (javascript:), so anchor it to the current directory.
  return (out && /^[^/?#]*:/.test(out) ? "./" + out : out || "./") + suffix;
}

export function isPublished(data) {
  return !(data && data.draft === true);
}

export function embedFor(url) {
  let u;
  try {
    u = new URL(url);
  } catch {
    return null;
  }
  if (u.protocol !== "https:") return null;
  const host = u.hostname.replace(/^www\./, "");
  const parts = u.pathname.split("/").filter(Boolean);

  if (host === "open.spotify.com" && parts.length === 2 && /^(episode|show)$/.test(parts[0])
      && /^[A-Za-z0-9]+$/.test(parts[1])) {
    return { provider: "spotify", src: `https://open.spotify.com/embed/${parts[0]}/${parts[1]}` };
  }
  let videoId = null;
  if ((host === "youtube.com" || host === "m.youtube.com") && u.pathname === "/watch") {
    videoId = u.searchParams.get("v");
  } else if (host === "youtu.be" && parts.length === 1) {
    videoId = parts[0];
  }
  if (videoId !== null) {
    return /^[A-Za-z0-9_-]{11}$/.test(videoId)
      ? { provider: "youtube", src: `https://www.youtube-nocookie.com/embed/${videoId}` }
      : null;
  }
  if (host === "podcasts.apple.com" && parts.length > 0) {
    return { provider: "apple", src: `https://embed.podcasts.apple.com${u.pathname}${u.search}` };
  }
  if (host === "buzzsprout.com" && parts.length === 2 && parts.every((p) => /^\d+$/.test(p))) {
    return {
      provider: "buzzsprout",
      src: `https://www.buzzsprout.com/${parts[0]}/${parts[1]}?client_source=small_player&iframe=true`,
    };
  }
  return null;
}

// Markdown from the CMS links pages as /path/; this makes those links relative like the rel filter.
export function relHtml(html, pageUrl, opts = {}) {
  return String(html == null ? "" : html).replace(/(\s(?:href|src)=")(\/[^"]*)"/g,
    (match, attr, target) => `${attr}${rel(target, pageUrl, opts)}"`);
}

const dateFormat = new Intl.DateTimeFormat("en-US", {
  year: "numeric", month: "long", day: "numeric", timeZone: "UTC",
});

// Empty string, not "Invalid Date", so a missing optional date leaves no visible text.
export function readableDate(date) {
  if (date == null || date === "") return "";
  const d = date instanceof Date ? date : new Date(date);
  return Number.isNaN(d.getTime()) ? "" : dateFormat.format(d);
}

const monthFormat = new Intl.DateTimeFormat("en-US", { year: "numeric", month: "long", timeZone: "UTC" });

export function monthYear(date) {
  if (date == null || date === "") return "";
  const d = date instanceof Date ? date : new Date(date);
  return Number.isNaN(d.getTime()) ? "" : monthFormat.format(d);
}

export function isoDate(date) {
  if (date == null || date === "") return "";
  const d = date instanceof Date ? date : new Date(date);
  return Number.isNaN(d.getTime()) ? "" : d.toISOString().slice(0, 10);
}

export function markdown(text) {
  return md.render(text == null ? "" : String(text));
}
