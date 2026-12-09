import { chunkValue, joinChunks, MAX_COOKIE_BYTES } from '@ssojet/server-js'
import type { Context } from 'hono'
import { deleteCookie, getCookie, setCookie } from 'hono/cookie'

export const SESSION_COOKIE = '__ssojet_session'
export const TX_COOKIE = '__ssojet_tx'
const TX_MAX_AGE_SEC = 600

interface BaseCookieOpts {
  httpOnly: true
  sameSite: 'Lax'
  path: '/'
  secure: boolean
}

function base(secure: boolean): BaseCookieOpts {
  return { httpOnly: true, sameSite: 'Lax', path: '/', secure }
}

/**
 * Indices of chunk cookies (`__ssojet_session.N`) the browser actually sent.
 * We only ever clear cookies that are present — Hono's `deleteCookie` emits a
 * Set-Cookie header unconditionally, so proactively clearing a fixed range
 * would bloat every response with dozens of useless headers.
 */
function presentChunkIndices(c: Context): number[] {
  const all = getCookie(c)
  const out: number[] = []
  for (const name of Object.keys(all)) {
    const m = name.match(/^__ssojet_session\.(\d+)$/)
    if (m) out.push(Number(m[1]))
  }
  return out
}

export function writeSessionCookie(
  c: Context,
  sealed: string,
  opts: { secure: boolean; ttlSec: number },
): void {
  const chunks = chunkValue(sealed)
  const present = presentChunkIndices(c)

  const [first] = chunks
  if (chunks.length === 1 && first !== undefined) {
    setCookie(c, SESSION_COOKIE, first, { ...base(opts.secure), maxAge: opts.ttlSec })
    for (const i of present) deleteCookie(c, `${SESSION_COOKIE}.${i}`, { path: '/' })
    return
  }

  if (getCookie(c, SESSION_COOKIE) !== undefined) deleteCookie(c, SESSION_COOKIE, { path: '/' })
  chunks.forEach((chunk, i) => {
    setCookie(c, `${SESSION_COOKIE}.${i}`, chunk, { ...base(opts.secure), maxAge: opts.ttlSec })
  })
  for (const i of present) {
    if (i >= chunks.length) deleteCookie(c, `${SESSION_COOKIE}.${i}`, { path: '/' })
  }
}

export function readSessionCookie(c: Context): string | undefined {
  const solo = getCookie(c, SESSION_COOKIE)
  if (solo !== undefined) return solo
  const all = getCookie(c)
  const chunks: string[] = []
  for (let i = 0; ; i++) {
    const part = all[`${SESSION_COOKIE}.${i}`]
    if (part === undefined) break
    chunks.push(part)
  }
  return chunks.length > 0 ? joinChunks(chunks) : undefined
}

export function clearSessionCookie(c: Context): void {
  deleteCookie(c, SESSION_COOKIE, { path: '/' })
  for (const i of presentChunkIndices(c)) deleteCookie(c, `${SESSION_COOKIE}.${i}`, { path: '/' })
}

export function writeTransactionCookie(
  c: Context,
  sealed: string,
  opts: { secure: boolean },
): void {
  setCookie(c, TX_COOKIE, sealed, { ...base(opts.secure), maxAge: TX_MAX_AGE_SEC })
}

export function readTransactionCookie(c: Context): string | undefined {
  return getCookie(c, TX_COOKIE)
}

export function clearTransactionCookie(c: Context): void {
  deleteCookie(c, TX_COOKIE, { path: '/' })
}

export { MAX_COOKIE_BYTES }
