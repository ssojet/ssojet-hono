import type { SessionData, SSOJetConfigInput, UserClaims } from '@ssojet/server-js'

/** Value placed on `c.var.ssojet` for every request. */
export interface SSOJetContextValue {
  /** The verified user claims, or null when not authenticated. */
  user: UserClaims | null
  isAuthenticated: boolean
  /** The full decrypted session, or null. Used by getAccessToken. */
  session: SessionData | null
}

/**
 * Options for `ssojet()`. Every field is optional; anything omitted is read
 * from the environment (`c.env` on Workers, then `process.env`). Explicit
 * options always win.
 */
export interface SsojetOptions {
  domain?: string
  clientId?: string
  clientSecret?: string
  appBaseUrl?: string
  /** One or more session encryption keys. Decryption tries each; encryption uses the first. */
  sessionSecrets?: string[]
  scope?: string
  /** Static authorization parameters merged into every login request. */
  authorizationParams?: Record<string, string>
  clockToleranceSec?: number
  sessionTtlSec?: number
  /** How `/auth/logout` may be called. See {@link LogoutOptions}. */
  logout?: LogoutOptions
}

/**
 * Options for `/auth/logout`.
 *
 * While `allowGet` is `true` (the default) the route behaves exactly as in
 * earlier releases for every method, POST included. With `allowGet: false`,
 * POST is the only method served, and only for requests from the app's own
 * origin (or a `trustedOrigins` entry).
 */
export interface LogoutOptions {
  /**
   * Serve `GET /auth/logout` (and the other non-POST methods the route has
   * always answered) as well. Defaults to `true` so existing logout links keep
   * working. A GET logout can be triggered by another site (for example with
   * an `<img>` tag), so set this to `false` once the app logs out with a POST
   * form; GET then answers `405` with `Allow: POST` and POST becomes
   * origin-checked (303 on success, 403 on refusal).
   * The next major version will default this to `false`.
   */
  allowGet?: boolean
  /**
   * Print a one-time deprecation warning (per process or isolate) the first
   * time `GET /auth/logout` is used. Defaults to `false`, so log output is
   * unchanged for existing apps. Set `true` to be reminded to migrate.
   */
  warnOnGet?: boolean
  /**
   * Extra origins allowed to POST `/auth/logout` once `allowGet` is `false`,
   * for a browser app served from another origin than `appBaseUrl`
   * (e.g. `https://app.example.com`). Exact origins only: scheme, host and
   * optional port, no path or trailing slash, https unless the host is
   * `localhost`, `127.0.0.1` or `[::1]`. Invalid entries throw `ConfigError`
   * when `ssojet()` is called.
   */
  trustedOrigins?: string[]
}

/**
 * Hono `Variables` contributed by this middleware. Use in your app as:
 * `new Hono<{ Variables: SSOJetVars }>()` if you prefer explicit generics —
 * but the module augmentation below already makes `c.var.ssojet` typed on a
 * plain `new Hono()`, so this is optional.
 */
export interface SSOJetVars {
  ssojet: SSOJetContextValue
}

/**
 * Global augmentation: makes `c.var.ssojet` / `c.get('ssojet')` typed for every
 * Hono context once this package is imported, without the user declaring
 * Variables. This is how mainstream Hono middleware (e.g. auth helpers) expose
 * their context value. Only the PUBLIC value is augmented; the internal client
 * is held in a WeakMap (see middleware.ts), never on the context map.
 */
declare module 'hono' {
  interface ContextVariableMap {
    ssojet: SSOJetContextValue
  }
}

/** Re-export the shape resolveConfig produces for SSOJetClient. */
export type { SSOJetConfigInput }
