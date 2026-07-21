export { ssojet } from './middleware.js'
export { requiresAuth, claimEquals, claimIncludes } from './guards.js'
export { getAccessToken } from './token.js'
export type { SSOJetVars, SSOJetContextValue, SsojetOptions } from './types.js'

// Re-export the error types apps will catch and the user claim type.
export {
  SSOJetError, ConfigError, CallbackError, TokenError, SessionError,
} from '@ssojet/server-js'
export type { SessionData, UserClaims } from '@ssojet/server-js'
