import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { createHmac, randomBytes } from 'node:crypto';
import express from 'express';
import { consentRouter } from '../dist/hosted/consent.js';
import {
  AccountsClient, ReconnectError, WalletError, GrantLimitError, AccountsUnavailable, PersonRequiredError,
} from '../dist/hosted/accounts.js';

const KEY = randomBytes(32);
const NOW = 1_800_000_000_000;
const PUBLIC = 'https://mcp.reach.dog';
const ACCOUNTS = 'https://accounts.reach.dog';
const PENDING = {
  client_id: 'c1', client_name: 'Claude <b>X</b>', redirect_uri: 'https://claude.ai/api/mcp/auth_callback',
  state: 'st', scopes: ['reachdog'],
};
const GRANT = { grant_id: 'g-1', grant_secret: 'gs-secret', key_id: 'k1', daily_limit: 10000 };
const b64 = (o) => Buffer.from(JSON.stringify(o)).toString('base64url');
const pass = (over = {}) => `${b64({ alg: 'none' })}.${b64({ sid: 'sess1', kind: 'person', exp: NOW / 1000 + 600, ...over })}.sig`;
const csrf = (id, sid = 'sess1') => createHmac('sha256', KEY).update(`consent:${id}:${sid}`).digest('base64url');

let server, base, h;
function reset(over = {}) {
  h = {
    calls: [], grantErrors: [], issueThrows: false, claimed: false, done: null, peekThrows: false, grantDelay: 0, pending: { ...PENDING },
    deny: 'https://claude.ai/api/mcp/auth_callback?error=access_denied&state=st',
    ...over,
  };
}
before(async () => {
  reset();
  const provider = {
    peekPending: async (id) => {
      if (h.peekThrows) throw new Error('db down');
      return id === 'req1' && !h.done ? h.pending : null;
    },
    claimRequest: async (id) => {
      if (id !== 'req1') return 'missing';
      if (h.claimed) return 'taken';
      h.claimed = true;
      return 'claimed';
    },
    releaseRequest: async () => { h.calls.push(['release']); h.claimed = false; },
    finishedRedirect: async () => h.done,
    issueCode: async (id, grant) => {
      h.calls.push(['issueCode', id, grant.grant_id]);
      if (h.issueThrows) throw new Error('boom');
      h.done = h.codeUrl ?? 'https://claude.ai/api/mcp/auth_callback?code=CODE&state=st&iss=x';
      return h.done;
    },
    denyRequest: async (id) => { h.calls.push(['deny', id]); return id === 'req1' ? h.deny : null; },
  };
  const accounts = {
    createGrant: async (p, req) => {
      h.calls.push(['createGrant', p, req]);
      if (h.grantDelay) await new Promise((r) => setTimeout(r, h.grantDelay));
      const e = h.grantErrors.shift();
      if (e) throw e;
      return GRANT;
    },
    revoke: async (id) => { h.calls.push(['revoke', id]); if (h.revokeThrows) throw new Error('x'); },
  };
  const app = express();
  app.use(consentRouter({
    provider, accounts, sealKey: KEY, publicUrl: PUBLIC, accountsOrigin: ACCOUNTS, now: () => NOW,
    setupWallet: async (p) => { h.calls.push(['setupWallet', p]); },
  }));
  await new Promise((r) => { server = app.listen(0, '127.0.0.1', r); });
  base = `http://127.0.0.1:${server.address().port}`;
});
after(() => server.close());

const get = (q, cookie) => fetch(`${base}/oauth/consent?request=${q}`, {
  redirect: 'manual', headers: cookie ? { cookie: `__Secure-rd_pass=${cookie}` } : {},
});
const post = (fields, cookie) => fetch(`${base}/oauth/consent`, {
  method: 'POST', redirect: 'manual',
  headers: { 'content-type': 'application/x-www-form-urlencoded', ...(cookie ? { cookie: `__Secure-rd_pass=${cookie}` } : {}) },
  body: new URLSearchParams(fields).toString(),
});
const form = (over = {}) => ({ request: 'req1', csrf: csrf('req1'), action: 'approve', daily_limit: '10000', ...over });
const consentUrl = `${PUBLIC}/oauth/consent?request=req1`;
const authorize = `${ACCOUNTS}/authorize?return_to=${encodeURIComponent(consentUrl)}`;

