import { test, beforeEach, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import worker, { siteForHost, legacyRedirect, handleRequest } from '../worker.js';
import config from '../sites.config.json' with { type: 'json' };

const SECRET = 'stub-secret-value-1234';
const CLIENT_ID = 'stub-client-id';

const newsCfg = structuredClone(config);
newsCfg.sites.newsroom.hosts = ['news.test'];
newsCfg.sites.newsroom.url = 'https://news.test';

const allCfg = structuredClone(config);
for (const site of ['technologies', 'strategies', 'newsroom', 'media']) {
  allCfg.sites[site].hosts = [`${site}.test`];
  allCfg.sites[site].url = `https://${site}.test`;
}

function makeEnv(assetResponder) {
  const seen = [];
  return {
    seen,
    GITHUB_CLIENT_ID: CLIENT_ID,
    GITHUB_CLIENT_SECRET: SECRET,
    ASSETS: {
      async fetch(req) {
        const path = new URL(req.url).pathname;
        seen.push(path);
        if (assetResponder) return assetResponder(path);
        return new Response(path, { status: 200, headers: { 'Content-Type': 'text/plain' } });
      },
    },
  };
}

function get(url, env, init = {}, cfg) {
  const req = new Request(url, init);
  return cfg ? handleRequest(req, env, cfg) : worker.fetch(req, env);
}

const realFetch = globalThis.fetch;
let githubCalls;
function stubGitHub(body, status = 200) {
  githubCalls = [];
  globalThis.fetch = async (url, init) => {
    githubCalls.push({ url: String(url), init });
    return new Response(typeof body === 'string' ? body : JSON.stringify(body), {
      status,
      headers: { 'Content-Type': 'application/json' },
    });
  };
}

beforeEach(() => { githubCalls = []; });
afterEach(() => { globalThis.fetch = realFetch; });

test('siteForHost maps configured hosts, workers.dev, and unknown hosts', () => {
  assert.equal(siteForHost('lucideragroup.com', config), 'hq');
  assert.equal(siteForHost('www.lucideragroup.com', config), 'hq');
  assert.equal(siteForHost('LucideraGroup.com', config), 'hq');
  assert.equal(siteForHost('lucidera-sites.someone.workers.dev', config), 'hq');
  assert.equal(siteForHost('evil.example', config), null);
  assert.equal(siteForHost('workers.dev.evil.example', config), null);
  assert.equal(siteForHost('news.test', newsCfg), 'newsroom');
});

test('unknown host returns 404 without touching assets', async () => {
  const env = makeEnv();
  const res = await get('https://evil.example/', env);
  assert.equal(res.status, 404);
  assert.deepEqual(env.seen, []);
});

test('HQ path is served from the hq folder', async () => {
  const env = makeEnv();
  const res = await get('https://lucideragroup.com/about/', env);
  assert.equal(res.status, 200);
  assert.deepEqual(env.seen, ['/hq/about/']);
});

test('HQ host never serves another site folder by its bare path', async () => {
  const env = makeEnv();
  await get('https://lucideragroup.com/technologies/', env);
  assert.deepEqual(env.seen, ['/hq/technologies/']);
});

test('preview path maps to the named site and is marked noindex', async () => {
  const env = makeEnv();
  const res = await get('https://lucideragroup.com/_preview/media/podcast/', env);
  assert.deepEqual(env.seen, ['/media/podcast/']);
  assert.equal(res.headers.get('X-Robots-Tag'), 'noindex');
});

test('preview of an unknown site is 404', async () => {
  const env = makeEnv();
  const res = await get('https://lucideragroup.com/_preview/nope/', env);
  assert.equal(res.status, 404);
  assert.deepEqual(env.seen, []);
});

test('non-preview responses carry no noindex header', async () => {
  const env = makeEnv();
  const res = await get('https://lucideragroup.com/', env);
  assert.equal(res.headers.get('X-Robots-Tag'), null);
});

test('branch host serves its own folder', async () => {
  const env = makeEnv();
  await get('https://news.test/investigations/', env, {}, newsCfg);
  assert.deepEqual(env.seen, ['/newsroom/investigations/']);
});

test('branch host cannot reach admin, OAuth, or previews', async () => {
  for (const path of ['/admin/', '/admin', '/admin/config.yml', '/api/auth', '/api/auth/callback?code=x&state=y', '/_preview/hq/']) {
    const env = makeEnv();
    stubGitHub({ access_token: 'should-not-be-used' });
    const res = await get('https://news.test' + path, env, {}, newsCfg);
    assert.equal(res.status, 404, path);
    assert.deepEqual(env.seen, [], path);
    assert.equal(githubCalls.length, 0, path);
  }
});

test('asset directory redirects keep the public prefix', async () => {
  const responder = (path) => new Response(null, { status: 307, headers: { Location: path + '/' } });
  let env = makeEnv(responder);
  let res = await get('https://lucideragroup.com/about', env);
  assert.equal(res.status, 307);
  assert.equal(res.headers.get('Location'), '/about/');

  env = makeEnv(responder);
  res = await get('https://lucideragroup.com/_preview/newsroom/media', env);
  assert.equal(res.headers.get('Location'), '/_preview/newsroom/media/');
});

test('legacyRedirect targets', () => {
  assert.equal(legacyRedirect('/east-palatka-data-center.html', config), '/_preview/newsroom/investigations/east-palatka/');
  assert.equal(legacyRedirect('/east-palatka-data-center.html', newsCfg), 'https://news.test/investigations/east-palatka/');
  assert.equal(legacyRedirect('/index.html', config), '/');
  assert.equal(legacyRedirect('/about.html', config), '/about/');
  assert.equal(legacyRedirect('/technologies.html', config), '/_preview/technologies/');
  assert.equal(legacyRedirect('/investigations.html', config), '/_preview/newsroom/investigations/');
  assert.equal(legacyRedirect('/media.html', config), '/_preview/media/');
  assert.equal(legacyRedirect('/media.html', allCfg), 'https://media.test/');
  assert.equal(legacyRedirect('/about/', config), null);
});

test('legacy paths on HQ return 301', async () => {
  const env = makeEnv();
  const res = await get('https://lucideragroup.com/media.html', env);
  assert.equal(res.status, 301);
  assert.equal(res.headers.get('Location'), '/_preview/media/');
  assert.deepEqual(env.seen, []);
});

test('legacy paths are not redirected on branch hosts', async () => {
  const env = makeEnv();
  const res = await get('https://news.test/media.html', env, {}, newsCfg);
  assert.notEqual(res.status, 301);
  assert.deepEqual(env.seen, ['/newsroom/media.html']);
});

test('/admin/ on HQ is served from hq/admin with the admin CSP', async () => {
  const env = makeEnv();
  const res = await get('https://lucideragroup.com/admin/', env);
  assert.deepEqual(env.seen, ['/hq/admin/']);
  const csp = res.headers.get('Content-Security-Policy');
  assert.match(csp, /https:\/\/unpkg\.com/);
  assert.match(csp, /'unsafe-eval'/);
  assert.match(csp, /connect-src 'self' https:\/\/api\.github\.com https:\/\/github\.com blob:/);
});

test('non-admin CSP omits unpkg and eval', async () => {
  const env = makeEnv();
  const res = await get('https://lucideragroup.com/about/', env);
  const csp = res.headers.get('Content-Security-Policy');
  assert.doesNotMatch(csp, /unpkg/);
  assert.doesNotMatch(csp, /unsafe-eval/);
  assert.match(csp, /frame-ancestors 'none'/);
});

const PODCAST_HOSTS = /frame-src https:\/\/open\.spotify\.com https:\/\/www\.youtube-nocookie\.com https:\/\/embed\.podcasts\.apple\.com https:\/\/www\.buzzsprout\.com/;

test('HQ, Technologies, and Strategies CSP allow only same-origin scripts and no frames', async () => {
  for (const url of ['https://lucideragroup.com/about/', 'https://technologies.test/services/',
    'https://strategies.test/research/', 'https://lucideragroup.com/_preview/technologies/',
    'https://lucideragroup.com/_preview/strategies/']) {
    const res = await get(url, makeEnv(), {}, url.includes('_preview') ? config : allCfg);
    const csp = res.headers.get('Content-Security-Policy');
    assert.match(csp, /script-src 'self'(;|$)/, url);
    assert.match(csp, /frame-src 'none'/, url);
    assert.doesNotMatch(csp, /jsdelivr|spotify|unpkg|unsafe-eval/, url);
    assert.doesNotMatch(csp.match(/script-src [^;]*/)[0], /unsafe-inline/, url);
  }
});

test('newsroom CSP allows the chart CDN and inline scripts but no frames', async () => {
  for (const [url, cfg] of [['https://newsroom.test/investigations/', allCfg],
    ['https://lucideragroup.com/_preview/newsroom/investigations/', config]]) {
    const res = await get(url, makeEnv(), {}, cfg);
    const csp = res.headers.get('Content-Security-Policy');
    assert.match(csp, /script-src 'self' https:\/\/cdn\.jsdelivr\.net 'unsafe-inline'/, url);
    assert.match(csp, /frame-src 'none'/, url);
    assert.doesNotMatch(csp, /spotify|unpkg|unsafe-eval/, url);
  }
});

test('media CSP allows podcast and video frames but only same-origin scripts', async () => {
  for (const [url, cfg] of [['https://media.test/podcast/', allCfg],
    ['https://lucideragroup.com/_preview/media/podcast/', config]]) {
    const res = await get(url, makeEnv(), {}, cfg);
    const csp = res.headers.get('Content-Security-Policy');
    assert.match(csp, /script-src 'self'(;|$)/, url);
    assert.match(csp, PODCAST_HOSTS, url);
    assert.doesNotMatch(csp, /jsdelivr|unpkg|unsafe-eval/, url);
  }
});

test('/api/auth redirects to GitHub with a state cookie', async () => {
  const env = makeEnv();
  const res = await get('https://lucideragroup.com/api/auth', env);
  assert.equal(res.status, 302);
  const loc = new URL(res.headers.get('Location'));
  assert.equal(loc.origin + loc.pathname, 'https://github.com/login/oauth/authorize');
  assert.equal(loc.searchParams.get('scope'), 'repo');
  assert.equal(loc.searchParams.get('client_id'), CLIENT_ID);
  const state = loc.searchParams.get('state');
  assert.ok(state && state.length >= 16);
  const cookie = res.headers.get('Set-Cookie');
  assert.match(cookie, /HttpOnly/);
  assert.match(cookie, /Secure/);
  assert.match(cookie, /SameSite=Lax/);
  assert.match(cookie, /Path=\/api\/auth/);
  assert.match(cookie, /Max-Age=600/);
  assert.ok(cookie.includes(state));
});

test('/api/auth on workers.dev host also works', async () => {
  const env = makeEnv();
  const res = await get('https://lucidera-sites.someone.workers.dev/api/auth', env);
  assert.equal(res.status, 302);
});

test('callback without code is 400', async () => {
  const env = makeEnv();
  stubGitHub({ access_token: 'tok' });
  const res = await get('https://lucideragroup.com/api/auth/callback?state=abc', env, { headers: { Cookie: 'decap_oauth_state=abc' } });
  assert.equal(res.status, 400);
  assert.equal(githubCalls.length, 0);
});

test('callback with mismatched or missing state is 400', async () => {
  for (const cookie of ['decap_oauth_state=other', '']) {
    const env = makeEnv();
    stubGitHub({ access_token: 'tok' });
    const res = await get('https://lucideragroup.com/api/auth/callback?code=c&state=abc', env, { headers: { Cookie: cookie } });
    assert.equal(res.status, 400);
    assert.equal(githubCalls.length, 0);
  }
});

test('failed token exchange is 400 and leaks nothing', async () => {
  const env = makeEnv();
  const ghBody = { error: 'bad_verification_code', error_description: 'GITHUB-RAW-ERROR-MARKER' };
  stubGitHub(ghBody);
  const res = await get('https://lucideragroup.com/api/auth/callback?code=c&state=abc', env, { headers: { Cookie: 'decap_oauth_state=abc' } });
  assert.equal(res.status, 400);
  const body = await res.text();
  assert.ok(!body.includes(SECRET));
  assert.ok(!body.includes('GITHUB-RAW-ERROR-MARKER'));
  assert.ok(!body.includes('bad_verification_code'));
  assert.equal(githubCalls.length, 1);
});

test('token exchange that throws or returns non-JSON fails cleanly', async () => {
  const env = makeEnv();
  stubGitHub('<html>oops ' + SECRET + '</html>', 500);
  let res = await get('https://lucideragroup.com/api/auth/callback?code=c&state=abc', env, { headers: { Cookie: 'decap_oauth_state=abc' } });
  assert.ok(res.status >= 400);
  assert.ok(!(await res.text()).includes(SECRET));

  globalThis.fetch = async () => { throw new Error('network ' + SECRET); };
  res = await get('https://lucideragroup.com/api/auth/callback?code=c&state=abc', env, { headers: { Cookie: 'decap_oauth_state=abc' } });
  assert.ok(res.status >= 400);
  assert.ok(!(await res.text()).includes(SECRET));
});

test('successful callback returns the Decap handshake page', async () => {
  const env = makeEnv();
  stubGitHub({ access_token: 'gho_TOKEN123', token_type: 'bearer' });
  const res = await get('https://lucideragroup.com/api/auth/callback?code=thecode&state=abc', env, { headers: { Cookie: 'decap_oauth_state=abc' } });
  assert.equal(res.status, 200);
  assert.match(res.headers.get('Content-Type'), /text\/html/);
  assert.equal(res.headers.get('Cache-Control'), 'no-store');
  assert.match(res.headers.get('Set-Cookie'), /Max-Age=0/);

  const call = githubCalls[0];
  assert.equal(call.url, 'https://github.com/login/oauth/access_token');
  const sent = JSON.parse(call.init.body);
  assert.deepEqual(sent, { client_id: CLIENT_ID, client_secret: SECRET, code: 'thecode' });

  const html = await res.text();
  assert.ok(!html.includes(SECRET));
  assert.ok(html.includes('authorizing:github'));
  assert.ok(html.includes('authorization:github:success:'));
  assert.ok(html.includes('gho_TOKEN123'));
  assert.ok(html.includes('"provider":"github"'));

  const csp = res.headers.get('Content-Security-Policy');
  const nonce = csp.match(/'nonce-([^']+)'/)[1];
  assert.ok(html.includes(`<script nonce="${nonce}">`));
  assert.doesNotMatch(csp, /unsafe-inline/);
});

