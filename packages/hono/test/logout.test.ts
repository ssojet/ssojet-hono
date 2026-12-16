import { ConfigError, clearDiscoveryCache, clearJwksCache } from '@ssojet/server-js'
import { Hono } from 'hono'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { _resetClientCache } from '../src/config.js'
import {
  BodyTooLargeError,
  isAllowedLogoutRequest,
  parseTrustedOrigins,
  readLimitedBody,
  resetGetLogoutWarning,
} from '../src/logout.js'
import { ssojet } from '../src/middleware.js'
import type { SsojetOptions } from '../src/types.js'
import { cookieHeader, TEST_OPTIONS } from './helpers.js'
import { CLIENT_ID, createMockIdp, ISSUER, type MockIdp } from './mock-idp.js'

const APP = 'https://myapp.com'
const FORM = { 'content-type': 'application/x-www-form-urlencoded' }

let mock: MockIdp
let restore: () => void
let warn: ReturnType<typeof vi.spyOn>

beforeEach(async () => {
  clearDiscoveryCache()
  clearJwksCache()
  _resetClientCache()
  mock = await createMockIdp()
  restore = mock.install()
  resetGetLogoutWarning()
  warn = vi.spyOn(console, 'warn').mockImplementation(() => {})
})
afterEach(() => {
  restore()
  warn.mockRestore()
})

function buildApp(options: SsojetOptions = TEST_OPTIONS, setup?: (app: Hono) => void) {
  const app = new Hono()
  setup?.(app)
  app.use('*', ssojet(options))
  app.get('/', (c) => c.text('home'))
  return app
}

async function completeLogin(app: Hono): Promise<string> {
  const login = await app.request('/auth/login')
  const authUrl = new URL(login.headers.get('location')!)
  mock.idTokenOverrides = { nonce: authUrl.searchParams.get('nonce') }
  const cb = await app.request(
    `/auth/callback?code=auth-code&state=${authUrl.searchParams.get('state')}`,
    { headers: { cookie: cookieHeader(login.headers.getSetCookie()) } },
  )
  expect(cb.status).toBe(302)
  return cookieHeader(cb.headers.getSetCookie())
}

function sessionCleared(res: Response): boolean {
  return res.headers
    .getSetCookie()
    .some((c) => c.startsWith('__ssojet_session') && c.includes('Max-Age=0'))
}

function anySessionCookie(res: Response): boolean {
  return res.headers.getSetCookie().some((c) => c.startsWith('__ssojet_session'))
}

function post(app: Hono, path: string, headers: Record<string, string>, body?: BodyInit) {
  return app.request(path, { method: 'POST', headers, ...(body !== undefined ? { body } : {}) })
}

describe('isAllowedLogoutRequest', () => {
  it.each([
    [{ 'sec-fetch-site': 'same-origin' }, true],
    [{ 'sec-fetch-site': 'none' }, true],
    [{ 'sec-fetch-site': 'same-site' }, false],
    [{ 'sec-fetch-site': 'cross-site' }, false],
    [{ 'sec-fetch-site': 'cross-site', origin: APP }, false],
    [{ origin: APP }, true],
    [{ origin: 'https://myapp.com:443' }, true],
    [{ origin: 'https://evil.com' }, false],
    [{ origin: 'http://myapp.com' }, false],
    [{ origin: 'null' }, false],
    [{ origin: 'https://evil.com', referer: `${APP}/page` }, false],
    [{ referer: `${APP}/settings?x=1` }, true],
    [{ referer: 'https://evil.com/' }, false],
    [{ referer: 'not a url' }, false],
    [{}, false],
  ])('%j -> %s', (headers, expected) => {
    expect(isAllowedLogoutRequest(new Headers(headers), APP)).toBe(expected)
  })
})

