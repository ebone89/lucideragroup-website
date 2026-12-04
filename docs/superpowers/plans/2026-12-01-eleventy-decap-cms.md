# Eleventy Build and Decap CMS Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Convert the four hand-written sites to an Eleventy build with Decap CMS editing, served by one Cloudflare Worker, with a clean comment standard across the repo.

**Architecture:** Eleventy runs over the repo root, building templates from `src/<site>/` and CMS content from `content/<site>/` into `dist/<site>/`. Internal links are relative so each site works at a domain root or under `/_preview/<site>/`. `worker.js` maps hostnames to `dist/<site>/`, serves the admin and GitHub OAuth on Headquarters hosts, redirects legacy URLs, and sets security headers. All per-environment values live in `sites.config.json`.

**Tech Stack:** Node 22, Eleventy 3.1.8 (Nunjucks templates, markdown-it), Decap CMS 3.18.0 from unpkg, Wrangler 4.170.0, Python 3 standard library for the rule checker, Playwright (pre-installed) for screenshots, `node:test` for JavaScript tests, `unittest` for Python tests.

**Spec:** `docs/superpowers/specs/2026-11-22-eleventy-decap-cms-design.md`. It builds on `docs/superpowers/specs/2026-11-20-lucid-era-multisite-design.md`, whose visual, copy, separation, and checker rules still apply.

## Global Constraints

- Work stays on branch `claude/keen-bell-emsl7a`. Nothing is merged to `main`.
- Exact versions in `package.json` (no `^` or `~`): `@11ty/eleventy` `3.1.8`, `markdown-it` `15.0.3`, `wrangler` `4.170.0`. Decap is loaded from `https://unpkg.com/decap-cms@3.18.0/dist/decap-cms.js`. `"engines": {"node": ">=22"}`.
- No other runtime or build dependency without a recorded controller ruling.
- Built pages must keep the current look and copy of `sites/` exactly, except the Headquarters changes in Task 2 and the new content pages.
- Every internal link and asset path in built HTML is relative (no leading `/`, no scheme), produced by the `rel` filter. Exceptions: links to `https://lucideragroup.com`, HQ company card links from `sites.config.json`, external citations, `mailto:`.
- Branch sites never link to each other. Branch footers link to `https://lucideragroup.com` with "A Lucid Era Group company".
- `ethan@lucideragroup.com` is the only email. Signal `ecb.77` only on the newsroom. "Ethan Bradley" only on HQ and newsroom.
- No em dashes (U+2014), en dashes (U+2013), or their HTML entities in any tracked file.
- No "FBI", agency seals, or insignia. No A.C.T. League. Technologies copy stays nonpartisan.
- Client firewall statement (owner revision 2026-12-04), verbatim, hard-coded in the newsroom Standards layout (not CMS-editable): "Lucid Era Media does not report on current clients of Lucid Era Group, or on former clients who are not public figures. We may report on public figures we have worked for in the past, and when we do, we disclose that relationship. Information gathered through Lucid Era Technologies or Lucid Era Strategies is never used in our reporting." It appears only on the newsroom Standards page; Headquarters carries the group standards on its Mission and Standards page.
- Comment standard (spec "Comment standard"): a comment only states a non-obvious reason, constraint, or warning, one line where possible. No narration, no history, no banners or divider lines (`──`, `===`, `---` runs inside comments), no labels restating the code. Built HTML contains no `<!-- -->` comments. Use Nunjucks `{# #}` only where a template boundary is unclear.
- Accents unchanged: hq and technologies `#36A03E`, strategies `#D8C08A`, newsroom `#A3322A`.
- Secrets `GITHUB_CLIENT_ID` and `GITHUB_CLIENT_SECRET` are never written to any file.
- Commit messages end with:
  `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>` and
  `Claude-Session: https://claude.ai/code/session_01Mz12oFmkstcunuEX8vLYfA`

## Owner preview checkpoints

