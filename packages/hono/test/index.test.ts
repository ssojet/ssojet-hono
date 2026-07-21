import { describe, it, expect } from 'vitest'
import * as api from '../src/index.js'

describe('public API', () => {
  it('exports the middleware and guards', () => {
    expect(typeof api.ssojet).toBe('function')
    expect(typeof api.requiresAuth).toBe('function')
    expect(typeof api.claimEquals).toBe('function')
    expect(typeof api.claimIncludes).toBe('function')
    expect(typeof api.getAccessToken).toBe('function')
  })

  it('does not leak internal cookie/config helpers', () => {
    expect('writeSessionCookie' in api).toBe(false)
    expect('getClient' in api).toBe(false)
    expect('clientFor' in api).toBe(false)
  })
})