test('every response carries the security headers', async () => {
  const cases = [
    ['https://evil.example/', config],
    ['https://lucideragroup.com/', config],
    ['https://lucideragroup.com/index.html', config],
    ['https://lucideragroup.com/api/auth', config],
    ['https://lucideragroup.com/api/auth/callback', config],
    ['https://news.test/admin/', newsCfg],
    ['https://lucideragroup.com/_preview/strategies/', config],
  ];
  for (const [url, cfg] of cases) {
    const res = await get(url, makeEnv(), {}, cfg);
    assert.ok(res.headers.get('Content-Security-Policy'), url);
    assert.equal(res.headers.get('X-Content-Type-Options'), 'nosniff', url);
    assert.equal(res.headers.get('Referrer-Policy'), 'strict-origin-when-cross-origin', url);
    assert.equal(res.headers.get('X-Frame-Options'), 'DENY', url);
    assert.equal(res.headers.get('Permissions-Policy'), 'camera=(), microphone=(), geolocation=()', url);
  }
});

test('every workers.dev response is marked noindex', async () => {
  for (const path of ['/', '/about/', '/media.html', '/api/auth', '/_preview/newsroom/', '/_preview/hq/']) {
    const res = await get('https://lucidera-sites.someone.workers.dev' + path, makeEnv());
    assert.equal(res.headers.get('X-Robots-Tag'), 'noindex', path);
  }
  const res = await get('https://lucideragroup.com/about/', makeEnv());
  assert.equal(res.headers.get('X-Robots-Tag'), null);
});