describe('isAllowedLogoutRequest with trusted origins', () => {
  const SPA = 'https://spa.example.com'
  const trusted = new Set([SPA])
  it.each([
    [{ 'sec-fetch-site': 'cross-site', origin: SPA }, true],
    [{ 'sec-fetch-site': 'same-site', origin: SPA }, true],
    [{ 'sec-fetch-site': 'cross-site', origin: 'https://evil.com' }, false],
    [{ 'sec-fetch-site': 'cross-site' }, false],
    [{ 'sec-fetch-site': 'cross-site', origin: 'null' }, false],
    [{ 'sec-fetch-site': 'cross-site', origin: APP }, false],
    [{ origin: SPA }, true],
    [{ origin: APP }, true],
    [{ origin: 'https://evil.com' }, false],
    [{ referer: `${SPA}/account` }, true],
    [{ referer: 'https://evil.com/' }, false],
    [{}, false],
  ])('%j -> %s', (headers, expected) => {
    expect(isAllowedLogoutRequest(new Headers(headers), APP, trusted)).toBe(expected)
  })
})

describe('parseTrustedOrigins', () => {
  it('accepts https origins and loopback http origins', () => {
    const list = [
      'https://app.example.com',
      'https://app.example.com:8443',
      'http://localhost:5173',
      'http://127.0.0.1:3000',
      'http://[::1]:8080',
    ]
    expect([...parseTrustedOrigins(list)]).toEqual(list)
  })

  it('accepts an absent or empty list', () => {
    expect(parseTrustedOrigins(undefined).size).toBe(0)
    expect(parseTrustedOrigins([]).size).toBe(0)
  })

  it.each([
    'https://app.example.com/',
    'https://app.example.com/path',
    'https://app.example.com?x=1',
    'https://user:pw@app.example.com',
    'http://app.example.com',
    'HTTPS://APP.EXAMPLE.COM',
    'app.example.com',
    'not a url',
    '',
    'ftp://app.example.com',
  ])('rejects %j with ConfigError naming it', (entry) => {
    expect(() => parseTrustedOrigins([entry])).toThrow(ConfigError)
    expect(() => parseTrustedOrigins([entry])).toThrow(
      `logout.trustedOrigins: ${JSON.stringify(entry)} is not an origin`,
    )
  })

  it('makes ssojet() throw at construction', () => {
    expect(() =>
      ssojet({ ...TEST_OPTIONS, logout: { trustedOrigins: ['https://a.com/x'] } }),
    ).toThrow(ConfigError)
  })
})

describe('readLimitedBody', () => {
  function streamed(parts: string[]): Request {
    const enc = new TextEncoder()
    const body = new ReadableStream<Uint8Array>({
      start(controller) {
        for (const p of parts) controller.enqueue(enc.encode(p))
        controller.close()
      },
    })
    return new Request('https://x/', { method: 'POST', body, duplex: 'half' } as RequestInit)
  }

  it('reads a body under the limit', async () => {
    await expect(readLimitedBody(streamed(['ab', 'c']), 10)).resolves.toBe('abc')
  })

  it('reads an absent body as empty', async () => {
    await expect(readLimitedBody(new Request('https://x/'), 10)).resolves.toBe('')
  })

  it('rejects a declared Content-Length over the limit without reading', async () => {
    const req = new Request('https://x/', {
      method: 'POST',
      headers: { 'content-length': '11' },
      body: 'x',
    })
    await expect(readLimitedBody(req, 10)).rejects.toBeInstanceOf(BodyTooLargeError)
  })

  it('rejects a streamed body once it passes the limit', async () => {
    await expect(readLimitedBody(streamed(['123456', '7890123']), 10)).rejects.toBeInstanceOf(
      BodyTooLargeError,
    )
  })
})

/** GET turned off: POST is the only way to log out, and it is origin-checked. */
const STRICT: SsojetOptions = { ...TEST_OPTIONS, logout: { allowGet: false } }

function strictApp(setup?: (app: Hono) => void) {
  return buildApp(STRICT, setup)
}