The owner wants to review and tweak the design as work progresses. After Tasks 2, 3, 4, and 6 the controller runs `npm run build:preview`, republishes the owner's preview (claude.ai artifact `https://claude.ai/artifact/DXYHzwhXSv2eUwuj5tztHq`) from `dist-preview/`, and waits for the owner's tweaks before dispatching the next task. Tweaks are applied as a fix round on the task just finished.

## Review Focus

1. **Draft entries:** an entry with `draft: true` must not produce a page and must not appear in any listing, card, or count. Pinned by `tests/lib.test.mjs` `isPublished` cases (Task 1) and the checker's `draft-leak` rule (Task 4).
2. **Bad or unsupported podcast URLs:** a malformed or unknown-platform `url` renders a plain "Listen" link, never a broken iframe or a build crash. Pinned by `embedFor` cases in `tests/lib.test.mjs` (Task 1).
3. **Missing optional fields:** an investigation with no `updated`, `sources`, or `tags`, or research with no `pdf`, renders without the words "undefined", "null", or "Invalid Date". Pinned by the checker's `empty-value` rule (Task 1) and a minimal fixture entry built in Task 4.
4. **Preview prefix:** every page works under `/_preview/<site>/` as well as at a domain root. Pinned by `tests/lib.test.mjs` `rel` cases (Task 1) and the screenshot server serving sites under a prefix (Task 7).
5. **OAuth and routing edge cases:** missing `code`, wrong `state`, and unknown hostnames return 400/400/404 with no token or secret in the body; `/admin/` and `/api/auth` are unreachable on branch hosts. Pinned by `tests/worker.test.mjs` (Task 5).

---

## File Structure

```
package.json, package-lock.json
eleventy.config.js              Eleventy setup: dirs, ignores, filters, data loader, passthrough
sites.config.json               hosts, public URLs, admin host, CMS repo and branch
src/_lib/lib.js                 pure helpers: rel, isPublished, embedFor, readableDate
src/_shared/base.css            moved from design/base.css
src/_shared/logos/              moved from design/logos/
src/_shared/partials/           head.njk (meta, fonts, icon, css links)
src/hq/ src/technologies/ src/strategies/ src/newsroom/
    _layouts/base.njk           that site's nav, footer, accent
    assets/css/site.css         that site's styles
    *.njk                       pages
src/admin/index.njk             Decap admin page (built to dist/hq/admin/)
src/admin/config.yml.njk        Decap config generated from sites.config.json
src/admin/resize-uploads.js     client-side image downscale before upload
content/<site>/data/*.json      page text and service lists (loaded as data.<site>.<name>)
content/newsroom/investigations/*.md, commentary/*.md, episodes/*.md
content/strategies/research/*.md
content/<site>/uploads/         CMS media
worker.js, wrangler.jsonc
tests/lib.test.mjs, tests/worker.test.mjs
tools/check_sites.py, tools/test_check_sites.py, tools/screenshot.js
README.md
```

