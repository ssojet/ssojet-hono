/**
 * Logout request checks shared by the GET and POST `/auth/logout` routes.
 * Web-standard APIs only (Headers, ReadableStream, TextDecoder), so this runs
 * on Workers, Deno, Bun and Node alike.
 *
 * POST logout is protected against cross-site request forgery by origin
 * verification, the standard defence described in the OWASP CSRF Prevention
 * Cheat Sheet ("Verifying Origin With Standard Headers" and "Fetch Metadata"):
 *
 * 1. `Sec-Fetch-Site`, set by the browser and not settable by page script.
 *    `same-origin` (a form on this app) and `none` (typed or bookmarked by the
 *    user) are accepted. Any other value (`same-site`, `cross-site`) is refused.
 * 2. Otherwise `Origin`, which must equal the origin of the configured app base
 *    URL. `Origin: null` (sandboxed frames, some redirects) is refused.
 * 3. Only when both are absent (older browsers), `Referer` must be same-origin.
 * 4. Anything else is refused with 403 and the session is left untouched.
 *
 * A logout needs no token or JSON body, so a plain HTML form works.
 */

/** Largest form body read when looking for `returnTo`. Larger bodies get 413. */
export const MAX_LOGOUT_BODY_BYTES = 4096

/** Thrown by readLimitedBody when the body is larger than the limit. */
export class BodyTooLargeError extends Error {}

function originOf(value: string): string | undefined {
  try {
    return new URL(value).origin
  } catch {
    return undefined
  }
}

/**
 * True when the request comes from the app's own origin. `appOrigin` is the
 * origin of the configured `appBaseUrl`.
 */
export function isSameOriginRequest(headers: Headers, appOrigin: string): boolean {
  const fetchSite = headers.get('sec-fetch-site')
  if (fetchSite !== null) {
    return fetchSite === 'same-origin' || fetchSite === 'none'
  }
  const origin = headers.get('origin')
  if (origin !== null) {
    return origin !== 'null' && originOf(origin) === appOrigin
  }
  const referer = headers.get('referer')
  if (referer !== null) {
    return originOf(referer) === appOrigin
  }
  return false
}

let getWarningShown = false

/**
 * Warns once per process (or isolate) that `GET /auth/logout` is deprecated.
 * Contains no request or user data.
 */
export function warnGetLogoutOnce(): void {
  if (getWarningShown) return
  getWarningShown = true
  console.warn(
    '[@ssojet/hono] GET /auth/logout is deprecated and will be disabled by default in the ' +
      'next major version. Log out with a POST form instead, then set ' +
      '`logout: { allowGet: false }`. To hide this message set `logout: { warnOnGet: false }`.',
  )
}

/** Test hook: forget that the warning was shown. Not exported from the package. */
export function resetGetLogoutWarning(): void {
  getWarningShown = false
}

/**
 * The single `returnTo` value in a urlencoded form body, or undefined when it
 * is absent or repeated.
 */
export function returnToFromForm(body: string): string | undefined {
  const values = new URLSearchParams(body).getAll('returnTo')
  return values.length === 1 ? values[0] : undefined
}

/** True when the content type is `application/x-www-form-urlencoded`. */
export function isFormContentType(contentType: string | null | undefined): boolean {
  if (!contentType) return false
  return contentType.split(';')[0]?.trim().toLowerCase() === 'application/x-www-form-urlencoded'
}

/**
 * Reads a small request body as UTF-8 text. Rejects with BodyTooLargeError
 * past `limit` bytes (declared in Content-Length or actually streamed), so a
 * logout POST can never buffer an unbounded body.
 */
export async function readLimitedBody(request: Request, limit: number): Promise<string> {
  const declared = Number(request.headers.get('content-length'))
  if (Number.isFinite(declared) && declared > limit) throw new BodyTooLargeError()
  if (!request.body) return ''
  const reader = request.body.getReader()
  const chunks: Uint8Array[] = []
  let size = 0
  for (;;) {
    const { done, value } = await reader.read()
    if (done) break
    size += value.byteLength
    if (size > limit) {
      await reader.cancel().catch(() => {})
      throw new BodyTooLargeError()
    }
    chunks.push(value)
  }
  const bytes = new Uint8Array(size)
  let offset = 0
  for (const chunk of chunks) {
    bytes.set(chunk, offset)
    offset += chunk.byteLength
  }
  return new TextDecoder().decode(bytes)
}