test('GET without pass cookie goes to accounts with this exact consent URL', async () => {
  reset();
  const r = await get('req1');
  assert.equal(r.status, 302);
  assert.equal(r.headers.get('location'), authorize);
});

test('GET with expired or garbage pass goes to accounts', async () => {
  reset();
  assert.equal((await get('req1', pass({ exp: NOW / 1000 }))).headers.get('location'), authorize);
  assert.equal((await get('req1', 'not-a-jwt')).headers.get('location'), authorize);
});

test('GET unknown request is a plain 400 with no redirect', async () => {
  reset();
  const r = await get('nope', pass());
  assert.equal(r.status, 400);
  assert.equal(r.headers.get('location'), null);
  assert.match(await r.text(), /expired/);
});

test('GET renders the exact copy, escapes values, no scripts, hardened headers', async () => {
  reset();
  const r = await get('req1', pass());
  assert.equal(r.status, 200);
  const html = await r.text();
  assert.ok(html.includes('Connect Claude &lt;b&gt;X&lt;/b&gt; to Reach Dog'));
  assert.ok(html.includes('will be able to classify products, group catalogs, research markets and write content using your Reach Dog tokens.'));
  assert.ok(html.includes('Daily spending limit (Reach Dog tokens)'));
  assert.ok(html.includes("Every result shows its price. Calls over today's limit are refused. To change the limit, disconnect and connect again."));
  assert.ok(html.includes('It will send you back to claude.ai.'));
  assert.ok(html.includes('value="10000"') && html.includes('min="1"'));
  assert.ok(!html.includes('<b>X</b>'));
  assert.ok(!/<script/i.test(html));
  assert.ok(!/(src|href)=/i.test(html));
  assert.ok(!html.includes('—'));
  assert.ok(html.includes(csrf('req1')));
  assert.equal(r.headers.get('cache-control'), 'no-store');
  assert.equal(r.headers.get('content-security-policy'),
    `default-src 'none'; style-src 'unsafe-inline'; form-action ${PUBLIC} https://claude.ai ${ACCOUNTS}; frame-ancestors 'none'`);
  assert.equal(r.headers.get('x-frame-options'), 'DENY');
  assert.equal(r.headers.get('referrer-policy'), 'no-referrer');
});

test('POST bad CSRF is 403 and creates nothing', async () => {
  reset();
  assert.equal((await post(form({ csrf: 'bad' }), pass())).status, 403);
  assert.equal((await post(form({ csrf: csrf('req1', 'other') }), pass())).status, 403);
  assert.equal(h.calls.length, 0);
});

test('POST with expired pass returns to the same consent page, never 500', async () => {
  reset();
  const r = await post(form(), pass({ exp: NOW / 1000 - 1 }));
  assert.equal(r.status, 302);
  assert.equal(r.headers.get('location'), authorize);
  assert.equal((await post(form())).headers.get('location'), authorize);
  assert.equal(h.calls.length, 0);
});

test('Approve creates the grant and redirects to the client with the code', async () => {
  reset();
  const p = pass();
  const r = await post(form({ daily_limit: '2500' }), p);
  assert.equal(r.status, 302);
  assert.equal(r.headers.get('location'), 'https://claude.ai/api/mcp/auth_callback?code=CODE&state=st&iss=x');
  assert.deepEqual(h.calls[0], ['createGrant', p, { client_name: 'Claude <b>X</b>', redirect_host: 'claude.ai', daily_limit: 2500 }]);
  assert.deepEqual(h.calls[1], ['issueCode', 'req1', 'g-1']);
  assert.equal(r.headers.get('cache-control'), 'no-store');
});