describe('POST /auth/logout with allowGet: false', () => {
  it.each([
    ['Sec-Fetch-Site: same-origin', { 'sec-fetch-site': 'same-origin' }],
    ['Sec-Fetch-Site: none', { 'sec-fetch-site': 'none' }],
    ['a same-origin Origin', { origin: APP }],
    ['a same-origin Referer', { referer: `${APP}/account` }],
  ])('logs out and redirects 303 with %s', async (_name, headers) => {
    const app = strictApp()
    const session = await completeLogin(app)
    const res = await post(app, '/auth/logout', { ...headers, cookie: session })
    expect(res.status).toBe(303)
    expect(res.headers.get('location')).toBe(`${APP}/`)
    expect(res.headers.get('cache-control')).toBe('no-store')
    expect(sessionCleared(res)).toBe(true)
    expect(
      res.headers
        .getSetCookie()
        .some((c) => c.startsWith('__ssojet_tx=') && c.includes('Max-Age=0')),
    ).toBe(true)
  })

  it.each([
    ['a cross-site Origin', { origin: 'https://evil.com' }],
    ['Sec-Fetch-Site: cross-site', { 'sec-fetch-site': 'cross-site' }],
    ['Sec-Fetch-Site: same-site', { 'sec-fetch-site': 'same-site' }],
    ['Origin: null', { origin: 'null' }],
    ['a cross-site Referer', { referer: 'https://evil.com/page' }],
    ['no origin headers', {}],
  ])('refuses %s with 403 and leaves the session alone', async (_name, headers) => {
    const app = strictApp()
    const session = await completeLogin(app)
    const res = await post(
      app,
      '/auth/logout',
      { ...headers, ...FORM, cookie: session },
      'returnTo=%2Fbye',
    )
    expect(res.status).toBe(403)
    expect(await res.json()).toEqual({ error: 'forbidden' })
    expect(res.headers.get('location')).toBeNull()
    expect(anySessionCookie(res)).toBe(false)
    const me = await app.request('/auth/session', { headers: { cookie: session } })
    expect((await me.json()).isAuthenticated).toBe(true)
  })

  it('reads returnTo from a urlencoded form field', async () => {
    const res = await post(
      strictApp(),
      '/auth/logout',
      { origin: APP, ...FORM },
      'returnTo=%2Fgoodbye',
    )
    expect(res.status).toBe(303)
    expect(res.headers.get('location')).toBe(`${APP}/goodbye`)
  })

  it('reads returnTo from the query string', async () => {
    const res = await post(strictApp(), '/auth/logout?returnTo=%2Fgoodbye', { origin: APP })
    expect(res.headers.get('location')).toBe(`${APP}/goodbye`)
  })

  it('prefers the form field over the query string', async () => {
    const res = await post(
      strictApp(),
      '/auth/logout?returnTo=%2Fquery',
      { origin: APP, ...FORM },
      'returnTo=%2Fform',
    )
    expect(res.headers.get('location')).toBe(`${APP}/form`)
  })

  it('uses a body an earlier middleware already parsed', async () => {
    const app = strictApp((a) =>
      a.use('*', async (c, next) => {
        await c.req.parseBody()
        await next()
      }),
    )
    const res = await post(app, '/auth/logout', { origin: APP, ...FORM }, 'returnTo=%2Fparsed')
    expect(res.status).toBe(303)
    expect(res.headers.get('location')).toBe(`${APP}/parsed`)
  })

  it('ignores a body consumed outside Hono that cannot be re-parsed', async () => {
    const app = strictApp((a) =>
      a.use('*', async (c, next) => {
        await c.req.raw.text()
        await next()
      }),
    )
    const res = await post(
      app,
      '/auth/logout?returnTo=%2Fq',
      { origin: APP, ...FORM },
      'returnTo=%2Ff',
    )
    expect(res.status).toBe(303)
    expect(res.headers.get('location')).toBe(`${APP}/q`)
  })

  it.each(['https://evil.com', '//evil.com', '/\\evil.com', 'javascript:alert(1)'])(
    'collapses a hostile returnTo (%s) to /',
    async (returnTo) => {
      const form = await post(
        strictApp(),
        '/auth/logout',
        { origin: APP, ...FORM },
        new URLSearchParams({ returnTo }).toString(),
      )
      expect(form.status).toBe(303)
      expect(form.headers.get('location')).toBe(`${APP}/`)
      const query = await post(strictApp(), `/auth/logout?${new URLSearchParams({ returnTo })}`, {
        origin: APP,
      })
      expect(query.headers.get('location')).toBe(`${APP}/`)
    },
  )

  it('ignores a repeated returnTo form field', async () => {
    const res = await post(
      strictApp(),
      '/auth/logout',
      { origin: APP, ...FORM },
      'returnTo=%2Fa&returnTo=%2Fb',
    )
    expect(res.headers.get('location')).toBe(`${APP}/`)
  })

  it('accepts an empty body and a non-form body', async () => {
    const empty = await post(strictApp(), '/auth/logout', { origin: APP })
    expect(empty.status).toBe(303)
    const json = await post(
      strictApp(),
      '/auth/logout',
      { origin: APP, 'content-type': 'application/json' },
      JSON.stringify({ returnTo: '/ignored' }),
    )
    expect(json.status).toBe(303)
    expect(json.headers.get('location')).toBe(`${APP}/`)
  })

  it('refuses a form body over the size cap with 413', async () => {
    const res = await post(
      strictApp(),
      '/auth/logout',
      { origin: APP, ...FORM },
      `returnTo=%2Fx&pad=${'a'.repeat(5000)}`,
    )
    expect(res.status).toBe(413)
    expect(anySessionCookie(res)).toBe(false)
  })

  it('redirects to the IdP end_session_endpoint when advertised', async () => {
    mock.supportsEndSession = true
    const app = strictApp()
    const session = await completeLogin(app)
    const res = await post(
      app,
      '/auth/logout',
      { origin: APP, ...FORM, cookie: session },
      'returnTo=%2Fbye',
    )
    expect(res.status).toBe(303)
    const url = new URL(res.headers.get('location')!)
    expect(`${url.origin}${url.pathname}`).toBe(`${ISSUER}oidc/logout`)
    expect(url.searchParams.get('post_logout_redirect_uri')).toBe(`${APP}/bye`)
    expect(url.searchParams.get('client_id')).toBe(CLIENT_ID)
    expect(url.searchParams.get('id_token_hint')).toBeTruthy()
  })

  it('does not print the GET deprecation warning', async () => {
    await post(strictApp(), '/auth/logout', { origin: APP })
    expect(warn).not.toHaveBeenCalled()
  })
})

