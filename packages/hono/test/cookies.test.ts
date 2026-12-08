import { MAX_COOKIE_BYTES } from '@ssojet/server-js'
import { Hono } from 'hono'
import { describe, expect, it } from 'vitest'
import {
  clearSessionCookie,
  clearTransactionCookie,
  readSessionCookie,
  readTransactionCookie,
  SESSION_COOKIE,
  TX_COOKIE,
  writeSessionCookie,
  writeTransactionCookie,
} from '../src/cookies.js'

function app() {
  return new Hono()
}

describe('session cookie', () => {
  it('writes a small session as a single cookie with the right attributes', async () => {
    const a = app()
    a.get('/', (c) => {
      writeSessionCookie(c, 'sealed-value', { secure: true, ttlSec: 3600 })
      return c.text('ok')
    })
    const res = await a.request('/')
    const setCookies = res.headers.getSetCookie()
    expect(setCookies.length).toBe(1)
    const cookie = setCookies[0]!
    expect(cookie).toContain(`${SESSION_COOKIE}=sealed-value`)
    expect(cookie).toContain('HttpOnly')
    expect(cookie).toContain('SameSite=Lax')
    expect(cookie).toContain('Path=/')
    expect(cookie).toContain('Secure')
  })

  it('omits Secure when not secure', async () => {
    const a = app()
    a.get('/', (c) => {
      writeSessionCookie(c, 'v', { secure: false, ttlSec: 3600 })
      return c.text('ok')
    })
    const cookie = (await a.request('/')).headers.getSetCookie()[0]!
    expect(cookie).not.toContain('Secure')
  })

  it('splits an oversized session across numbered chunk cookies and reads it back', async () => {
    const big = 'x'.repeat(MAX_COOKIE_BYTES * 2 + 10)
    const a = app()
    a.get('/set', (c) => {
      writeSessionCookie(c, big, { secure: true, ttlSec: 3600 })
      return c.text('ok')
    })
    a.get('/get', (c) => c.text(readSessionCookie(c) ?? 'MISSING'))

    const setRes = await a.request('/set')
    const cookies = setRes.headers.getSetCookie()
    expect(cookies.length).toBe(3) // .0 .1 .2
    // Reassemble the cookie header a browser would send back:
    const header = cookies.map((c) => c.split(';')[0]).join('; ')
    const getRes = await a.request('/get', { headers: { cookie: header } })
    expect(await getRes.text()).toBe(big)
  })

  it('reads a single unchunked session cookie', async () => {
    const a = app()
    a.get('/get', (c) => c.text(readSessionCookie(c) ?? 'MISSING'))
    const res = await a.request('/get', { headers: { cookie: `${SESSION_COOKIE}=solo` } })
    expect(await res.text()).toBe('solo')
  })

  it('returns undefined when no session cookie is present', async () => {
    const a = app()
    a.get('/get', (c) => c.json({ v: readSessionCookie(c) ?? null }))
    expect(await (await a.request('/get')).json()).toEqual({ v: null })
  })

  it('clears the base cookie and a range of chunk cookies', async () => {
    const a = app()
    a.get('/', (c) => {
      clearSessionCookie(c)
      return c.text('ok')
    })
    const cookies = (await a.request('/')).headers.getSetCookie()
    // base + a few chunk slots, all Max-Age=0
    expect(cookies.some((c) => c.startsWith(`${SESSION_COOKIE}=`))).toBe(true)
    expect(cookies.every((c) => c.includes('Max-Age=0'))).toBe(true)
  })
})

describe('transaction cookie', () => {
  it('writes and reads the tx cookie with a short maxAge', async () => {
    const a = app()
    a.get('/set', (c) => {
      writeTransactionCookie(c, 'tx-sealed', { secure: true })
      return c.text('ok')
    })
    a.get('/get', (c) => c.text(readTransactionCookie(c) ?? 'MISSING'))
    const setCookie = (await a.request('/set')).headers.getSetCookie()[0]!
    expect(setCookie).toContain(`${TX_COOKIE}=tx-sealed`)
    expect(setCookie).toContain('Max-Age=600')
    const got = await a.request('/get', { headers: { cookie: `${TX_COOKIE}=tx-sealed` } })
    expect(await got.text()).toBe('tx-sealed')
  })

  it('clears the tx cookie', async () => {
    const a = app()
    a.get('/', (c) => {
      clearTransactionCookie(c)
      return c.text('ok')
    })
    const cookie = (await a.request('/')).headers.getSetCookie()[0]!
    expect(cookie).toContain(`${TX_COOKIE}=`)
    expect(cookie).toContain('Max-Age=0')
  })
})
