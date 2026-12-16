import { CallbackError, type SSOJetClient } from '@ssojet/server-js'
import type { Context, MiddlewareHandler } from 'hono'
import { type EnvRecord, getClient } from './config.js'
import {
  clearSessionCookie,
  clearTransactionCookie,
  readSessionCookie,
  readTransactionCookie,
  writeSessionCookie,
  writeTransactionCookie,
} from './cookies.js'
import {
  BodyTooLargeError,
  isAllowedLogoutRequest,
  isFormContentType,
  MAX_LOGOUT_BODY_BYTES,
  parseTrustedOrigins,
  readLimitedBody,
  returnToFromForm,
  warnGetLogoutOnce,
} from './logout.js'
import type { SSOJetContextValue, SsojetOptions } from './types.js'

const LOGIN_PATH = '/auth/login'
const CALLBACK_PATH = '/auth/callback'
const LOGOUT_PATH = '/auth/logout'
const SESSION_PATH = '/auth/session'
/**
 * Query params forwarded from /auth/login to the IdP as authorizationParams.
 * `connection_id` sends the user straight to one customer's identity provider
 * and `login_hint` routes by email domain; these are the two SSOJet reads for
 * routing a login. `connection` and `organization` are kept so existing links
 * keep passing them through unchanged.
 */
const FORWARDED_PARAMS = ['connection_id', 'connection', 'organization', 'login_hint', 'prompt']

/**
 * ID-token claims that describe the token, not the user. Left out of the
 * /auth/session body: a browser has no use for them.
 */
const PROTOCOL_CLAIMS = new Set(['nonce', 'at_hash', 'c_hash', 'auth_time', 'azp', 'sid'])

/**
 * Per-request resolved client, keyed by the Hono Context object (the same
 * instance flows from middleware into route handlers within one request).
 * A WeakMap keeps this internal and off the typed context-variable map, so no
 * augmentation is needed and it never appears on `c.var`.
 */
const clientByContext = new WeakMap<Context, SSOJetClient>()

/** Read the client the middleware resolved for this request. */
export function clientFor(c: Context): SSOJetClient {
  const client = clientByContext.get(c)
  if (!client) {
    throw new Error('ssojet() middleware must run before requiresAuth()/getAccessToken()')
  }
  return client
}

function envFrom(c: Context): EnvRecord {
  // Workers put bindings on c.env; Node exposes process.env. Merge, options-first later.
  const fromContext = (c.env ?? {}) as EnvRecord
  const fromProcess = (
    typeof process !== 'undefined' && process.env ? process.env : {}
  ) as EnvRecord
  return { ...fromProcess, ...fromContext }
}

export function isSecure(client: SSOJetClient): boolean {
  return client.config.appBaseUrl.startsWith('https:')
}

export function ssojet(options: SsojetOptions = {}): MiddlewareHandler {
  // Validated now, so a bad entry fails at startup rather than on a logout.
  const trustedOrigins = parseTrustedOrigins(options.logout?.trustedOrigins)
  return async (c, next) => {
    const client = getClient(options, envFrom(c))
    clientByContext.set(c, client)

    const path = c.req.path
    if (path === LOGIN_PATH) return handleLogin(c, client)
    if (path === CALLBACK_PATH) return handleCallback(c, client)
    if (path === LOGOUT_PATH) {
      if (options.logout?.allowGet === false) {
        // GET is off: POST is the only way to log out, and it is origin-checked.
        if (c.req.method === 'POST') return handlePostLogout(c, client, trustedOrigins)
        c.header('Allow', 'POST')
        c.header('Cache-Control', 'no-store')
        return c.json({ error: 'method_not_allowed' }, 405)
      }
      // GET is on (the default): every method, POST included, is the legacy
      // route, byte for byte as in earlier releases. An origin check on POST
      // would add nothing while a cross-site GET can log the user out anyway.
      if (c.req.method !== 'POST' && options.logout?.warnOnGet !== false) warnGetLogoutOnce()
      return handleLogout(c, client, c.req.query('returnTo'), 302)
    }
    if (path === SESSION_PATH) return handleSession(c, client)

    await populateSession(c, client)
    await next()
  }
}

async function populateSession(c: Context, client: SSOJetClient): Promise<void> {
  const cookie = readSessionCookie(c)
  let value: SSOJetContextValue = { user: null, isAuthenticated: false, session: null }
  if (cookie) {
    try {
      const session = await client.readSession(cookie)
      value = { user: session.user, isAuthenticated: true, session }
    } catch {
      // Invalid/expired/foreign-tenant session — treat as anonymous.
    }
  }
  c.set('ssojet', value)
}

async function handleLogin(c: Context, client: SSOJetClient): Promise<Response> {
  const returnTo = c.req.query('returnTo')
  const authorizationParams: Record<string, string> = {}
  for (const key of FORWARDED_PARAMS) {
    const v = c.req.query(key)
    if (v !== undefined) authorizationParams[key] = v
  }
  const { authorizationUrl, transactionCookie } = await client.startLogin({
    ...(returnTo ? { returnTo } : {}),
    ...(Object.keys(authorizationParams).length ? { authorizationParams } : {}),
  })
  writeTransactionCookie(c, transactionCookie, { secure: isSecure(client) })
  return c.redirect(authorizationUrl, 302)
}

