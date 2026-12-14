// Redirect URI allowlist for the hosted connector's OAuth server.
// Exact published callbacks of the hosted assistants, one narrow pattern for
// Gemini's per-user callback, plus RFC 8252 loopback redirects for desktop and
// editor clients. Nothing else is accepted.

/**
 * Hosted assistant callbacks, matched exactly.
 * - claude.ai: Claude web, Desktop, mobile and Cowork (claude.com/docs/connectors/building/authentication).
 * - claude.com: announced future home of the same callback; kept so a move does not break sign-in.
 * - chatgpt.com stable callback: used when the server returns RFC 9207 `iss`
 *   (developers.openai.com/apps-sdk/build/auth). Per-connector `/connector/oauth/{id}` URIs are matched
 *   by CHATGPT_CONNECTOR_CALLBACK below.
 * - grok.com: Grok web custom connectors (grok.com/connectors). Not in xAI's own docs; listed as the
 *   Grok (web) callback in X's developer docs and reported by other MCP server operators.
 */
export const CLIENT_CALLBACKS: readonly string[] = Object.freeze([
  'https://claude.ai/api/mcp/auth_callback',
  'https://claude.com/api/mcp/auth_callback',
  'https://chatgpt.com/connector_platform_oauth_redirect',
  'https://grok.com/connectors-oauth-exchange-code/',
]);

/**
 * Gemini app custom connectors (gemini.google.com, Connectors, Personalizado / Custom).
 * Gemini gives every user their own callback on Google's OAuth relay, and registers all six
 * relay forms in ONE registration request (developers.google.com/connected-apps/mcp/oauth):
 * hosts oauth-redirect, oauth-redirect-sandbox and oauth-redirect-test .googleusercontent.com,
 * each under /r/ and /a/, e.g.
 * https://oauth-redirect.googleusercontent.com/r/user_bound_custom-mcp-<id>
 * Registration refuses the whole batch if one URI is refused, so all six must pass.
 * Only the `user_bound_custom-mcp-` id form is accepted: it contains underscores, which Cloud
 * project ids cannot, so other projects' relay paths on the same hosts stay refused.
 */
const GEMINI_CALLBACK = /^https:\/\/oauth-redirect(-sandbox|-test)?\.googleusercontent\.com\/[ra]\/user_bound_custom-mcp-[A-Za-z0-9_-]{1,128}$/;

/**
 * ChatGPT per-connector callback. Plugins created in the OpenAI Platform plugin dashboard sign in with a
 * Client ID Metadata Document at https://chatgpt.com/oauth/<id>/client.json whose only redirect is
 * https://chatgpt.com/connector/oauth/<id> (seen live 2026-12-13). Exact host and path, id chars only.
 */
const CHATGPT_CONNECTOR_CALLBACK = /^https:\/\/chatgpt\.com\/connector\/oauth\/[A-Za-z0-9_-]{1,64}$/;

const LOOPBACK_PREFIX = /^http:\/\/(127\.0\.0\.1|localhost)(:\d{1,5})?(\/|\?|$)/;

/** Loopback redirect: http, host 127.0.0.1 or localhost written literally, any port, any path. */
function isLoopback(uri: string): boolean {
  if (!LOOPBACK_PREFIX.test(uri) || uri.includes('#')) return false;
  let u: URL;
  try { u = new URL(uri); } catch { return false; }
  return u.protocol === 'http:'
    && (u.hostname === '127.0.0.1' || u.hostname === 'localhost')
    && u.username === '' && u.password === '' && u.hash === '';
}

/**
 * True when a redirect (with its query) goes to Gemini's per-user callback on Google's OAuth relay.
 * The relay redirects on to other Google hosts, which the consent page's form-action would block.
 */
export function isGeminiRelay(url: string): boolean {
  if (typeof url !== 'string' || url.length > 4096) return false;
  let u: URL;
  try { u = new URL(url); } catch { return false; }
  return u.username === '' && u.password === '' && u.port === '' && u.hash === ''
    && GEMINI_CALLBACK.test(`${u.protocol}//${u.host}${u.pathname}`);
}

/**
 * True when a redirect (with its query) goes to ChatGPT's per-connector callback. That callback hands on to
 * platform.openai.com when the connection was started from the OpenAI plugin dashboard (seen live 2026-12-14),
 * which the consent page's form-action would block, the same way as Gemini's relay.
 */
export function isChatGptConnectorCallback(url: string): boolean {
  if (typeof url !== 'string' || url.length > 4096) return false;
  let u: URL;
  try { u = new URL(url); } catch { return false; }
  return u.username === '' && u.password === '' && u.port === '' && u.hash === ''
    && CHATGPT_CONNECTOR_CALLBACK.test(`${u.protocol}//${u.host}${u.pathname}`);
}

export function allowedRedirect(uri: string): boolean {
  if (typeof uri !== 'string' || uri.length === 0 || uri.length > 2048) return false;
  return CLIENT_CALLBACKS.includes(uri) || CHATGPT_CONNECTOR_CALLBACK.test(uri) || GEMINI_CALLBACK.test(uri) || isLoopback(uri);
}
