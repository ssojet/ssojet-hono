import { clearDiscoveryCache, clearJwksCache } from '@ssojet/server-js'
import { Hono } from 'hono'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { _resetClientCache } from '../src/config.js'
import { ssojet } from '../src/middleware.js'
import { cookieHeader, TEST_OPTIONS } from './helpers.js'
import { createMockIdp, ISSUER, type MockIdp } from './mock-idp.js'

/** Inline app — needs only ssojet() plus a /me route for the auth-check test. */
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

/** Drive login → capture state+tx → issue matching nonce → callback. Returns the session cookie header. */
async function completeLogin(app: ReturnType<typeof buildTestApp>, returnTo = '/dashboard') {
  const login = await app.request(`/auth/login?returnTo=${encodeURIComponent(returnTo)}`)
  const authUrl = new URL(login.headers.get('location')!)
  const state = authUrl.searchParams.get('state')!
  const nonce = authUrl.searchParams.get('nonce')!
  mock.idTokenOverrides = { nonce } // IdP stamps the matching nonce
  const txHeader = cookieHeader(login.headers.getSetCookie())
  const cb = await app.request(`/auth/callback?code=auth-code&state=${state}`, {
    headers: { cookie: txHeader },
  })
  return { cb, sessionHeader: cookieHeader(cb.headers.getSetCookie()) }
}

describe('full login flow', () => {
  it('completes the callback, sets a session cookie, and redirects to returnTo', async () => {
    const app = buildTestApp()
    const { cb } = await completeLogin(app, '/dashboard')
    expect(cb.status).toBe(302)
    expect(cb.headers.get('location')).toBe('/dashboard')
    expect(cb.headers.getSetCookie().some((c) => c.startsWith('__ssojet_session'))).toBe(true)
    // tx cookie cleared:
    expect(
      cb.headers
        .getSetCookie()
        .some((c) => c.startsWith('__ssojet_tx=') && c.includes('Max-Age=0')),
    ).toBe(true)
  })

  it('authenticates subsequent requests carrying the session cookie', async () => {
    const app = buildTestApp()
    const { sessionHeader } = await completeLogin(app)
    const me = await app.request('/me', { headers: { cookie: sessionHeader } })
    expect(await me.json()).toEqual({
      user: expect.objectContaining({ sub: 'user-1' }),
      auth: true,
    })
  })

  it('rejects a forged state with 400 and no session cookie', async () => {
    const app = buildTestApp()
    const login = await app.request('/auth/login')
    const txHeader = cookieHeader(login.headers.getSetCookie())
    const cb = await app.request('/auth/callback?code=auth-code&state=forged', {
      headers: { cookie: txHeader },
    })
    expect(cb.status).toBe(400)
    expect(await cb.json()).toEqual({ error: 'authentication_failed' })
    expect(
      cb.headers
        .getSetCookie()
        .some((c) => c.startsWith('__ssojet_session') && !c.includes('Max-Age=0')),
    ).toBe(false)
  })

  it('does not echo attacker-supplied error_description', async () => {
    const app = buildTestApp()
    const cb = await app.request(
      '/auth/callback?error=access_denied&error_description=<script>alert(1)</script>',
    )
    expect(cb.status).toBe(400)
    const text = await cb.text()
    expect(text).not.toContain('<script>')
    expect(text).not.toContain('access_denied')
  })
})

describe('logout', () => {
  it('clears the session cookie and redirects (local-only when no end_session_endpoint)', async () => {
    const app = buildTestApp()
    const { sessionHeader } = await completeLogin(app)
    const out = await app.request('/auth/logout?returnTo=/bye', {
      headers: { cookie: sessionHeader },
    })
    expect(out.status).toBe(302)
    expect(out.headers.get('location')).toBe('https://myapp.com/bye')
    expect(
      out.headers
        .getSetCookie()
        .some((c) => c.startsWith('__ssojet_session') && c.includes('Max-Age=0')),
    ).toBe(true)
  })

  it('redirects to the IdP end_session_endpoint once discovery advertises it', async () => {
    mock.supportsEndSession = true
    clearDiscoveryCache()
    const app = buildTestApp()
    const { sessionHeader } = await completeLogin(app)
    clearDiscoveryCache() // force re-discovery with end_session now present
    const out = await app.request('/auth/logout?returnTo=/bye', {
      headers: { cookie: sessionHeader },
    })
    const loc = new URL(out.headers.get('location')!)
    expect(loc.origin + loc.pathname).toBe(`${ISSUER}oidc/logout`)
    expect(loc.searchParams.get('post_logout_redirect_uri')).toBe('https://myapp.com/bye')
    expect(loc.searchParams.get('id_token_hint')).toBeTruthy()
  })
})
