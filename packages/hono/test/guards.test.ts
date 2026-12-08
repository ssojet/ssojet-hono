import { clearDiscoveryCache, clearJwksCache } from '@ssojet/server-js'
import { Hono } from 'hono'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { _resetClientCache } from '../src/config.js'
import { requiresAuth } from '../src/guards.js'
import { ssojet } from '../src/middleware.js'
import { cookieHeader, TEST_OPTIONS } from './helpers.js'
import { createMockIdp, type MockIdp } from './mock-idp.js'

/** Inline app — ssojet() plus a requiresAuth-guarded /protected route. */
function buildTestApp() {
  const app = new Hono()
  app.use('*', ssojet(TEST_OPTIONS))
  app.get('/protected', requiresAuth(), (c) => c.json({ sub: c.var.ssojet.user!.sub }))
  return app
}

let mock: MockIdp
let restore: () => void
beforeEach(async () => {
  clearDiscoveryCache()
  clearJwksCache()
  _resetClientCache()
  mock = await createMockIdp()
  restore = mock.install()
})
afterEach(() => restore())

async function login(app: ReturnType<typeof buildTestApp>) {
  const l = await app.request('/auth/login')
  const u = new URL(l.headers.get('location')!)
  mock.idTokenOverrides = { nonce: u.searchParams.get('nonce') }
  const cb = await app.request(`/auth/callback?code=c&state=${u.searchParams.get('state')}`, {
    headers: { cookie: cookieHeader(l.headers.getSetCookie()) },
  })
  return cookieHeader(cb.headers.getSetCookie())
}

describe('requiresAuth', () => {
  it('allows an authenticated request through', async () => {
    const app = buildTestApp()
    const session = await login(app)
    const res = await app.request('/protected', { headers: { cookie: session } })
    expect(res.status).toBe(200)
    expect(await res.json()).toEqual({ sub: 'user-1' })
  })

  it('returns 401 JSON for an unauthenticated API request', async () => {
    const res = await buildTestApp().request('/protected', {
      headers: { accept: 'application/json' },
    })
    expect(res.status).toBe(401)
    expect(await res.json()).toEqual({ error: 'unauthorized' })
  })

  it('redirects an unauthenticated browser request to login with returnTo', async () => {
    const res = await buildTestApp().request('/protected', { headers: { accept: 'text/html' } })
    expect(res.status).toBe(302)
    const loc = new URL(res.headers.get('location')!, 'https://myapp.com')
    expect(loc.pathname).toBe('/auth/login')
    expect(loc.searchParams.get('returnTo')).toBe('/protected')
  })

  it('preserves the query string in returnTo when redirecting a browser', async () => {
    const res = await buildTestApp().request('/protected?range=30d&tab=a', {
      headers: { accept: 'text/html' },
    })
    expect(res.status).toBe(302)
    const loc = new URL(res.headers.get('location')!, 'https://myapp.com')
    expect(loc.pathname).toBe('/auth/login')
    expect(loc.searchParams.get('returnTo')).toBe('/protected?range=30d&tab=a')
  })
})
