# Lucid Era Group websites

This repository builds five websites with Eleventy and serves them from one Cloudflare Worker:

- Lucid Era Group headquarters (`hq`), at lucideragroup.com
- Lucid Era Technologies (`technologies`)
- Lucid Era Strategies (`strategies`)
- Lucid Era Newsroom (`newsroom`)
- Lucid Era Media, the podcast and YouTube channel (`media`)

Content is edited in a Decap CMS editor at `/admin/` on the headquarters site. Saving in the editor commits to this repository, and Cloudflare rebuilds and deploys the Worker.

## What lives where

- `src/` holds the templates. Each site has its own folder (`src/hq/`, `src/technologies/`, `src/strategies/`, `src/newsroom/`, `src/media/`) with its layout in `_layouts/`, its pages, and its own `assets/css/site.css`. `src/_shared/` holds the shared stylesheet, the logos, and the page head partial. `src/_lib/lib.js` holds the template filters.
- `content/` holds everything the editor changes: page text and service lists as JSON in `content/<site>/data/`, newsroom investigations and commentary, Media podcast episodes and videos, Strategies research entries, and uploaded files in `content/<site>/uploads/`.
- `src/admin/` builds the editor at `/admin/`: the page, the Decap configuration generated from `sites.config.json`, and the script that shrinks images before upload.
- `worker.js` and `wrangler.jsonc` define the Worker. It picks the site by hostname, serves the built files, handles the GitHub sign-in for the editor at `/api/auth`, sets security headers, and redirects old URLs.
- `sites.config.json` lists each site's hostnames and public URL, and the repository and branch the editor saves to.
- `tools/` holds `check_sites.py` (checks the built sites), its tests, and `screenshot.js` (screenshots every page and reports layout overflow and broken files).
- `tests/` holds the Node tests for the template filters and the Worker.
- `docs/` holds the design and planning records.

The build writes each site to `dist/<site>/`. The headquarters site also serves the other sites under `/_preview/<site>/` until each one has its own domain.

## Local commands

Node 22.12 or later and Python 3 are required. `.node-version` pins the build to Node 22, which Cloudflare's build image reads; wrangler 4.170.0 does not run on older Node.

- `npm ci` installs the exact dependency versions.
- `npm run build` builds all four sites into `dist/`.
- `npm run build:preview` builds a static copy into `dist-preview/` whose links end in `index.html`, for hosts that do not resolve directory URLs.
- `npm test` runs the Node tests and the checker's tests.
- `npm run check` builds, then checks links, metadata, wording, and comments.
- `npx @11ty/eleventy --serve` builds and serves `dist/` at `http://localhost:8080`, rebuilding on save.

With `--serve`, open `http://localhost:8080/hq/`, `/technologies/`, `/strategies/`, `/newsroom/`, or `/media/`. Links inside a site work there; the headquarters cards point at `/_preview/` paths that only the Worker serves.

To screenshot every page at desktop and phone width, run `npm run build` and then `node tools/screenshot.js`. It needs Playwright installed where Node can find it, writes images to the system temp folder (set `SHOT_DIR` to change that), and prints `OVERFLOW` or `BROKEN` lines for any problem.

## Editing content

Open `/admin/` on the headquarters host and sign in with GitHub. One GitHub login covers all four sites; the account needs write access to the repository.

The collections are grouped by site:

- Headquarters: Pages
- Technologies: Pages, and Technologies: Services
- Strategies: Pages, Strategies: Services, and Strategies: Research
- Newsroom: Investigations and Newsroom: Commentary
- Newsroom: Page text, Newsroom: What We Stand For, and Newsroom: Standards
- Media: Podcast episodes, Media: Videos, and Media: Page text

The Pages and text collections, and both Services collections, edit the fixed text of each page: headings, introductions, service lists, and the page title and search description. Strategies: Research holds research entries, each with an optional PDF. Newsroom: Investigations and Commentary hold the newsroom's articles. Media: Podcast episodes and Media: Videos hold the podcast and YouTube entries. A link to Spotify, YouTube, Apple Podcasts, or Buzzsprout shows as an embedded player; any other link shows as a plain Listen or Watch button. The Media page text holds the optional show and channel links, which add a button to the Podcast and Videos pages once filled in.

Entries marked Draft are saved to the repository but never published or listed. Untick Draft and save again to publish.

Images over 400 KB chosen through the upload button are shrunk to at most 1600 pixels on the longest side before upload. JPEG and WebP files become JPEG; PNG files stay PNG so transparency is kept. Images dragged and dropped into the editor are uploaded as they are, so use the upload button for large photos.

Each save is a commit. The site updates once Cloudflare finishes the next build, usually within a few minutes.