test('HQ preview path is closed', async () => {
  for (const path of ['/_preview/hq', '/_preview/hq/', '/_preview/hq/about/', '/_preview/hq/admin/']) {
    const env = makeEnv();
    const res = await get('https://lucideragroup.com' + path, env);
    assert.equal(res.status, 404, path);
    assert.deepEqual(env.seen, [], path);
  }
});

test('double-slash and backslash paths never yield a protocol-relative redirect', async () => {
  const responder = (path) => new Response(null, { status: 307, headers: { Location: path + '/' } });
  const inputs = ['//evil.example', '///evil.example', '/\\evil.example', '/%5Cevil.example', '/%5cevil.example', '/about//x'];
  for (const [origin, cfg] of [['https://lucideragroup.com', config], ['https://news.test', newsCfg]]) {
    for (const input of inputs) {
      const env = makeEnv(responder);
      const res = await get(origin + input, env, {}, cfg);
      assert.equal(res.status, 404, origin + input);
      assert.equal(res.headers.get('Location'), null, origin + input);
      assert.deepEqual(env.seen, [], origin + input);
    }
  }
});

test('encoded slashes in paths return 404', async () => {
  for (const [origin, cfg] of [['https://lucideragroup.com', config], ['https://news.test', newsCfg]]) {
    for (const input of ['/%2fevil.example', '/%2Fevil.example', '/about%2F..%2Fadmin/', '/_preview/newsroom%2fx']) {
      const env = makeEnv();
      const res = await get(origin + input, env, {}, cfg);
      assert.equal(res.status, 404, origin + input);
      assert.deepEqual(env.seen, [], origin + input);
    }
  }
});

