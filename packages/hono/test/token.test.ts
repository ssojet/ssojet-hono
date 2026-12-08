import { clearDiscoveryCache, clearJwksCache } from '@ssojet/server-js'
import { Hono } from 'hono'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { _resetClientCache } from '../src/config.js'
import { requiresAuth } from '../src/guards.js'
import { ssojet } from '../src/middleware.js'
import { getAccessToken } from '../src/token.js'
import { cookieHeader, TEST_OPTIONS } from './helpers.js'
import { createMockIdp, type MockIdp } from './mock-idp.js'

/** Inline app — ssojet() plus a /token route behind requiresAuth that calls getAccessToken. */
function buildTestApp() {
  const app = new Hono()
  app.use('*', ssojet(TEST_OPTIONS))
  app.get('/token', requiresAuth(), async (c) => c.json({ accessToken: await getAccessToken(c) }))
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

describe('getAccessToken', () => {
  it('returns the current access token when it is still valid', async () => {
    const app = buildTestApp()
    const session = await login(app)
    const res = await app.request('/token', { headers: { cookie: session } })
    expect(await res.json()).toEqual({ accessToken: 'at-1' })
    // No new token endpoint call beyond the initial code exchange:
    expect(mock.calls.filter((c) => c.url.endsWith('/oauth2/token')).length).toBe(1)
  })

  it('refreshes when the token is near expiry and rewrites the session cookie', async () => {
    // Force the minted session to look already-expired by setting expires_in negative.
    mock.tokenResponse = {
      access_token: 'at-1',
      refresh_token: 'rt-1',
      token_type: 'Bearer',
      expires_in: -10,
    }
    const app = buildTestApp()
    const session = await login(app)
    // Next refresh returns a rotated access token.
    mock.tokenResponse = {
      access_token: 'at-2',
      refresh_token: 'rt-2',
      token_type: 'Bearer',
      expires_in: 3600,
    }
    const res = await app.request('/token', { headers: { cookie: session } })
    expect(await res.json()).toEqual({ accessToken: 'at-2' })
    // A fresh session cookie is issued reflecting the rotated tokens:
    expect(res.headers.getSetCookie().some((c) => c.startsWith('__ssojet_session'))).toBe(true)
  })
})
