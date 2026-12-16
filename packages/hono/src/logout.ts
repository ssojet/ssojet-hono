import { ConfigError } from '@ssojet/server-js'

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
 *    user) are accepted. Any other value (`same-site`, `cross-site`) is
 *    accepted only when `Origin` is one of `logout.trustedOrigins`.
 * 2. Otherwise `Origin`, which must equal the origin of the configured app base
 *    URL or a trusted origin. `Origin: null` (sandboxed frames, some
 *    redirects) is refused.
 * 3. Only when both are absent (older browsers), `Referer` must be on the
 *    app's origin or a trusted origin.
 * 4. Anything else is refused with 403 and the session is left untouched.
 *
 * These checks apply only once `logout.allowGet` is `false`. While GET is
 * allowed, POST keeps its earlier unchecked behaviour: a cross-site GET can
 * log the user out anyway, so checking POST alone would protect nothing.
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

const LOOPBACK_HOSTS = new Set(['localhost', '127.0.0.1', '[::1]'])

/**
 * Validates `logout.trustedOrigins`. Each entry must be an exact origin
 * (`scheme://host[:port]`, no path, trailing slash, query or credentials),
 * using https unless the host is loopback. Throws ConfigError naming the first
 * bad entry, so a typo fails at startup rather than refusing logouts later.
 */
export function parseTrustedOrigins(list: readonly string[] | undefined): Set<string> {
  const trusted = new Set<string>()
  for (const entry of list ?? []) {
    let url: URL | undefined
    try {
      url = new URL(entry)
    } catch {
      url = undefined
    }
    const ok =
      url !== undefined &&
      url.origin === entry &&
      (url.protocol === 'https:' || (url.protocol === 'http:' && LOOPBACK_HOSTS.has(url.hostname)))
    if (!ok) {
      throw new ConfigError(
        `logout.trustedOrigins: ${JSON.stringify(entry)} is not an origin (expected scheme://host[:port], https unless localhost)`,
      )
    }
    trusted.add(entry)
  }
  return trusted
}

/**
 * True when a logout POST comes from the app's own origin (`appOrigin`, the
 * origin of the configured `appBaseUrl`) or from one of `trusted`.
 */
export function isAllowedLogoutRequest(
  headers: Headers,
  appOrigin: string,
  trusted: ReadonlySet<string> = new Set(),
): boolean {
  const allowed = (o: string | undefined) => o !== undefined && (o === appOrigin || trusted.has(o))
  const origin = headers.get('origin')
  const fetchSite = headers.get('sec-fetch-site')
  if (fetchSite !== null) {
    if (fetchSite === 'same-origin' || fetchSite === 'none') return true
    return origin !== null && origin !== 'null' && trusted.has(origin)
  }
  if (origin !== null) {
    return origin !== 'null' && allowed(originOf(origin))
  }
  const referer = headers.get('referer')
  if (referer !== null) {
    return allowed(originOf(referer))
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
      '`logout: { allowGet: false }`. To hide this message remove `logout: { warnOnGet: true }`.',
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
