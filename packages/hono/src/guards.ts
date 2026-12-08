import type { Context, MiddlewareHandler } from 'hono'
import type { SSOJetContextValue } from './types.js'

function ctx(c: Context): SSOJetContextValue {
  return c.get('ssojet') ?? { user: null, isAuthenticated: false, session: null }
}

function wantsHtml(c: Context): boolean {
  return (c.req.header('accept') ?? '').includes('text/html')
}

/** Guards a route. Authenticated → next; browser → redirect to login; API → 401. */
export function requiresAuth(): MiddlewareHandler {
  return async (c, next) => {
    if (ctx(c).isAuthenticated) return next()
    if (wantsHtml(c)) {
      const url = new URL(c.req.url)
      const returnTo = encodeURIComponent(url.pathname + url.search)
      return c.redirect(`/auth/login?returnTo=${returnTo}`, 302)
    }
    return c.json({ error: 'unauthorized' }, 401)
  }
}

/** Requires a claim to equal a value. Assumes requiresAuth ran first. */
export function claimEquals(claim: string, value: unknown): MiddlewareHandler {
  return async (c, next) => {
    const user = ctx(c).user
    if (!user || user[claim] !== value) return c.json({ error: 'forbidden' }, 403)
    return next()
  }
}

/** Requires an array-valued claim to contain all given values. */
export function claimIncludes(claim: string, ...values: unknown[]): MiddlewareHandler {
  return async (c, next) => {
    const user = ctx(c).user
    const actual = user?.[claim]
    const list = Array.isArray(actual)
      ? actual
      : typeof actual === 'string'
        ? actual.split(' ')
        : []
    if (!user || !values.every((v) => list.includes(v))) return c.json({ error: 'forbidden' }, 403)
    return next()
  }
}
