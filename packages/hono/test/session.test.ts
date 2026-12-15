import { clearDiscoveryCache, clearJwksCache } from '@ssojet/server-js'
import { Hono } from 'hono'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { _resetClientCache } from '../src/config.js'
import { ssojet } from '../src/middleware.js'
import { cookieHeader, TEST_OPTIONS } from './helpers.js'
import { createMockIdp, type MockIdp } from './mock-idp.js'

function buildTestApp() {
  const app = new Hono()
  app.use('*', ssojet(TEST_OPTIONS))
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

async function signIn(app: ReturnType<typeof buildTestApp>) {
  const login = await app.request('/auth/login')
  const authUrl = new URL(login.headers.get('location')!)
  mock.idTokenOverrides = { nonce: authUrl.searchParams.get('nonce')! }
  const cb = await app.request(
    `/auth/callback?code=auth-code&state=${authUrl.searchParams.get('state')!}`,
    { headers: { cookie: cookieHeader(login.headers.getSetCookie()) } },
  )
  return cookieHeader(cb.headers.getSetCookie())
}

describe('GET /auth/session', () => {
  it('answers 200 signed-out JSON when there is no cookie', async () => {
    const res = await buildTestApp().request('/auth/session')
    expect(res.status).toBe(200)
    expect(res.headers.get('content-type')).toContain('application/json')
    expect(await res.json()).toEqual({ isAuthenticated: false, user: null })
  })

  it('returns the signed-in user, claims and expiresAt', async () => {
    const app = buildTestApp()
    const cookie = await signIn(app)
    const res = await app.request('/auth/session', { headers: { cookie } })
    expect(res.status).toBe(200)
    const body = await res.json()
    expect(body.isAuthenticated).toBe(true)
    expect(body.user).toMatchObject({ sub: 'user-1', email: 'user@example.com', name: 'Test User' })
    expect(body.user.claims).toMatchObject({ sub: 'user-1', email: 'user@example.com' })
    expect(typeof body.expiresAt).toBe('number')
    expect(body.expiresAt).toBeGreaterThan(Math.floor(Date.now() / 1000))
  })

  it('never returns a token or protocol claim', async () => {
    const app = buildTestApp()
    const cookie = await signIn(app)
    const res = await app.request('/auth/session', { headers: { cookie } })
    const text = await res.text()
    expect(text).not.toContain(mock.tokenResponse.access_token as string)
    if (mock.tokenResponse.refresh_token) {
      expect(text).not.toContain(mock.tokenResponse.refresh_token as string)
    }
    expect(text).not.toMatch(/eyJ[\w-]+\.[\w-]+\./) // no JWT of any kind (ID token)
    for (const key of [
      'accessToken',
      'refreshToken',
      'idToken',
      'access_token',
      'id_token',
      'nonce',
    ]) {
      expect(text).not.toContain(`"${key}"`)
    }
  })

  it('is never cached', async () => {
    const res = await buildTestApp().request('/auth/session')
    expect(res.headers.get('cache-control')).toContain('no-store')
    expect(res.headers.get('vary')).toContain('Cookie')
  })

  it('treats a tampered session cookie as signed out', async () => {
    const app = buildTestApp()
    const cookie = await signIn(app)
    const tampered = cookie.replace(/(__ssojet_session[^=]*=)([^;]{10})/, '$1AAAAAAAAAA')
    const res = await app.request('/auth/session', { headers: { cookie: tampered } })
    expect(res.status).toBe(200)
    expect(await res.json()).toEqual({ isAuthenticated: false, user: null })
  })

  it('treats a cookie sealed with another key as signed out', async () => {
    const app = buildTestApp()
    const cookie = await signIn(app)
    _resetClientCache()
    const other = new Hono()
    other.use(
      '*',
      ssojet({ ...TEST_OPTIONS, sessionSecrets: ['another-secret-of-at-least-32-chars!!'] }),
    )
    const res = await other.request('/auth/session', { headers: { cookie } })
    expect(await res.json()).toEqual({ isAuthenticated: false, user: null })
  })

  it('refuses methods other than GET and HEAD', async () => {
    const res = await buildTestApp().request('/auth/session', { method: 'POST' })
    expect(res.status).toBe(405)
    expect(res.headers.get('allow')).toBe('GET, HEAD')
  })

  it('does not set or change any cookie', async () => {
    const app = buildTestApp()
    const cookie = await signIn(app)
    const res = await app.request('/auth/session', { headers: { cookie } })
    expect(res.headers.getSetCookie()).toEqual([])
  })
})

describe('GET /auth/login routing params', () => {
  it('forwards connection_id, the parameter SSOJet routes on', async () => {
    const res = await buildTestApp().request('/auth/login?connection_id=conn_123')
    const loc = new URL(res.headers.get('location')!)
    expect(loc.searchParams.get('connection_id')).toBe('conn_123')
  })

  it('does not forward parameters outside the allowlist', async () => {
    const res = await buildTestApp().request('/auth/login?redirect_uri=https://evil.example&foo=1')
    const loc = new URL(res.headers.get('location')!)
    expect(loc.searchParams.get('redirect_uri')).toBe('https://myapp.com/auth/callback')
    expect(loc.searchParams.get('foo')).toBeNull()
  })
})
