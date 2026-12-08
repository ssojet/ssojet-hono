import { clearDiscoveryCache, clearJwksCache } from '@ssojet/server-js'
import { Hono } from 'hono'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { _resetClientCache } from '../src/config.js'
import { claimEquals, claimIncludes, requiresAuth } from '../src/guards.js'
import { ssojet } from '../src/middleware.js'
import { cookieHeader, TEST_OPTIONS } from './helpers.js'
import { createMockIdp, type MockIdp } from './mock-idp.js'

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

function appWithClaims() {
  const app = new Hono()
  app.use('*', ssojet(TEST_OPTIONS))
  app.get('/admin', requiresAuth(), claimEquals('role', 'admin'), (c) => c.text('admin ok'))
  app.get('/reports', requiresAuth(), claimIncludes('permissions', 'read:reports'), (c) =>
    c.text('reports ok'),
  )
  return app
}

async function loginWith(
  app: ReturnType<typeof appWithClaims>,
  extraClaims: Record<string, unknown>,
) {
  const l = await app.request('/auth/login')
  const u = new URL(l.headers.get('location')!)
  mock.idTokenOverrides = { nonce: u.searchParams.get('nonce'), ...extraClaims }
  const cb = await app.request(`/auth/callback?code=c&state=${u.searchParams.get('state')}`, {
    headers: { cookie: cookieHeader(l.headers.getSetCookie()) },
  })
  return cookieHeader(cb.headers.getSetCookie())
}

describe('claimEquals', () => {
  it('allows a matching claim', async () => {
    const app = appWithClaims()
    const s = await loginWith(app, { role: 'admin' })
    expect((await app.request('/admin', { headers: { cookie: s } })).status).toBe(200)
  })
  it('forbids a non-matching claim', async () => {
    const app = appWithClaims()
    const s = await loginWith(app, { role: 'user' })
    expect((await app.request('/admin', { headers: { cookie: s } })).status).toBe(403)
  })
})

describe('claimIncludes', () => {
  it('allows when the array claim contains the value', async () => {
    const app = appWithClaims()
    const s = await loginWith(app, { permissions: ['read:reports', 'write:reports'] })
    expect((await app.request('/reports', { headers: { cookie: s } })).status).toBe(200)
  })
  it('allows when a space-delimited string claim contains the value', async () => {
    const app = appWithClaims()
    const s = await loginWith(app, { permissions: 'read:reports write:reports' })
    expect((await app.request('/reports', { headers: { cookie: s } })).status).toBe(200)
  })
  it('forbids when the value is absent', async () => {
    const app = appWithClaims()
    const s = await loginWith(app, { permissions: ['write:reports'] })
    expect((await app.request('/reports', { headers: { cookie: s } })).status).toBe(403)
  })
})