describe('POST /auth/logout with allowGet: false and trustedOrigins', () => {
  const SPA = 'https://spa.example.com'
  const options: SsojetOptions = {
    ...TEST_OPTIONS,
    logout: { allowGet: false, trustedOrigins: [SPA] },
  }

  it.each([
    [
      'Sec-Fetch-Site: cross-site and a trusted Origin',
      { 'sec-fetch-site': 'cross-site', origin: SPA },
    ],
    [
      'Sec-Fetch-Site: same-site and a trusted Origin',
      { 'sec-fetch-site': 'same-site', origin: SPA },
    ],
    ['a trusted Origin alone', { origin: SPA }],
    ['a trusted Referer alone', { referer: `${SPA}/account` }],
  ])('logs out and redirects 303 with %s', async (_name, headers) => {
    const app = buildApp(options)
    const session = await completeLogin(app)
    const res = await post(app, '/auth/logout?returnTo=%2Fbye', { ...headers, cookie: session })
    expect(res.status).toBe(303)
    expect(res.headers.get('location')).toBe(`${APP}/bye`)
    expect(sessionCleared(res)).toBe(true)
  })

  it.each([
    [
      'Sec-Fetch-Site: cross-site and an untrusted Origin',
      { 'sec-fetch-site': 'cross-site', origin: 'https://evil.com' },
    ],
    ['Sec-Fetch-Site: cross-site without Origin', { 'sec-fetch-site': 'cross-site' }],
    ['an untrusted Origin', { origin: 'https://evil.com' }],
  ])('refuses %s with 403 and leaves the session alone', async (_name, headers) => {
    const app = buildApp(options)
    const session = await completeLogin(app)
    const res = await post(app, '/auth/logout', { ...headers, cookie: session })
    expect(res.status).toBe(403)
    expect(anySessionCookie(res)).toBe(false)
  })
})

/**
 * The response origin/main gives for any method on /auth/logout: the legacy
 * handler, 302, returnTo from the query only, no Cache-Control set by the SDK.
 */
async function expectLegacyLogout(res: Response, location: string) {
  expect(res.status).toBe(302)
  expect(res.headers.get('location')).toBe(location)
  expect(res.headers.get('cache-control')).toBeNull()
  expect(sessionCleared(res)).toBe(true)
  expect(
    res.headers.getSetCookie().some((c) => c.startsWith('__ssojet_tx=') && c.includes('Max-Age=0')),
  ).toBe(true)
  expect(await res.text()).toBe('')
}