test('Cancel redirects with access_denied; unknown request on cancel is 400', async () => {
  reset();
  const r = await post(form({ action: 'cancel' }), pass());
  assert.equal(r.status, 302);
  assert.match(r.headers.get('location'), /error=access_denied/);
  assert.equal(h.calls.some((c) => c[0] === 'createGrant'), false);
  const r2 = await post(form({ request: 'nope', csrf: csrf('nope'), action: 'cancel' }), pass());
  assert.equal(r2.status, 400);
});

// Gemini's callback is Google's OAuth relay, which redirects on to other Google hosts. Chrome applies the
// consent page's form-action to every redirect after the POST, so a 302 there is blocked and Approve
// "does nothing". For the relay we hand off with a plain navigation page instead (seen live 2026-12-09).
const RELAY = 'https://oauth-redirect.googleusercontent.com/r/user_bound_custom-mcp-1c95d61213605f3e380fdeb5';
const handoff = async (r, url) => {
  assert.equal(r.status, 200);
  assert.equal(r.headers.get('location'), null);
  assert.equal(r.headers.get('cache-control'), 'no-store');
  assert.equal(r.headers.get('referrer-policy'), 'no-referrer');
  const csp = r.headers.get('content-security-policy');
  assert.match(csp, /default-src 'none'/);
  assert.doesNotMatch(csp, /form-action[^;]*https:(?!\/\/)/, 'form-action must not be widened');
  const html = await r.text();
  const escaped = url.replaceAll('&', '&amp;');
  assert.ok(html.includes(`<meta http-equiv="refresh" content="0;url=${escaped}">`), html);
  assert.ok(html.includes(`href="${escaped}"`), html);
  assert.doesNotMatch(html, /<script/i);
};

test('Approve for the Gemini relay hands off with a navigation page, not a 302', async () => {
  const url = `${RELAY}?code=CODE&state=st&iss=https%3A%2F%2Fmcp.reach.dog%2F`;
  reset({ pending: { ...PENDING, client_name: 'Google', redirect_uri: RELAY }, codeUrl: url });
  await handoff(await post(form(), pass()), url);
  assert.deepEqual(h.calls.map((c) => c[0]), ['createGrant', 'issueCode']);
});

// ChatGPT's per-connector callback, when started from the OpenAI plugin dashboard, redirects on to
// platform.openai.com, so a 302 is blocked by form-action the same way (seen live 2026-12-14).
const CHATGPT_CB = 'https://chatgpt.com/connector/oauth/8IhINV989HKl';

test('Approve and Cancel for the ChatGPT per-connector callback hand off with the page', async () => {
  const url = `${CHATGPT_CB}?code=CODE&state=st&iss=https%3A%2F%2Fmcp.reach.dog%2F`;
  reset({ pending: { ...PENDING, client_name: 'ChatGPT', redirect_uri: CHATGPT_CB }, codeUrl: url });
  await handoff(await post(form(), pass()), url);
  assert.deepEqual(h.calls.map((c) => c[0]), ['createGrant', 'issueCode']);
  const deny = `${CHATGPT_CB}?error=access_denied&state=st`;
  reset({ pending: { ...PENDING, redirect_uri: CHATGPT_CB }, deny });
  await handoff(await post(form({ action: 'cancel' }), pass()), deny);
});

test('Cancel and a repeated Approve for the Gemini relay also hand off with the page', async () => {
  const deny = `${RELAY}?error=access_denied&state=st`;
  reset({ pending: { ...PENDING, redirect_uri: RELAY }, deny });
  await handoff(await post(form({ action: 'cancel' }), pass()), deny);
  const done = `${RELAY}?code=CODE&state=st`;
  reset({ pending: null, done });
  await handoff(await post(form(), pass()), done);
});

test('a relay lookalike still gets a plain 302', async () => {
  const url = 'https://oauth-redirect.googleusercontent.com/r/some-other-project?code=CODE&state=st';
  reset({ codeUrl: url });
  const r = await post(form(), pass());
  assert.equal(r.status, 302);
  assert.equal(r.headers.get('location'), url);
});