async function handleCallback(c: Context, client: SSOJetClient): Promise<Response> {
  try {
    const { sessionCookie, returnTo } = await client.handleCallback({
      code: c.req.query('code'),
      state: c.req.query('state'),
      transactionCookie: readTransactionCookie(c),
      error: c.req.query('error'),
      error_description: c.req.query('error_description'),
    })
    writeSessionCookie(c, sessionCookie, {
      secure: isSecure(client),
      ttlSec: client.config.sessionTtlSec,
    })
    clearTransactionCookie(c)
    return c.redirect(returnTo, 302)
  } catch (err) {
    // Never echo IdP-supplied text (error_description is attacker-controllable).
    clearTransactionCookie(c)
    const status = err instanceof CallbackError ? 400 : 500
    return c.json({ error: 'authentication_failed' }, status)
  }
}

/**
 * POST /auth/logout with GET turned off. Same-origin or a trusted origin only
 * (see logout.ts for the rules); a refused
 * request gets 403 and its cookies are left untouched. `returnTo` comes from a
 * urlencoded form field, else the query string.
 */
async function handlePostLogout(
  c: Context,
  client: SSOJetClient,
  trustedOrigins: ReadonlySet<string>,
): Promise<Response> {
  c.header('Cache-Control', 'no-store')
  const appOrigin = new URL(client.config.appBaseUrl).origin
  if (!isAllowedLogoutRequest(c.req.raw.headers, appOrigin, trustedOrigins)) {
    return c.json({ error: 'forbidden' }, 403)
  }
  let returnTo: string | undefined
  if (isFormContentType(c.req.header('content-type'))) {
    if (c.req.raw.bodyUsed) {
      // An earlier middleware already read the body through Hono; reuse its parse.
      const parsed = await c.req.parseBody().catch(() => ({}) as Record<string, unknown>)
      const value = parsed.returnTo
      returnTo = typeof value === 'string' ? value : undefined
    } else {
      try {
        returnTo = returnToFromForm(await readLimitedBody(c.req.raw, MAX_LOGOUT_BODY_BYTES))
      } catch (err) {
        if (!(err instanceof BodyTooLargeError)) throw err
        c.header('Connection', 'close')
        return c.json({ error: 'payload_too_large' }, 413)
      }
    }
  }
  return handleLogout(c, client, returnTo ?? c.req.query('returnTo'), 303)
}

async function handleLogout(
  c: Context,
  client: SSOJetClient,
  returnTo: string | undefined,
  status: 302 | 303,
): Promise<Response> {
  const cookie = readSessionCookie(c)
  let idToken: string | undefined
  if (cookie) {
    try {
      idToken = (await client.readSession(cookie)).idToken
    } catch {
      /* anonymous */
    }
  }
  const { redirectTo } = await client.logout({
    ...(returnTo ? { returnTo } : {}),
    ...(idToken ? { idToken } : {}),
  })
  clearSessionCookie(c)
  clearTransactionCookie(c)
  return c.redirect(redirectTo, status)
}

/** Body of GET /auth/session. The same shape in every SSOJet adapter. */
export interface SessionResponse {
  isAuthenticated: boolean
  user: {
    sub: string
    email?: string
    name?: string
    /** Every other ID-token claim about the user. Never a token. */
    claims: Record<string, unknown>
  } | null
  /** Access-token expiry, epoch seconds. Present only when authenticated. */
  expiresAt?: number
}

/**
 * GET /auth/session: tells a browser app (e.g. @ssojet/react) who is signed in.
 *
 * Always 200 and JSON, so a logged-out user is an answer and not an error.
 * Never returns the access, refresh or ID token: they stay inside the
 * encrypted, httpOnly cookie. `no-store` keeps the answer out of every cache,
 * since it differs per user.
 */
async function handleSession(c: Context, client: SSOJetClient): Promise<Response> {
  c.header('Cache-Control', 'no-store, max-age=0')
  c.header('Pragma', 'no-cache')
  c.header('Vary', 'Cookie')
  if (c.req.method !== 'GET' && c.req.method !== 'HEAD') {
    c.header('Allow', 'GET, HEAD')
    return c.json({ error: 'method_not_allowed' }, 405)
  }

  const cookie = readSessionCookie(c)
  if (cookie) {
    try {
      const session = await client.readSession(cookie)
      return c.json(toSessionResponse(session.user, session.expiresAt))
    } catch {
      // Invalid, expired or another tenant's cookie: answer "signed out".
    }
  }
  const anonymous: SessionResponse = { isAuthenticated: false, user: null }
  return c.json(anonymous)
}

function toSessionResponse(
  user: Record<string, unknown> & { sub: string },
  expiresAt: number,
): SessionResponse {
  const claims: Record<string, unknown> = {}
  for (const [k, v] of Object.entries(user)) {
    if (!PROTOCOL_CLAIMS.has(k)) claims[k] = v
  }
  return {
    isAuthenticated: true,
    user: {
      sub: user.sub,
      ...(typeof user.email === 'string' ? { email: user.email } : {}),
      ...(typeof user.name === 'string' ? { name: user.name } : {}),
      claims,
    },
    expiresAt,
  }
}
