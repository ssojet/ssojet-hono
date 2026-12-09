import { describe, expect, it } from 'vitest'
import { resolveConfigInput } from '../src/config.js'

const env = {
  SSOJET_DOMAIN: 'dns-mo.auth.ssojet.com',
  SSOJET_CLIENT_ID: 'cid',
  SSOJET_CLIENT_SECRET: 'secret',
  SSOJET_SESSION_ENCRYPTION_KEY: 'a-secret-that-is-at-least-32-characters!!',
  APP_BASE_URL: 'https://myapp.com',
}

describe('resolveConfigInput', () => {
  it('reads all fields from an env-like record', () => {
    const c = resolveConfigInput({}, env)
    expect(c.domain).toBe('dns-mo.auth.ssojet.com')
    expect(c.clientId).toBe('cid')
    expect(c.clientSecret).toBe('secret')
    expect(c.appBaseUrl).toBe('https://myapp.com')
    expect(c.sessionSecrets).toEqual(['a-secret-that-is-at-least-32-characters!!'])
  })

  it('lets explicit options override the environment', () => {
    const c = resolveConfigInput({ clientId: 'override' }, env)
    expect(c.clientId).toBe('override')
  })

  it('prefers options.sessionSecrets over the env key', () => {
    const c = resolveConfigInput(
      {
        sessionSecrets: [
          'k1-that-is-at-least-32-characters!!!',
          'k2-that-is-at-least-32-characters!!!',
        ],
      },
      env,
    )
    expect(c.sessionSecrets).toHaveLength(2)
  })

  it('throws a clear error when a required field is missing everywhere', () => {
    const { SSOJET_DOMAIN, ...rest } = env
    expect(() => resolveConfigInput({}, rest)).toThrow(/SSOJET_DOMAIN|domain/i)
  })

  it('passes scope and authorizationParams through', () => {
    const c = resolveConfigInput(
      { scope: 'openid email', authorizationParams: { connection: 'okta' } },
      env,
    )
    expect(c.scope).toBe('openid email')
    expect(c.authorizationParams).toEqual({ connection: 'okta' })
  })
})