describe('POST /auth/logout with default options', () => {
  it.each([
    ['a cross-origin POST', { origin: 'https://evil.com', 'sec-fetch-site': 'cross-site' }],
    ['a header-less POST', {}],
    ['a same-origin POST', { origin: APP }],
  ])('backward compatibility: %s logs out exactly as before', async (_name, headers) => {
    const app = buildApp()
    const session = await completeLogin(app)
    const res = await post(app, '/auth/logout?returnTo=%2Fbye', { ...headers, cookie: session })
    await expectLegacyLogout(res, `${APP}/bye`)
    const me = await app.request('/auth/session', {
      headers: { cookie: cookieHeader(res.headers.getSetCookie()) },
    })
    expect((await me.json()).isAuthenticated).toBe(false)
  })

  it('backward compatibility: ignores the body and reads returnTo from the query only', async () => {
    const res = await post(
      buildApp(),
      '/auth/logout?returnTo=%2Fquery',
      { ...FORM },
      'returnTo=%2Fform',
    )
    await expectLegacyLogout(res, `${APP}/query`)
  })

  it('backward compatibility: does not cap the body', async () => {
    const res = await post(buildApp(), '/auth/logout', { ...FORM }, `pad=${'a'.repeat(10_000)}`)
    expect(res.status).toBe(302)
  })

  it.each(['https://evil.com', '//evil.com', 'javascript:alert(1)'])(
    'still collapses a hostile query returnTo (%s) to /',
    async (returnTo) => {
      const res = await post(buildApp(), `/auth/logout?${new URLSearchParams({ returnTo })}`, {})
      expect(res.headers.get('location')).toBe(`${APP}/`)
    },
  )

  it('does not print the GET deprecation warning', async () => {
    await post(buildApp({ ...TEST_OPTIONS, logout: { warnOnGet: true } }), '/auth/logout', {})
    expect(warn).not.toHaveBeenCalled()
  })
})

describe('GET /auth/logout', () => {
  it('backward compatibility: still logs out by default', async () => {
    const app = buildApp()
    const session = await completeLogin(app)
    const res = await app.request('/auth/logout?returnTo=%2Fbye', { headers: { cookie: session } })
    expect(res.status).toBe(302)
    expect(res.headers.get('location')).toBe(`${APP}/bye`)
    expect(sessionCleared(res)).toBe(true)
  })

  it('answers 405 with Allow: POST when allowGet is false, leaving the session alone', async () => {
    const app = buildApp({ ...TEST_OPTIONS, logout: { allowGet: false } })
    const session = await completeLogin(app)
    const res = await app.request('/auth/logout', { headers: { cookie: session } })
    expect(res.status).toBe(405)
    expect(res.headers.get('allow')).toBe('POST')
    expect(res.headers.get('location')).toBeNull()
    expect(anySessionCookie(res)).toBe(false)
    expect(warn).not.toHaveBeenCalled()
  })

  it('prints nothing by default', async () => {
    const app = buildApp()
    const session = await completeLogin(app)
    const res = await app.request('/auth/logout', { headers: { cookie: session } })
    expect(res.status).toBe(302)
    expect(warn).not.toHaveBeenCalled()
  })

  it('warns once per process with warnOnGet: true, with no user data', async () => {
    const options = { ...TEST_OPTIONS, logout: { warnOnGet: true } }
    const app = buildApp(options)
    const session = await completeLogin(app)
    await app.request('/auth/logout?returnTo=%2Fsecret-path', { headers: { cookie: session } })
    await app.request('/auth/logout')
    await buildApp(options).request('/auth/logout')
    expect(warn).toHaveBeenCalledTimes(1)
    const message = String(warn.mock.calls[0]?.[0])
    expect(message).toContain('[@ssojet/hono]')
    expect(message).toContain('deprecated')
    expect(message).toContain('allowGet: false')
    expect(message).not.toContain('secret-path')
    expect(message).not.toContain('__ssojet_session')
  })

  it('stays silent with warnOnGet: false', async () => {
    const res = await buildApp({ ...TEST_OPTIONS, logout: { warnOnGet: false } }).request(
      '/auth/logout',
    )
    expect(res.status).toBe(302)
    expect(warn).not.toHaveBeenCalled()
  })
})
