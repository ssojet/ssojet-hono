export type { SessionData, UserClaims } from '@ssojet/server-js'
// Re-export the error types apps will catch and the user claim type.
export {
  CallbackError,
  ConfigError,
  SessionError,
  SSOJetError,
  TokenError,
} from '@ssojet/server-js'
export { claimEquals, claimIncludes, requiresAuth } from './guards.js'
export { type SessionResponse, ssojet } from './middleware.js'
export { getAccessToken } from './token.js'
export type { LogoutOptions, SSOJetContextValue, SSOJetVars, SsojetOptions } from './types.js'
