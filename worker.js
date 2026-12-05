import config from './sites.config.json' with { type: 'json' };

const STATE_COOKIE = 'decap_oauth_state';
const STATE_MAX_AGE = 600;

const BASE_HEADERS = {
  'X-Content-Type-Options': 'nosniff',
  'Referrer-Policy': 'strict-origin-when-cross-origin',
  'X-Frame-Options': 'DENY',
  'Permissions-Policy': 'camera=(), microphone=(), geolocation=()',
};

const LOCKDOWN = ["base-uri 'self'", "form-action 'self'", "frame-ancestors 'none'", "object-src 'none'"];

function siteCsp(script, frame) {
  return [
    "default-src 'self'",
    "style-src 'self' https://fonts.googleapis.com 'unsafe-inline'",
    'font-src https://fonts.gstatic.com',
    "img-src 'self' data: blob:",
    `script-src ${script}`,
    `frame-src ${frame}`,
    ...LOCKDOWN,
  ].join('; ');
}

const CSP_SITE = siteCsp("'self'", "'none'");

const CSP_NEWSROOM = siteCsp("'self' https://cdn.jsdelivr.net 'unsafe-inline'", "'none'");

const CSP_MEDIA = siteCsp(
  "'self'",
  'https://open.spotify.com https://www.youtube-nocookie.com https://embed.podcasts.apple.com https://www.buzzsprout.com',
);

function cspFor(site) {
  if (site === 'newsroom') return CSP_NEWSROOM;
  if (site === 'media') return CSP_MEDIA;
  return CSP_SITE;
}

const CSP_ADMIN = [
  "default-src 'self'",
  "style-src 'self' https://fonts.googleapis.com 'unsafe-inline'",
  'font-src https://fonts.gstatic.com',
  "img-src 'self' data: blob: https:",
  "script-src 'self' 'unsafe-inline' 'unsafe-eval' https://unpkg.com",
  "connect-src 'self' https://api.github.com https://github.com blob:",
  ...LOCKDOWN,
].join('; ');

const LEGACY = {
  '/index.html': [null, ''],
  '/about.html': [null, 'about/'],
  '/technologies.html': ['technologies', ''],
  '/investigations.html': ['newsroom', 'investigations/'],
  '/east-palatka-data-center.html': ['newsroom', 'investigations/east-palatka/'],
  '/media.html': ['media', ''],
};

function normalizeHost(host) {
  return String(host || '').toLowerCase().replace(/\.$/, '');
}

function isTestHost(host) {
  return normalizeHost(host).endsWith('.workers.dev');
}

export function siteForHost(host, cfg) {
  const name = normalizeHost(host);
  for (const [site, entry] of Object.entries(cfg.sites)) {
    if (entry.hosts.some((h) => h.toLowerCase() === name)) return site;
  }
  return isTestHost(name) ? 'hq' : null;
}

function siteBase(site, cfg) {
  const url = cfg.sites[site].url;
  return url ? url.replace(/\/+$/, '') + '/' : `/_preview/${site}/`;
}

export function legacyRedirect(pathname, cfg) {
  const hit = LEGACY[pathname];
  if (!hit) return null;
  const [site, rest] = hit;
  return (site ? siteBase(site, cfg) : '/') + rest;
}

function under(pathname, prefix) {
  return pathname === prefix || pathname.startsWith(prefix + '/');
}

function text(body, status, headers = {}) {
  return new Response(body, { status, headers: { 'Content-Type': 'text/plain; charset=utf-8', ...headers } });
}

function notFound() {
  return text('Not found', 404);
}

async function serveAsset(request, env, url, site, path, mount) {
  const target = new URL(`/${site}${path}${url.search}`, url.origin);
  const res = await env.ASSETS.fetch(new Request(target, request));
  const location = res.headers.get('Location');
  if (!location) return res;
  let dest;
  try {
    dest = new URL(location, target);
  } catch {
    return text('Bad gateway.', 502);
  }
  if (dest.origin !== target.origin) return text('Bad gateway.', 502);
  const prefix = `/${site}`;
  const publicPath = under(dest.pathname, prefix) ? mount + dest.pathname.slice(prefix.length) : dest.pathname;
  const headers = new Headers(res.headers);
  headers.set('Location', (publicPath.replace(/^\/+/, '/') || '/') + dest.search);
  return new Response(res.body, { status: res.status, statusText: res.statusText, headers });
}

function stateCookie(value, maxAge) {
  return `${STATE_COOKIE}=${value}; HttpOnly; Secure; SameSite=Lax; Path=/api/auth; Max-Age=${maxAge}`;
}

function readStateCookie(request) {
  const header = request.headers.get('Cookie') || '';
  for (const part of header.split(';')) {
    const [name, ...rest] = part.trim().split('=');
    if (name === STATE_COOKIE) return rest.join('=');
  }
  return null;
}

function randomHex(bytes) {
  const buf = crypto.getRandomValues(new Uint8Array(bytes));
  return Array.from(buf, (b) => b.toString(16).padStart(2, '0')).join('');
}

function startAuth(env) {
  const state = randomHex(16);
  const params = new URLSearchParams({ client_id: env.GITHUB_CLIENT_ID, scope: 'repo', state });
  return new Response(null, {
    status: 302,
    headers: {
      Location: `https://github.com/login/oauth/authorize?${params}`,
      'Set-Cookie': stateCookie(state, STATE_MAX_AGE),
      'Cache-Control': 'no-store',
    },
  });
}

