import { DOMAIN, CLIENT_ID, CLIENT_SECRET, SESSION_KEY } from './mock-idp.js'
import type { SsojetOptions } from '../src/types.js'

/** Shared ssojet() options for the test app. */
export const TEST_OPTIONS: SsojetOptions = {
  domain: DOMAIN,
  clientId: CLIENT_ID,
  clientSecret: CLIENT_SECRET,
  appBaseUrl: 'https://myapp.com',
  sessionSecrets: [SESSION_KEY],
}

/** Turn a response's Set-Cookie headers into a request Cookie header. */
export function cookieHeader(setCookies: string[]): string {
  return setCookies.map((c) => c.split(';')[0]).join('; ')
}
