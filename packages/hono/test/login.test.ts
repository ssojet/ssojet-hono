import { clearDiscoveryCache, clearJwksCache } from '@ssojet/server-js'
import { Hono } from 'hono'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { _resetClientCache } from '../src/config.js'
import { ssojet } from '../src/middleware.js'
import { TEST_OPTIONS } from './helpers.js'
import { createMockIdp, ISSUER, type MockIdp } from './mock-idp.js'

/** Inline app for this task — needs only ssojet() (middleware.ts). */
function buildTestApp() {
  const app = new Hono()
  app.use('*', ssojet(TEST_OPTIONS))
  app.get('/me', (c) => c.json({ user: c.var.ssojet.user, auth: c.var.ssojet.isAuthenticated }))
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

describe('GET /auth/login', () => {
  it('redirects to the IdP authorize endpoint and sets the tx cookie', async () => {
    const res = await buildTestApp().request('/auth/login')
    expect(res.status).toBe(302)
    const loc = new URL(res.headers.get('location')!)
    expect(loc.origin + loc.pathname).toBe(`${ISSUER}authorize`)
    expect(loc.searchParams.get('code_challenge_method')).toBe('S256')
    expect(loc.searchParams.get('client_id')).toBe('client-abc')
    const setCookie = res.headers.getSetCookie().find((c) => c.startsWith('__ssojet_tx='))
    expect(setCookie).toBeDefined()
    expect(setCookie).toContain('HttpOnly')
  })

  it('forwards an allowlisted connection query param to the IdP', async () => {
    const res = await buildTestApp().request('/auth/login?connection=okta-acme')
    const loc = new URL(res.headers.get('location')!)
    expect(loc.searchParams.get('connection')).toBe('okta-acme')
  })

  it('carries returnTo through to the transaction (confined to a path)', async () => {
    const res = await buildTestApp().request('/auth/login?returnTo=/dashboard')
    // returnTo is sealed in the tx cookie; we assert the full round-trip in the callback test.
    expect(res.status).toBe(302)
  })
})

describe('unauthenticated request', () => {
  it('populates c.var.ssojet with a null user and does not throw', async () => {
    const res = await buildTestApp().request('/me')
    expect(res.status).toBe(200)
    expect(await res.json()).toEqual({ user: null, auth: false })
  })
})