test('new person with no wallet: setup once, then grant', async () => {
  reset({ grantErrors: [new WalletError()] });
  const p = pass();
  const r = await post(form(), p);
  assert.equal(r.status, 302);
  assert.deepEqual(h.calls.map((c) => c[0]), ['createGrant', 'setupWallet', 'createGrant', 'issueCode']);
  assert.equal(h.calls[1][1], p);
});

test('wallet still bad after setup: 409 support page', async () => {
  reset({ grantErrors: [new WalletError(), new WalletError()] });
  const r = await post(form(), pass());
  assert.equal(r.status, 409);
  assert.match(await r.text(), /wallet needs attention\. Contact support\./);
  assert.equal(h.calls.filter((c) => c[0] === 'setupWallet').length, 1);
});

test('limit validation: 422 and the form is shown again', async () => {
  for (const v of ['0', '-5', '1.5', '', 'abc', '010', '10000001', '+5', '1e3', ' 5']) {
    reset();
    const r = await post(form({ daily_limit: v }), pass());
    assert.equal(r.status, 422, `limit ${JSON.stringify(v)}`);
    const html = await r.text();
    assert.ok(html.includes('Daily spending limit (Reach Dog tokens)'));
    assert.ok(html.includes('whole number'));
    assert.equal(h.calls.length, 0);
  }
});

test('Accounts failures map to plain pages', async () => {
  reset({ grantErrors: [new GrantLimitError()] });
  let r = await post(form(), pass());
  assert.equal(r.status, 409);
  assert.match(await r.text(), /You have 10 connected apps\. Disconnect one in your Reach Dog console, then try again\./);
  reset({ grantErrors: [new AccountsUnavailable()] });
  r = await post(form(), pass());
  assert.equal(r.status, 503);
  assert.match(await r.text(), /Reach Dog is having trouble right now\. Try again in a few minutes\./);
  reset({ grantErrors: [new ReconnectError()] });
  r = await post(form(), pass());
  assert.equal(r.status, 302);
  assert.equal(r.headers.get('location'), authorize);
});

test('issueCode failure revokes the grant and shows a start-again page', async () => {
  reset({ issueThrows: true, revokeThrows: true });
  const r = await post(form(), pass());
  assert.equal(r.status, 409);
  assert.match(await r.text(), /start again/i);
  assert.ok(h.calls.some((c) => c[0] === 'revoke' && c[1] === 'g-1'));
  assert.equal(h.claimed, false);
});

test('form-action lists the client origin, including a loopback client, and the 422 page too', async () => {
  reset({ pending: { ...PENDING, redirect_uri: 'http://127.0.0.1:4567/callback' } });
  const r = await get('req1', pass());
  assert.equal(r.headers.get('content-security-policy'),
    `default-src 'none'; style-src 'unsafe-inline'; form-action ${PUBLIC} http://127.0.0.1:4567 ${ACCOUNTS}; frame-ancestors 'none'`);
  const r2 = await post(form({ daily_limit: '0' }), pass());
  assert.match(r2.headers.get('content-security-policy'), /form-action https:\/\/mcp\.reach\.dog http:\/\/127\.0\.0\.1:4567 /);
  // no pending request: only this site and accounts
  const r3 = await get('nope', pass());
  assert.match(r3.headers.get('content-security-policy'), /form-action https:\/\/mcp\.reach\.dog https:\/\/accounts\.reach\.dog;/);
});