Preview mode: with `LUCID_PREVIEW=1`, all internal links end in `index.html` and HQ cards and HQ-to-newsroom links use `../<site>/index.html`, so `dist-preview/` can be published as a static bundle (the owner's claude.ai preview) where directory URLs do not resolve. `dist-preview/` is git-ignored.

Removed by the end: `sites/`, `design/`, `tools/sync_shared.py`, root `index.html`, `about.html`, `media.html`, `investigations.html`, `technologies.html`, `east-palatka-data-center.html`, root `assets/`.

### `sites.config.json` (shape, exact keys)

```json
{
  "hubUrl": "https://lucideragroup.com",
  "cms": { "repo": "ebone89/lucideragroup-website", "branch": "claude/keen-bell-emsl7a", "baseUrl": "" },
  "sites": {
    "hq":           { "hosts": ["lucideragroup.com", "www.lucideragroup.com"], "url": "https://lucideragroup.com" },
    "technologies": { "hosts": [], "url": "" },
    "strategies":   { "hosts": [], "url": "" },
    "newsroom":     { "hosts": [], "url": "" }
  }
}
```

An empty `url` means "not live yet": HQ cards link to `/_preview/<site>/`. Any `*.workers.dev` host is treated as an HQ host. `cms.baseUrl` empty means Decap uses the page's own origin.

---

### Task 1: Eleventy foundation, helpers, and checker on `dist/`

**Files:**
- Create: `package.json`, `eleventy.config.js`, `sites.config.json`, `src/_lib/lib.js`, `src/_shared/partials/head.njk`, `tests/lib.test.mjs`
- Move: `design/base.css` to `src/_shared/base.css`, `design/logos/*` to `src/_shared/logos/`
- Modify: `tools/check_sites.py`, `tools/test_check_sites.py`, `.gitignore` (add `node_modules/`, `dist/`, `dist-preview/`)
- Delete: `tools/sync_shared.py`

**Interfaces:**
- Produces (`src/_lib/lib.js`, ESM, also registered as Eleventy filters of the same names):
  - `rel(target: string, pageUrl: string, opts?: {explicitIndex?: boolean}) -> string`: `target` is a site-root path like `/investigations/` or `/assets/css/base.css`; returns the relative path from `pageUrl` (the page's site-root URL). Leaves absolute URLs, `mailto:`, and `#` fragments unchanged. With `explicitIndex`, a target ending in `/` gets `index.html` appended. The Eleventy filter passes `explicitIndex: true` when the env var `LUCID_PREVIEW=1` is set.
  - `isPublished(data: object) -> boolean`: false when `data.draft === true`, else true.
  - `embedFor(url: string) -> { provider: "spotify"|"youtube"|"apple"|"buzzsprout", src: string } | null`
  - `readableDate(date: Date|string) -> string`: "April 29, 2026" format, UTC.
  - `markdown(text: string) -> string`: renders Markdown with a markdown-it instance created with `html: false, linkify: true`; the same instance is set as Eleventy's Markdown library.
- Produces Eleventy data: `site` (key of the current site, from each `src/<site>/<site>.11tydata.js`), `config` (parsed `sites.config.json`), `data.<site>.<name>` (every `content/<site>/data/<name>.json`).
- Produces Eleventy dirs: input `.`, output `dist`, includes `src/_shared/partials`, layouts per site via `layout: "<site>/_layouts/base.njk"` resolved from `src/`. Pages in `src/<site>/` get permalink `/<site>/<path>/index.html` on disk but `page.url`-equivalent site-root URL `/` + path, exposed as `siteUrl` (computed data) for use with `rel`.
- Produces scripts: `npm run build` (eleventy), `npm run build:preview` (eleventy with `LUCID_PREVIEW=1`, output `dist-preview/`), `npm test` (`node --test tests/` and `python3 -m unittest tools/test_check_sites.py`), `npm run check` (build, then `python3 tools/check_sites.py`).

- [ ] **Step 1: Write `tests/lib.test.mjs`** with `node:test` and `assert/strict`:
  - `rel('/investigations/', '/')` is `'investigations/'`; `rel('/', '/investigations/east-palatka/')` is `'../../'`; `rel('/assets/css/base.css', '/services/')` is `'../assets/css/base.css'`; `rel('https://lucideragroup.com', '/')` unchanged; `rel('mailto:ethan@lucideragroup.com', '/x/')` unchanged; `rel('#tips', '/')` unchanged; `rel('/', '/')` is `'./'`.
  - `isPublished({draft:true})` false; `isPublished({draft:false})` true; `isPublished({})` true.
  - `embedFor('https://open.spotify.com/episode/4rOoJ6Egrf8K2IrywzwOMk')` is `{provider:'spotify', src:'https://open.spotify.com/embed/episode/4rOoJ6Egrf8K2IrywzwOMk'}`.
  - `embedFor('https://www.youtube.com/watch?v=dQw4w9WgXcQ')` and `embedFor('https://youtu.be/dQw4w9WgXcQ')` both give `{provider:'youtube', src:'https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ'}`.
  - `embedFor('https://podcasts.apple.com/us/podcast/show/id123?i=456')` gives `{provider:'apple', src:'https://embed.podcasts.apple.com/us/podcast/show/id123?i=456'}`.
  - `embedFor('https://www.buzzsprout.com/12345/67890')` gives `{provider:'buzzsprout', src:'https://www.buzzsprout.com/12345/67890?client_source=small_player&iframe=true'}`.
  - `embedFor('not a url')`, `embedFor('')`, `embedFor(undefined)`, `embedFor('https://example.com/ep1')`, `embedFor('javascript:alert(1)')` all `null`.
  - `rel('/investigations/', '/', {explicitIndex:true})` is `'investigations/index.html'`; `rel('/', '/a/', {explicitIndex:true})` is `'../index.html'`.
  - `readableDate('2026-04-29')` is `'April 29, 2026'`.
  - `markdown('**a**')` contains `<strong>a</strong>`; `markdown('<script>x</script>')` does not contain `<script>`.
- [ ] **Step 2: Run, expect failure.** `node --test tests/` fails with module not found for `src/_lib/lib.js`.
- [ ] **Step 3: Implement `src/_lib/lib.js`**, `package.json`, `eleventy.config.js`, `sites.config.json` (exact shape above), `head.njk`, the moves, and `.gitignore`. Eleventy ignores: `docs/`, `tools/`, `tests/`, `node_modules/`, `README.md`, `sites/`, `design/`, root legacy `*.html`, root `assets/`. The build copies `src/_shared/base.css` and logos into every `dist/<site>/assets/`. Markdown files use the `markdown` instance from `lib.js`.
- [ ] **Step 4: Run tests, expect pass.** `node --test tests/` passes.
- [ ] **Step 5: Update `tools/check_sites.py`** to check `dist/<site>/` (same rules) with: required pages as built paths (Task 2 to 4 each add theirs to `REQUIRED_PAGES`; start with an empty list per site); `hq` replaces `group`; `sync` rule becomes "every `dist/<site>/assets/css/base.css` equals `src/_shared/base.css`"; SWAP-marker rule replaced by "HQ may link to the URLs and `/_preview/<site>/` paths derived from `sites.config.json`"; new rule `html-comment` (any `<!--` in built HTML); new rule `banner-comment` scanning tracked `.js`, `.css`, `.py`, `.njk`, `.yml` sources for comments containing `──` or a run of 3+ `=` or `-`; new rule `empty-value` (built HTML text containing `undefined`, `Invalid Date`, or `>null<`). The dash and banned-term rules additionally scan `src/`, `content/`, `worker.js`, `README.md`. Update `tools/test_check_sites.py` so every existing rule keeps a test and each new rule has one.
- [ ] **Step 6: Run** `python3 -m unittest tools/test_check_sites.py -v`: all pass.
- [ ] **Step 7: Commit** `Add Eleventy foundation, shared helpers, and dist checks`.

### Task 2: Headquarters site

**Files:** Create `src/hq/hq.11tydata.js`, `src/hq/_layouts/base.njk`, `src/hq/index.njk`, `src/hq/about.njk`, `src/hq/assets/css/site.css`, `content/hq/data/home.json`, `content/hq/data/about.json`. Source copy: `sites/group/`.

**Interfaces:** Consumes Task 1 filters and data. Produces `dist/hq/index.html`, `dist/hq/about/index.html`; adds both to checker `REQUIRED_PAGES["hq"]`.

- [ ] **Step 1: Add the two pages to `REQUIRED_PAGES["hq"]`; run `npm run check`**, expect `missing-page` for both.
- [ ] **Step 2: Build the templates** from `sites/group/` with these changes only: nav wordmark `LUCID_ERA://hq`; page titles use "Headquarters" (e.g. "Lucid Era Group | Headquarters"); company cards link to `config.sites.<site>.url` or `/_preview/<site>/` when empty; the home "How we keep our work separate" memo becomes one line: "Each company keeps its own clients and its own work. Our newsroom's standards explain how we handle conflicts." with "standards" linking to the newsroom Standards page (newsroom url or preview path + `standards/`); about page keeps a short paragraph on how the companies relate, drops "hub" framing, keeps the firewall sentence. All other copy moves into `content/hq/data/*.json` verbatim and is read from there.
- [ ] **Step 3: Run `npm run check`**: no violations for `dist/hq/`.
- [ ] **Step 4: Visual parity.** Screenshot the old page (`file://` path into `sites/group/`) and the new one (served by `python3 -m http.server` from `dist/hq`) at 1280 and 390 with Playwright. Differences are limited to the Step 2 changes.
- [ ] **Step 5: Commit** `Convert Headquarters to Eleventy templates`.

### Task 3: Technologies and Strategies sites, including Research

**Files:** Create for each of `technologies`, `strategies`: `src/<site>/<site>.11tydata.js`, `_layouts/base.njk`, `index.njk`, `services.njk`, `contact.njk`, `assets/css/site.css`, `content/<site>/data/{home,services,contact}.json`. Strategies also: `src/strategies/research.njk` (index), `content/strategies/research/research.11tydata.js`, `src/strategies/_layouts/research-entry.njk`, `content/strategies/uploads/.gitkeep`.

**Interfaces:**
- Services data shape (both sites): `{ "items": [ { "id": "consulting", "title": "...", "short": "...", "body": "..." } ] }`. `body` is Markdown, rendered with the Task 1 `markdown` filter. Technologies' file tree and service sections are generated from `items` in order.
- Research front matter: `title`, `date`, `type` (one of `Methodology`, `Research paper`, `Poll results`), `summary`, `pdf` (optional path under `content/strategies/uploads/`), `draft` (optional boolean); body Markdown. Permalink `/research/<fileSlug>/`. Collection `research` sorted newest first, drafts excluded via `isPublished`.
- Built pages: `index`, `services/`, `contact/` for both; `research/` for strategies. Add to `REQUIRED_PAGES`.
- Strategies nav adds "Research". Research index shows "No research published yet." when empty.

- [ ] **Step 1: Add required pages; run `npm run check`**, expect `missing-page`.
- [ ] **Step 2: Build both sites** from `sites/technologies/` and `sites/strategies/`, copy verbatim into data files, carrying over Task 6 fixes already in those files.
- [ ] **Step 3: Verify the empty state.** No research entries are committed (the owner has not supplied any). Confirm `dist/strategies/research/index.html` shows "No research published yet." Then add a temporary published entry with no `pdf`, build, confirm its page renders with no `empty-value` violation, and delete it.
- [ ] **Step 4: Run `npm run check`**: no violations for both sites. Visual parity against `sites/` as in Task 2.
- [ ] **Step 5: Commit** `Convert Technologies and Strategies to Eleventy, add Research section`.

### Task 4: Newsroom site with investigations, commentary, and episodes

**Files:** Create `src/newsroom/newsroom.11tydata.js`, `_layouts/{base,investigation,commentary,episode}.njk`, `index.njk`, `investigations.njk`, `commentary.njk`, `media.njk`, `stand.njk`, `standards.njk`, `east-palatka.njk`, `assets/css/site.css`; `content/newsroom/data/{home,stand,standards,media}.json`; `content/newsroom/investigations/investigations.11tydata.js`, `content/newsroom/investigations/east-palatka.md`; `content/newsroom/commentary/commentary.11tydata.js`; `content/newsroom/episodes/episodes.11tydata.js`; `content/newsroom/uploads/.gitkeep`.

**Interfaces:**
- Investigation front matter: `title`, `date`, `updated` (optional), `case_number`, `location`, `tags` (list, optional), `status` (`Active`, `Closed`, `Updated`), `summary`, `sources` (list of `{label, url}`, optional), `draft` (optional), `custom_template` (optional; name of a template in `src/newsroom/` that replaces the Markdown body). Permalink `/investigations/<fileSlug>/`.
- `east-palatka.md` sets `custom_template: east-palatka.njk`, the article's real metadata (case number `0003`, location East Palatka FL, status Active, date 2026-04-29), and no body. `east-palatka.njk` holds the current article markup from `sites/newsroom/east-palatka-data-center.html`, text unchanged. Built at `/investigations/east-palatka/`.
- Commentary front matter: `title`, `date`, `summary`, `draft`; Markdown body. Permalink `/commentary/<fileSlug>/`. Every commentary page and card shows the label "Commentary".
- Episode front matter: `title`, `episode` (number), `date`, `url`, `draft`; body is show notes. Permalink `/media/episodes/<fileSlug>/`. Player from `embedFor(url)`; `null` gives a "Listen" link to `url` when `url` starts with `https://`, otherwise no link.
- Collections `investigations`, `commentary`, `episodes`, newest first, drafts excluded.
- Case file cards on home and investigations index come from the `investigations` collection.
- `stand.json`: `{ "values": [{title, text}], "positions": [{title, text}] }`. `standards.json`: `{ "sections": [{heading, body}] }`; the layout inserts the firewall sentence (Global Constraints) in its own section after the CMS sections.
- Nav adds "Commentary". Media page lists episodes or "Coming soon".
- Checker: add required pages (`index`, `investigations/`, `investigations/east-palatka/`, `commentary/`, `media/`, `stand/`, `standards/`); new rule `draft-leak`: no built file under `dist/` contains the text `DRAFT-FIXTURE`.

- [ ] **Step 1: Add required pages; run `npm run check`**, expect `missing-page`.
- [ ] **Step 2: Add temporary fixtures** (not committed): a draft investigation titled `DRAFT-FIXTURE`, a published investigation with no `updated`, `tags`, or `sources`, a draft episode titled `DRAFT-FIXTURE`, a published episode with url `https://example.com/ep`. Run `npm run check`: expect failures until templates exist.
- [ ] **Step 3: Build the newsroom** from `sites/newsroom/`, copy verbatim into data files.
- [ ] **Step 4: Run `npm run check` with fixtures present**: no `draft-leak`, no `empty-value`; the example.com episode shows a "Listen" link and no iframe. Remove fixtures, run again: ALL CHECKS PASSED for the newsroom.
- [ ] **Step 5: Chart check.** The three East Palatka canvases draw when Chart.js is served locally (as the Task 5 implementer did in the previous plan); record the method in the report.
- [ ] **Step 6: Commit** `Convert newsroom to Eleventy with investigations, commentary, and episodes`.

### Task 5: Cloudflare Worker

**Files:** Create `worker.js`, `wrangler.jsonc`, `tests/worker.test.mjs`.

**Interfaces:**
- `worker.js` default export `{ fetch(request, env) }`. `env.ASSETS.fetch(Request)` serves `dist/`. `env.GITHUB_CLIENT_ID`, `env.GITHUB_CLIENT_SECRET`.
- Exported for tests: `siteForHost(host: string, config) -> "hq"|"technologies"|"strategies"|"newsroom"|null` and `legacyRedirect(pathname: string, config) -> string|null`.
- Routing: host to site via `config.sites.<site>.hosts`, `*.workers.dev` to `hq`, else 404. Request path `p` on site `s` is served from `/<s>/p`. On HQ hosts only: `/_preview/<site>/...` serves `/<site>/...` with header `X-Robots-Tag: noindex`; `/admin/` serves `/hq/admin/`; `/api/auth` and `/api/auth/callback` run the OAuth flow.
- OAuth: `/api/auth` redirects 302 to `https://github.com/login/oauth/authorize` with `client_id`, `scope=repo`, random `state`, and sets an `HttpOnly; Secure; SameSite=Lax; Path=/api/auth; Max-Age=600` state cookie. `/api/auth/callback` checks `code` and `state` against the cookie, exchanges the code, and returns the Decap handshake page that posts `authorization:github:success:{"token":...,"provider":"github"}` to `window.opener` on the opener's origin. Error responses never include the token, client secret, or GitHub's raw error body.
- Legacy redirects (301), on HQ hosts: `/index.html` to `/`; `/about.html` to `/about/`; `/technologies.html` to the technologies URL; `/investigations.html` to newsroom `investigations/`; `/east-palatka-data-center.html` to newsroom `investigations/east-palatka/`; `/media.html` to newsroom `media/`. "Newsroom URL" is `config.sites.newsroom.url` or `/_preview/newsroom` when empty.
- Headers on every response: `X-Content-Type-Options: nosniff`, `Referrer-Policy: strict-origin-when-cross-origin`, `X-Frame-Options: DENY`, `Permissions-Policy: camera=(), microphone=(), geolocation=()`, and a CSP: `default-src 'self'`; `style-src 'self' https://fonts.googleapis.com 'unsafe-inline'`; `font-src https://fonts.gstatic.com`; `img-src 'self' data: blob:`; `script-src 'self' https://cdn.jsdelivr.net 'unsafe-inline'` (newsroom chart config is inline); `frame-src https://open.spotify.com https://www.youtube-nocookie.com https://embed.podcasts.apple.com https://www.buzzsprout.com`. Admin paths use their own CSP: `script-src 'self' 'unsafe-inline' 'unsafe-eval' https://unpkg.com`, `img-src 'self' data: blob: https:`, `connect-src 'self' https://api.github.com https://github.com blob:` (Decap needs eval, and reads media through blob URLs).
- `wrangler.jsonc`: `name: "lucidera-sites"`, `main: "worker.js"`, compatibility date `2026-11-15`, `assets: { directory: "dist", binding: "ASSETS", run_worker_first: true }`. Build command for Workers Builds documented in README: `npm ci && npm run build`.

- [ ] **Step 1: Write `tests/worker.test.mjs`** (stub `env.ASSETS.fetch` to echo the requested path; stub global `fetch` for the GitHub token call):
  - `siteForHost('lucideragroup.com', cfg)` is `'hq'`; `siteForHost('lucidera-sites.someone.workers.dev', cfg)` is `'hq'`; `siteForHost('evil.example', cfg)` is `null`.
  - Request to `https://evil.example/` returns 404.
  - `https://lucideragroup.com/about/` asks ASSETS for `/hq/about/`.
  - `https://lucideragroup.com/_preview/newsroom/media/` asks for `/newsroom/media/` and has `X-Robots-Tag: noindex`.
  - With a config where newsroom has host `news.test`: `https://news.test/admin/` and `https://news.test/api/auth` do not reach admin or OAuth (404); `https://news.test/_preview/hq/` is 404.
  - `legacyRedirect('/east-palatka-data-center.html', cfg)` is `'/_preview/newsroom/investigations/east-palatka/'` when newsroom url is empty, and `'https://news.test/investigations/east-palatka/'` when set.
  - `/api/auth` returns 302 to `github.com/login/oauth/authorize` with `scope=repo` and a `Set-Cookie` containing `HttpOnly`.
  - `/api/auth/callback` without `code` returns 400; with mismatched state returns 400; with a token-exchange response lacking `access_token` returns 400 and the body does not contain the stubbed secret or the raw GitHub response.
  - Every response includes `Content-Security-Policy` and `X-Content-Type-Options: nosniff`; an `/admin/` response's CSP contains `https://unpkg.com`, a non-admin one does not.
- [ ] **Step 2: Run, expect failure** (`worker.js` missing).
- [ ] **Step 3: Implement `worker.js` and `wrangler.jsonc`.** `worker.js` imports `sites.config.json` with a JSON import attribute.
- [ ] **Step 4: Run `node --test tests/`**: all pass. Run `npx wrangler deploy --dry-run --outdir /tmp/wr` after `npm run build`: bundles without error.
- [ ] **Step 5: Commit** `Add Worker for hostname routing, OAuth, redirects, and headers`.

### Task 6: Decap CMS admin

**Files:** Create `src/admin/admin.11tydata.js` (permalinks into `/hq/admin/`), `src/admin/index.njk`, `src/admin/config.yml.njk`, `src/admin/resize-uploads.js`.

**Interfaces:**
- `dist/hq/admin/index.html` loads `resize-uploads.js` then `https://unpkg.com/decap-cms@3.18.0/dist/decap-cms.js`; `noindex` meta; title "Lucid Era Admin".
- `dist/hq/admin/config.yml`: `backend: {name: github, repo: <config.cms.repo>, branch: <config.cms.branch>, auth_endpoint: api/auth}` plus `base_url` only when `config.cms.baseUrl` is non-empty. `media_folder: content/hq/uploads` default; each collection sets its own `media_folder` and `public_folder` for its site.
- Collections, grouped by label prefix so the sidebar reads by company: "Headquarters: Home", "Headquarters: About"; "Technologies: Pages", "Technologies: Services"; "Strategies: Pages", "Strategies: Services", "Strategies: Research"; "Newsroom: Investigations", "Newsroom: Commentary", "Newsroom: Episodes", "Newsroom: What We Stand For", "Newsroom: Standards", "Newsroom: Home and Media text". Folder collections match Task 3 and 4 front matter exactly (field names, required flags, `type` and `status` as select widgets, `draft` boolean default false, `sources` as list of label and url, `pdf` as file widget). The East Palatka entry is editable for metadata only: its collection hides the body field when `custom_template` is set (use a separate `custom_template` hidden field and `body` not required). File collections match each `content/<site>/data/*.json` shape.
- `resize-uploads.js`: before Decap receives a selected image over 400 KB, downscale to 1600 px on the longest side at JPEG quality 0.82, honoring EXIF orientation; on any failure pass the original file through.

- [ ] **Step 1: Checker additions:** required page `admin/` for hq; new rule `cms-fields`: for every Decap folder collection in the built `config.yml`, each field `name` exists in the matching front matter of at least one entry or in the documented field list in this task (keep the list in the checker). Add a test. Run, expect failure.
- [ ] **Step 2: Implement the admin files.**
- [ ] **Step 3: Run `npm run check`**: passes. Load `dist/hq/admin/index.html` through the Task 7 server in Playwright with unpkg reachable or not: the page loads without JavaScript errors from our own script; record whether Decap itself loaded (sandbox may block unpkg).
- [ ] **Step 4: Commit** `Add Decap CMS admin and content collections`.

### Task 7: Screenshot server, comment cleanup, legacy removal, README

**Files:** Modify `tools/screenshot.js`, every tracked source file for comments; delete `sites/`, `design/`, root legacy pages and `assets/`; rewrite `README.md`.

**Interfaces:**
- `tools/screenshot.js`: builds nothing; serves `dist/` with Node's `http` (directory index to `index.html`) and visits every built page twice: at `/` (site root, one server per site) and under `/_preview/<site>/`. Prints `OVERFLOW <url> <width>` and `BROKEN <url> <asset>` for any failed same-origin request. Exit 1 on either.

- [ ] **Step 1: Update `tools/screenshot.js`** and run `npm run build && node tools/screenshot.js`: no OVERFLOW or BROKEN lines.
- [ ] **Step 2: Comment cleanup** across `src/`, `content/` data loaders, `eleventy.config.js`, `worker.js`, `tools/`, `tests/`, CSS. Apply the Global Constraints comment standard. Module docstrings in Python tools reduce to one usage line.
- [ ] **Step 3: Delete legacy:** `sites/`, `design/`, root `index.html`, `about.html`, `media.html`, `investigations.html`, `technologies.html`, `east-palatka-data-center.html`, root `assets/`. Run `npm test && npm run check`: all pass.
- [ ] **Step 4: README** with: what lives where; local commands (`npm ci`, `npm run build`, `npm test`, `npm run check`, `npx @11ty/eleventy --serve` for preview); adding content through `/admin/`; the GitHub OAuth App setup (homepage URL, callback `https://<worker host>/api/auth/callback`) and `npx wrangler secret put GITHUB_CLIENT_ID` / `GITHUB_CLIENT_SECRET`; creating the `lucidera-sites` Worker in Workers Builds with production branch `claude/keen-bell-emsl7a`, build command `npm ci && npm run build`, deploy command `npx wrangler deploy`; editing `sites.config.json` when domains arrive; the cutover checklist from the spec's Rollout section, starting with checking which branch the old Worker deploys from. Plain prose, no dashes, comments in code samples only where needed.
- [ ] **Step 5: Final run** `npm test && npm run check && node tools/screenshot.js`: all pass.
- [ ] **Step 6: Commit** `Remove legacy pages, clean comments, document setup and cutover`.
