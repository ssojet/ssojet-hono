import { ConfigError, SSOJetClient, type SSOJetConfigInput } from '@ssojet/server-js'
import type { SsojetOptions } from './types.js'

/** An environment source: Workers `c.env`, Node `process.env`, or a plain record. */
export type EnvRecord = Record<string, string | undefined>

function pick(options: string | undefined, env: EnvRecord, key: string): string | undefined {
  return options ?? env[key]
}

/**
 * Merge explicit options with an environment record into the shape SSOJetClient
 * wants. Options always win. Required fields missing everywhere throw ConfigError
 * naming the environment variable, so the failure is actionable.
 */
export function resolveConfigInput(options: SsojetOptions, env: EnvRecord): SSOJetConfigInput {
  const domain = pick(options.domain, env, 'SSOJET_DOMAIN')
  const clientId = pick(options.clientId, env, 'SSOJET_CLIENT_ID')
  const clientSecret = pick(options.clientSecret, env, 'SSOJET_CLIENT_SECRET')
  const appBaseUrl = pick(options.appBaseUrl, env, 'APP_BASE_URL')

  const sessionSecrets =
    options.sessionSecrets ??
    (env.SSOJET_SESSION_ENCRYPTION_KEY ? [env.SSOJET_SESSION_ENCRYPTION_KEY] : undefined)

  const missing: string[] = []
  if (!domain) missing.push('SSOJET_DOMAIN')
  if (!clientId) missing.push('SSOJET_CLIENT_ID')
  if (!clientSecret) missing.push('SSOJET_CLIENT_SECRET')
  if (!appBaseUrl) missing.push('APP_BASE_URL')
  if (!sessionSecrets || sessionSecrets.length === 0) missing.push('SSOJET_SESSION_ENCRYPTION_KEY')
  if (
    !domain ||
    !clientId ||
    !clientSecret ||
    !appBaseUrl ||
    !sessionSecrets ||
    missing.length > 0
  ) {
    throw new ConfigError(
      `Missing SSOJet configuration: ${missing.join(', ')}. Set them as environment variables or pass them to ssojet().`,
    )
  }

  return {
    domain,
    clientId,
    clientSecret,
    appBaseUrl,
    sessionSecrets,
    ...(options.scope ? { scope: options.scope } : {}),
    ...(options.authorizationParams ? { authorizationParams: options.authorizationParams } : {}),
    ...(options.clockToleranceSec !== undefined
      ? { clockToleranceSec: options.clockToleranceSec }
      : {}),
    ...(options.sessionTtlSec !== undefined ? { sessionTtlSec: options.sessionTtlSec } : {}),
  }
}

/**
 * Builds and memoizes one SSOJetClient. The cache key is the resolved config
 * (JSON), so a differing env in a later request rebuilds rather than serving a
 * stale client — while the common case (static config) builds exactly once.
 */
let cached: { key: string; client: SSOJetClient } | undefined

export function getClient(options: SsojetOptions, env: EnvRecord): SSOJetClient {
  const input = resolveConfigInput(options, env)
  const key = JSON.stringify(input)
  if (!cached || cached.key !== key) {
    cached = { key, client: new SSOJetClient(input) }
  }
  return cached.client
}

/** Test-only: drop the memoized client. */
export function _resetClientCache(): void {
  cached = undefined
}