test('rewritten Location collapses leading slashes', async () => {
  const cases = [
    ['https://lucideragroup.com/x', config, () => '/hq//evil.example/', '/evil.example/'],
    ['https://news.test/x', newsCfg, () => '/newsroom///evil.example/', '/evil.example/'],
    ['https://lucideragroup.com/_preview/newsroom/x', config, () => '/newsroom//evil.example/', '/_preview/newsroom//evil.example/'],
  ];
  for (const [url, cfg, loc, expected] of cases) {
    const env = makeEnv(() => new Response(null, { status: 307, headers: { Location: loc() } }));
    const res = await get(url, env, {}, cfg);
    assert.equal(res.headers.get('Location'), expected, url);
  }
});

test('callback with an error parameter is 400 with fixed text', async () => {
  const env = makeEnv();
  stubGitHub({ access_token: 'tok' });
  const res = await get('https://lucideragroup.com/api/auth/callback?error=access_denied&error_description=RAW-MARKER&state=abc', env, { headers: { Cookie: 'decap_oauth_state=abc' } });
  assert.equal(res.status, 400);
  assert.equal(await res.text(), 'Sign-in was cancelled.');
  assert.equal(githubCalls.length, 0);
});

test('off-origin asset redirects become 502 with no Location', async () => {
  const locations = ['https://evil.example/x', '//evil.example', '/\\evil.example', '\\\\evil.example'];
  for (const [url, cfg] of [['https://lucideragroup.com/x', config], ['https://news.test/x', newsCfg]]) {
    for (const loc of locations) {
      const env = makeEnv(() => new Response(null, { status: 307, headers: { Location: loc } }));
      const res = await get(url, env, {}, cfg);
      assert.equal(res.status, 502, url + ' ' + loc);
      assert.equal(res.headers.get('Location'), null, url + ' ' + loc);
      assert.equal(await res.text(), 'Bad gateway.');
      assert.equal(res.headers.get('X-Content-Type-Options'), 'nosniff');
      assert.ok(res.headers.get('Content-Security-Policy'));
    }
  }
});

test('same-origin asset redirects outside the prefix never start with //', async () => {
  const cases = [
    ['https://lucideragroup.com/x', config, 'https://lucideragroup.com//evil.example/', '/evil.example/'],
    ['https://news.test/x', newsCfg, '/other/path/', '/other/path/'],
    ['https://news.test/x', newsCfg, 'https://news.test///evil.example/?q=1', '/evil.example/?q=1'],
  ];
  for (const [url, cfg, loc, expected] of cases) {
    const env = makeEnv(() => new Response(null, { status: 307, headers: { Location: loc } }));
    const res = await get(url, env, {}, cfg);
    assert.equal(res.headers.get('Location'), expected, loc);
  }
});