## One-time setup

Do these steps in order. The OAuth App needs the Worker's address, and the Worker needs the OAuth App's keys.

### 1. Create the Worker

In the Cloudflare dashboard, create a Worker by importing a Git repository (Workers Builds), and set:

- Worker name: `lucidera-sites` (it must match `name` in `wrangler.jsonc`)
- Repository: `ebone89/lucideragroup-website`
- Production branch: `main`
- Build command: `npm ci && npm run build`
- Deploy command: `npx wrangler deploy`

When the first build finishes, note the Worker's address, `lucidera-sites.<account>.workers.dev`. This is `<worker host>` below. Any `*.workers.dev` host is treated as the headquarters site and is marked noindex, so `https://<worker host>/` and `https://<worker host>/_preview/newsroom/` work for testing. The editor at `/admin/` loads but cannot sign in until step 3 is done.

### 2. Create the GitHub OAuth App

In GitHub, open Settings, Developer settings, OAuth Apps, and create a new OAuth App:

- Homepage URL: `https://<worker host>`
- Authorization callback URL: `https://<worker host>/api/auth/callback`

The callback must be on the same host that serves `/api/auth`, because the sign-in check uses a cookie set on that host. Generate a client secret and keep the page open for the next step.

### 3. Add the keys to the Worker

In the Cloudflare dashboard, open the `lucidera-sites` Worker, then Settings, Variables and Secrets, and add two entries with type Secret:

- `GITHUB_CLIENT_ID`: the OAuth App's client ID
- `GITHUB_CLIENT_SECRET`: the client secret

Alternatively, from a checkout of this repository after `npm ci`, run `npx wrangler login` and then:

```bash
npx wrangler secret put GITHUB_CLIENT_ID
npx wrangler secret put GITHUB_CLIENT_SECRET
```

The keys are never written to a file in this repository.

### 4. Deploy and sign in

Redeploy the Worker, or push a commit to trigger a build, so it picks up the secrets. Then open `https://<worker host>/admin/` and sign in with GitHub. Keep the browser's developer console open during the first sign-in and check it for errors; a sign-in window that stays open or a blocked request shows up there first.

## sites.config.json

When a site gets its own domain, add every hostname it answers on to that site's `hosts` (for example both `example.com` and `www.example.com`), set its `url` to the public address such as `https://example.com`, and commit. Then add the same hostnames as custom domains on the Worker in Cloudflare. A site with an empty `url` is reached through `/_preview/<site>/` on the headquarters host, and the headquarters cards link there.

Until the newsroom has its own domain, its pages are served from `/_preview/newsroom/` and marked noindex, so they will not appear in search results. The same is true of Technologies, Strategies, and Media. Add each site's domain to `sites.config.json` at cutover, or as soon as the domain is ready, so its pages can be indexed.

`cms.branch` is the branch the editor saves to; it must be the Worker's production branch. `cms.baseUrl` stays empty so the editor signs in through `/api/auth` on its own host. Set it only if the editor must sign in through a different host.

## Cutover to lucideragroup.com

lucideragroup.com is currently served by an older Worker. Nothing here changes it until these steps are done, in order:

1. In the Cloudflare dashboard, check which branch the current live Worker deploys from. If it is `main`, pause its builds or disconnect its Git connection before merging, so the merge does not redeploy the live site from the new code. It keeps serving its last deployment.
2. Merge `claude/keen-bell-emsl7a` into `main`.
3. In the `lucidera-sites` Worker's build settings, change the production branch to `main`. In `sites.config.json`, change `cms.branch` to `main` and commit that to `main`.
4. Remove lucideragroup.com and www.lucideragroup.com from the old Worker and add them as custom domains on `lucidera-sites`.
5. In the GitHub OAuth App, change the homepage URL to `https://lucideragroup.com` and the callback URL to `https://lucideragroup.com/api/auth/callback`. Sign in at `https://lucideragroup.com/admin/` to confirm.
6. Add the newsroom's domain, and the Technologies, Strategies, and Media domains once they exist, to `sites.config.json` as described above, and add them as custom domains on `lucidera-sites`. Until then those sites stay under `/_preview/` and out of search results.
7. Disconnect the old Worker from the repository, or delete it.

## Old links

On the headquarters host, the Worker permanently redirects the old page addresses:

- `/index.html` to the headquarters home page
- `/about.html` to `/about/`
- `/technologies.html` to the Technologies home page
- `/investigations.html` to the newsroom investigations page
- `/east-palatka-data-center.html` to the East Palatka investigation
- `/media.html` to the Lucid Era Media home page

Redirects to a branch site go to its `url` from `sites.config.json`, or to its `/_preview/<site>/` path until it has one.
