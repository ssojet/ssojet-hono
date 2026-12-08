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
import type { SSOJetContextValue, SsojetOptions } from './types.js'

const LOGIN_PATH = '/auth/login'
const CALLBACK_PATH = '/auth/callback'
const LOGOUT_PATH = '/auth/logout'
/** Query params forwarded from /auth/login to the IdP as authorizationParams. */
const FORWARDED_PARAMS = ['connection', 'organization', 'login_hint', 'prompt']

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
  return async (c, next) => {
    const client = getClient(options, envFrom(c))
    clientByContext.set(c, client)

    const path = c.req.path
    if (path === LOGIN_PATH) return handleLogin(c, client)
    if (path === CALLBACK_PATH) return handleCallback(c, client)
    if (path === LOGOUT_PATH) return handleLogout(c, client)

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

async function handleLogout(c: Context, client: SSOJetClient): Promise<Response> {
  const cookie = readSessionCookie(c)
  let idToken: string | undefined
  if (cookie) {
    try {
      idToken = (await client.readSession(cookie)).idToken
    } catch {
      /* anonymous */
    }
  }
  const returnTo = c.req.query('returnTo')
  const { redirectTo } = await client.logout({
    ...(returnTo ? { returnTo } : {}),
    ...(idToken ? { idToken } : {}),
  })
  clearSessionCookie(c)
  clearTransactionCookie(c)
  return c.redirect(redirectTo, 302)
}