async function exchangeCode(env, code) {
  const res = await fetch('https://github.com/login/oauth/access_token', {
    method: 'POST',
    headers: { Accept: 'application/json', 'Content-Type': 'application/json', 'User-Agent': 'lucidera-sites' },
    body: JSON.stringify({ client_id: env.GITHUB_CLIENT_ID, client_secret: env.GITHUB_CLIENT_SECRET, code }),
  });
  const data = await res.json();
  return typeof data.access_token === 'string' && data.access_token ? data.access_token : null;
}

function handshakePage(token, url, cfg) {
  const nonce = randomHex(16);
  // Only this origin and the HQ hosts; a wildcard *.workers.dev would let any Worker page receive the token.
  const origins = [url.origin, ...cfg.sites.hq.hosts.map((h) => `https://${h}`)];
  const json = (value) => JSON.stringify(value).replace(/</g, '\\u003c');
  const html = `<!doctype html>
<html lang="en">
<head><meta charset="utf-8"><title>Signing in</title></head>
<body>
<p id="status">Finishing sign-in.</p>
<script nonce="${nonce}">
(function () {
  var payload = ${json({ token, provider: 'github' })};
  var allowed = ${json(origins)};
  var status = document.getElementById('status');
  if (!window.opener) {
    status.textContent = 'This window lost track of the editor. Close it and sign in again.';
    return;
  }
  function receive(e) {
    if (e.source !== window.opener || e.data !== 'authorizing:github' || allowed.indexOf(e.origin) === -1) return;
    window.removeEventListener('message', receive, false);
    window.opener.postMessage('authorization:github:success:' + JSON.stringify(payload), e.origin);
    status.textContent = 'Signed in. You can close this window.';
    window.close();
  }
  window.addEventListener('message', receive, false);
  window.opener.postMessage('authorizing:github', '*');
})();
</script>
</body>
</html>
`;
  const csp = `default-src 'none'; script-src 'nonce-${nonce}'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'; object-src 'none'`;
  const response = new Response(html, {
    status: 200,
    headers: { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store', 'Set-Cookie': stateCookie('', 0) },
  });
  return { response, csp };
}

async function handleAuth(request, env, url, cfg) {
  if (request.method !== 'GET') return { response: text('Method not allowed', 405) };
  if (!env.GITHUB_CLIENT_ID || !env.GITHUB_CLIENT_SECRET) return { response: text('Sign-in is not configured.', 500) };
  if (url.pathname === '/api/auth') return { response: startAuth(env) };

  const fail = (status, message) => ({
    response: text(message, status, { 'Set-Cookie': stateCookie('', 0), 'Cache-Control': 'no-store' }),
  });
  if (url.searchParams.has('error')) return fail(400, 'Sign-in was cancelled.');
  const code = url.searchParams.get('code');
  const state = url.searchParams.get('state');
  const expected = readStateCookie(request);
  if (!code) return fail(400, 'Missing authorization code.');
  if (!state || !expected || state !== expected) return fail(400, 'Sign-in expired or did not match. Please try again.');

  let token;
  try {
    token = await exchangeCode(env, code);
  } catch {
    return fail(502, 'Could not reach GitHub. Please try again.');
  }
  if (!token) return fail(400, 'GitHub did not accept the sign-in. Please try again.');
  return handshakePage(token, url, cfg);
}

async function route(request, env, url, cfg) {
  const site = siteForHost(url.hostname, cfg);
  if (!site) return { response: notFound() };
  const path = url.pathname;
  if (path.includes('//') || /%5c|%2f/i.test(path)) return { response: notFound() };

  if (site !== 'hq') {
    if (under(path, '/admin') || under(path, '/api/auth') || under(path, '/_preview')) return { response: notFound() };
    return { response: await serveAsset(request, env, url, site, path, ''), csp: cspFor(site) };
  }

  if (path === '/api/auth' || path === '/api/auth/callback') return handleAuth(request, env, url, cfg);

  const legacy = legacyRedirect(path, cfg);
  if (legacy) return { response: new Response(null, { status: 301, headers: { Location: legacy } }) };

  const preview = path.match(/^\/_preview\/([^/]+)(\/.*)?$/);
  if (preview) {
    const [, target, rest = ''] = preview;
    if (target === 'hq' || !Object.hasOwn(cfg.sites, target)) return { response: notFound() };
    const response = await serveAsset(request, env, url, target, rest, `/_preview/${target}`);
    return { response, noindex: true, csp: cspFor(target) };
  }

  const csp = under(path, '/admin') ? CSP_ADMIN : CSP_SITE;
  return { response: await serveAsset(request, env, url, 'hq', path, ''), csp };
}

export async function handleRequest(request, env, cfg = config) {
  const url = new URL(request.url);
  const { response, csp = CSP_SITE, noindex = false } = await route(request, env, url, cfg);
  const headers = new Headers(response.headers);
  for (const [name, value] of Object.entries(BASE_HEADERS)) headers.set(name, value);
  headers.set('Content-Security-Policy', csp);
  if (noindex || isTestHost(url.hostname)) headers.set('X-Robots-Tag', 'noindex');
  return new Response(response.body, { status: response.status, statusText: response.statusText, headers });
}

export default {
  fetch(request, env) {
    return handleRequest(request, env);
  },
};
