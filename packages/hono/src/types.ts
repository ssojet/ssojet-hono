import type { SSOJetConfigInput, SessionData, UserClaims } from '@ssojet/server-js'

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