test('a bare 401 from Accounts sends the person back to sign in on the same consent page', async () => {
  reset();
  const accounts = new AccountsClient('https://accounts.test', async () => 'idtok',
    async () => new Response(JSON.stringify({ detail: 'Pass expired' }), { status: 401, headers: { 'content-type': 'application/json' } }));
  const app = express();
  app.use(consentRouter({
    provider: { peekPending: async () => PENDING, claimRequest: async () => 'claimed', releaseRequest: async () => { h.calls.push(['release']); },
      finishedRedirect: async () => null, issueCode: async () => 'x', denyRequest: async () => null },
    accounts, sealKey: KEY, publicUrl: PUBLIC, accountsOrigin: ACCOUNTS, now: () => NOW, setupWallet: async () => {},
  }));
  const srv = await new Promise((r) => { const x = app.listen(0, '127.0.0.1', () => r(x)); });
  try {
    const r = await fetch(`http://127.0.0.1:${srv.address().port}/oauth/consent`, {
      method: 'POST', redirect: 'manual',
      headers: { 'content-type': 'application/x-www-form-urlencoded', cookie: `__Secure-rd_pass=${pass()}` },
      body: new URLSearchParams(form()).toString(),
    });
    assert.equal(r.status, 302);
    assert.equal(r.headers.get('location'), authorize);
    assert.ok(h.calls.some((c) => c[0] === 'release'));
  } finally { srv.close(); }
});

test('two simultaneous Approve posts make one grant and both follow the same redirect', async () => {
  reset({ grantDelay: 100 });
  const p = pass();
  const [a, b] = await Promise.all([post(form(), p), post(form(), p)]);
  assert.equal(a.status, 302);
  assert.equal(b.status, 302);
  assert.equal(a.headers.get('location'), b.headers.get('location'));
  assert.match(a.headers.get('location'), /code=CODE/);
  assert.equal(h.calls.filter((c) => c[0] === 'createGrant').length, 1);
  assert.equal(h.calls.filter((c) => c[0] === 'issueCode').length, 1);
  // a late third click after completion also follows the same redirect
  const c = await post(form(), p);
  assert.equal(c.headers.get('location'), a.headers.get('location'));
  assert.equal(h.calls.filter((x) => x[0] === 'createGrant').length, 1);
});

test('a duplicate Approve whose winner never finishes gets the already-approving page', async () => {
  reset({ claimed: true });
  const r = await post(form(), pass());
  assert.equal(r.status, 409);
  assert.match(await r.text(), /already being approved\. Return to your assistant\./);
  assert.equal(h.calls.some((c) => c[0] === 'createGrant'), false);
});

test('a failed approval releases the claim so the person can retry', async () => {
  reset({ grantErrors: [new AccountsUnavailable()] });
  assert.equal((await post(form(), pass())).status, 503);
  assert.equal(h.claimed, false);
  assert.equal((await post(form(), pass())).status, 302);
});

test('an unexpected error is the 503 trouble page, not a 400', async () => {
  reset({ peekThrows: true });
  const r = await get('req1', pass());
  assert.equal(r.status, 503);
  assert.match(await r.text(), /having trouble right now/);
});

test('an oversized form body is a 400', async () => {
  reset();
  const r = await post(form({ daily_limit: 'x'.repeat(6000) }), pass());
  assert.equal(r.status, 400);
});

const GUEST = 'Sign in with a Reach Dog account to connect. Guest sessions cannot connect apps.';

test('a guest pass gets a 403 sign-in page on GET and POST, never the form or a loop to /authorize', async () => {
  for (const cookie of [pass({ kind: 'guest' }), pass({ kind: undefined })]) {
    reset();
    const g = await get('req1', cookie);
    assert.equal(g.status, 403);
    const body = await g.text();
    assert.ok(body.includes(GUEST), body);
    assert.ok(!body.includes('<form'));
    const p = await post(form(), cookie);
    assert.equal(p.status, 403);
    assert.equal(p.headers.get('location'), null);
    assert.ok((await p.text()).includes(GUEST));
    assert.ok(!h.calls.some((c) => c[0] === 'createGrant'));
  }
});

test('person_required from Accounts shows the guest page and releases the claim', async () => {
  reset({ grantErrors: [new PersonRequiredError()] });
  const r = await post(form(), pass());
  assert.equal(r.status, 403);
  assert.equal(r.headers.get('location'), null);
  assert.ok((await r.text()).includes(GUEST));
  assert.ok(h.calls.some((c) => c[0] === 'release'));
});
