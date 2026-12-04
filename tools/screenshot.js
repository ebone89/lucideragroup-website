#!/usr/bin/env node
// Usage: npm run build && node tools/screenshot.js   (SHOT_DIR sets where PNGs go)
import fs from "node:fs";
import http from "node:http";
import os from "node:os";
import path from "node:path";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";

// Playwright is a global install, not a project dependency; require() searches NODE_PATH, import does not.
const { chromium } = createRequire(import.meta.url)("playwright");

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const DIST = path.join(ROOT, "dist");
const SHOT_DIR = process.env.SHOT_DIR || path.join(os.tmpdir(), "lucid-era-shots");
const VIEWPORTS = [
  { width: 1280, height: 900 },
  { width: 390, height: 844 },
];
const SETTLE_MS = 800;
const TYPES = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".json": "application/json",
  ".yml": "application/json",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".webp": "image/webp",
  ".gif": "image/gif",
  ".svg": "image/svg+xml",
  ".pdf": "application/pdf",
};

function send(res, status, body = "", headers = {}) {
  res.writeHead(status, { "Content-Type": "text/plain; charset=utf-8", ...headers });
  res.end(body);
}

function serveFile(res, siteDir, urlPath, mount) {
  let decoded;
  try {
    decoded = decodeURIComponent(urlPath);
  } catch {
    return send(res, 400, "Bad request");
  }
  const target = path.resolve(siteDir, "." + decoded);
  if (target !== siteDir && !target.startsWith(siteDir + path.sep)) return send(res, 404, "Not found");
  let file = target;
  if (fs.existsSync(file) && fs.statSync(file).isDirectory()) {
    if (!decoded.endsWith("/")) return send(res, 301, "", { Location: mount + urlPath + "/" });
    file = path.join(file, "index.html");
  }
  if (!fs.existsSync(file) || !fs.statSync(file).isFile()) return send(res, 404, "Not found");
  res.writeHead(200, { "Content-Type": TYPES[path.extname(file).toLowerCase()] || "application/octet-stream" });
  fs.createReadStream(file).pipe(res);
}

// Mirrors the Worker: the HQ host serves branch sites under /_preview/<site>/, never HQ itself.
function handler(site, sites) {
  return (req, res) => {
    const urlPath = new URL(req.url, "http://localhost").pathname;
    const preview = site === "hq" && urlPath.match(/^\/_preview\/([^/]+)(\/.*)?$/);
    if (!preview) return serveFile(res, path.join(DIST, site), urlPath, "");
    const [, target, rest = ""] = preview;
    if (target === "hq" || !sites.includes(target)) return send(res, 404, "Not found");
    return serveFile(res, path.join(DIST, target), rest, `/_preview/${target}`);
  };
}

function listen(server) {
  return new Promise((resolve) => server.listen(0, "127.0.0.1", () => resolve(server.address().port)));
}

function pagesOf(dir, base = dir) {
  const out = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) out.push(...pagesOf(full, base));
    else if (entry.name.endsWith(".html")) {
      out.push("/" + path.relative(base, full).split(path.sep).join("/").replace(/(^|\/)index\.html$/, "$1"));
    }
  }
  return out.sort();
}

function shotName(prefix, pagePath) {
  return prefix + pagePath.replace(/\/$/, "/index").replace(/[^A-Za-z0-9.-]+/g, "_");
}

async function visit(page, { url, label }, width, problems) {
  const origin = new URL(url).origin;
  const broken = new Set();
  const onFailed = (req) => {
    if (new URL(req.url()).origin === origin) broken.add(req.url());
  };
  const onResponse = (res) => {
    if (res.status() >= 400 && new URL(res.url()).origin === origin) broken.add(res.url());
  };
  page.on("requestfailed", onFailed);
  page.on("response", onResponse);
  try {
    await page.goto(url, { waitUntil: "load" });
    await page.waitForLoadState("networkidle", { timeout: 5000 }).catch(() => {});
    await page.evaluate(() => document.fonts.ready);
    await page.waitForTimeout(SETTLE_MS);
    const { scrollWidth, innerWidth } = await page.evaluate(() => ({
      scrollWidth: document.documentElement.scrollWidth,
      innerWidth: window.innerWidth,
    }));
    if (scrollWidth > innerWidth) {
      console.log(`OVERFLOW ${url} ${width}`);
      problems.count++;
    }
    await page.screenshot({ path: path.join(SHOT_DIR, `${label}-${width}.png`), fullPage: true });
  } catch (err) {
    console.log(`BROKEN ${url} ${err.message.split("\n")[0]}`);
    problems.count++;
  } finally {
    page.off("requestfailed", onFailed);
    page.off("response", onResponse);
  }
  for (const asset of broken) {
    console.log(`BROKEN ${url} ${asset}`);
    problems.count++;
  }
}

async function main() {
  if (!fs.existsSync(DIST)) throw new Error("dist/ not found; run npm run build first");
  const sites = fs.readdirSync(DIST, { withFileTypes: true }).filter((d) => d.isDirectory()).map((d) => d.name);
  if (!sites.includes("hq")) throw new Error("dist/hq not found; run npm run build first");
  fs.mkdirSync(SHOT_DIR, { recursive: true });

  const servers = {};
  const urls = [];
  for (const site of sites) {
    servers[site] = http.createServer(handler(site, sites));
    const port = await listen(servers[site]);
    for (const p of pagesOf(path.join(DIST, site))) {
      urls.push({ url: `http://127.0.0.1:${port}${p}`, label: shotName(site, p) });
    }
  }
  const hqPort = servers.hq.address().port;
  for (const site of sites.filter((s) => s !== "hq")) {
    for (const p of pagesOf(path.join(DIST, site))) {
      urls.push({ url: `http://127.0.0.1:${hqPort}/_preview/${site}${p}`, label: shotName(`preview_${site}`, p) });
    }
  }

  const problems = { count: 0 };
  const browser = await chromium.launch();
  try {
    for (const vp of VIEWPORTS) {
      const context = await browser.newContext({ viewport: vp, deviceScaleFactor: 1 });
      const page = await context.newPage();
      for (const url of urls) await visit(page, url, vp.width, problems);
      await context.close();
    }
  } finally {
    await browser.close();
    for (const server of Object.values(servers)) server.close();
  }
  console.log(`${urls.length} pages at ${VIEWPORTS.length} widths, ${problems.count} problems; shots in ${SHOT_DIR}`);
  process.exit(problems.count ? 1 : 0);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
