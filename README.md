<div align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="https://ssojet.com/images/logo-white.png">
    <source media="(prefers-color-scheme: light)" srcset="https://ssojet.com/images/logo-black.png">
    <img alt="SSOJet" src="https://ssojet.com/images/logo-black.png" width="220">
  </picture>
</div>

<p align="center">
  SSOJet authentication for Hono — in five lines, on any runtime.
</p>

<p align="center">
  <a href="https://www.npmjs.com/package/@ssojet/hono"><img src="https://img.shields.io/npm/v/@ssojet/hono.svg" alt="npm version"></a>
  <a href="https://www.npmjs.com/package/@ssojet/hono"><img src="https://img.shields.io/npm/dm/@ssojet/hono.svg" alt="npm downloads"></a>
  <a href="https://opensource.org/licenses/MIT"><img src="https://img.shields.io/badge/License-MIT-blue.svg" alt="License: MIT"></a>
</p>

<p align="center">
  📚 <a href="https://ssojet.com/docs">Documentation</a> &nbsp;·&nbsp; ▶️ <a href="#examples">Examples</a> &nbsp;·&nbsp; 💬 <a href="#feedback">Feedback</a>
</p>

---

`@ssojet/hono` adds SSOJet single sign-on to a [Hono](https://hono.dev) application. One middleware call mounts the login, callback, and logout routes, manages the session, and exposes the authenticated user on the request context.

Because it is built on Web Standards with no `node:` imports, the same code runs on Node.js, Bun, Deno, Cloudflare Workers, and Vercel Edge.

```ts
import { Hono } from 'hono'
import { ssojet, requiresAuth } from '@ssojet/hono'

const app = new Hono()
app.use('*', ssojet())
app.get('/profile', requiresAuth(), (c) => c.json(c.var.ssojet.user))

export default app
```

## Installation

```bash
npm install @ssojet/hono hono
```

## Getting started

Configure the SDK through the environment. On Cloudflare Workers these come from `c.env`; on Node, Bun, and Deno, from `process.env`.

```bash
SSOJET_DOMAIN=your-tenant.auth.ssojet.com
SSOJET_CLIENT_ID=your-client-id
SSOJET_CLIENT_SECRET=your-client-secret
SSOJET_SESSION_ENCRYPTION_KEY=a-random-string-at-least-32-characters   # openssl rand -base64 32
APP_BASE_URL=https://your-app.com
```

Register `${APP_BASE_URL}/auth/callback` as an allowed callback in the [SSOJet dashboard](https://ssojet.com/docs), then add the middleware:

```ts
const app = new Hono()
app.use('*', ssojet())

app.get('/', (c) =>
  c.var.ssojet.isAuthenticated
    ? c.html(`Signed in as ${c.var.ssojet.user!.name}. <a href="/auth/logout">Log out</a>`)
    : c.html('<a href="/auth/login">Log in with SSOJet</a>'))

app.get('/profile', requiresAuth(), (c) => c.json(c.var.ssojet.user))
```

Mount `ssojet()` on `*` so it runs for every request. `c.var.ssojet` is typed automatically — a plain `new Hono()` is enough.

## API

- **`ssojet(options?)`** — mounts `GET /auth/login`, `GET /auth/callback`, `GET /auth/logout`, and attaches `{ user, isAuthenticated, session }` to `c.var.ssojet`. Configuration is read from the environment, or passed explicitly.
- **`requiresAuth()`** — protects a route. Unauthenticated browsers are redirected to login; API requests receive `401`.
- **`claimEquals(claim, value)`** / **`claimIncludes(claim, ...values)`** — authorization checks; a failed check returns `403`.
- **`getAccessToken(c)`** — returns a valid access token, refreshing it if necessary.

`/auth/login` accepts `returnTo` and forwards `connection`, `organization`, `login_hint`, and `prompt` to SSOJet — useful for routing to a specific enterprise connection.

Full reference: [ssojet.com/docs](https://ssojet.com/docs).

## Runtimes

The same build runs everywhere, with no compatibility flags:

| Node.js 18+ | Bun | Deno | Cloudflare Workers | Vercel Edge |
|:---:|:---:|:---:|:---:|:---:|
| ✅ | ✅ | ✅ | ✅ | ✅ |

## Examples

Runnable apps for each runtime, using the published package:

- [Cloudflare Workers](https://github.com/ssojet/ssojet-hono/tree/master/examples/cloudflare-workers)
- [Vercel Edge](https://github.com/ssojet/ssojet-hono/tree/master/examples/vercel-edge)
- [Node.js](https://github.com/ssojet/ssojet-hono/tree/master/examples/node)
- [Bun](https://github.com/ssojet/ssojet-hono/tree/master/examples/bun)
- [Deno](https://github.com/ssojet/ssojet-hono/tree/master/examples/deno)

## Logout

SSOJet does not currently advertise an OpenID Connect `end_session_endpoint`. Until it does, `GET /auth/logout` clears the local session cookie; the identity-provider session is not ended. The SDK reads the provider's discovery document at runtime, so full RP-initiated logout begins working automatically once the endpoint is available — no code change required.

## Feedback

### Contributing

Contributions are welcome. Please open an issue to discuss a change before submitting a pull request.

### Raising issues

If you find a bug or have a feature request, please [open an issue](https://github.com/ssojet/ssojet-hono/issues).

## Security

If you believe you have found a security vulnerability, please do not open a public issue. Report it privately to the SSOJet team via [ssojet.com](https://ssojet.com).

## About SSOJet

<div align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="https://ssojet.com/images/logo-white.png">
    <source media="(prefers-color-scheme: light)" srcset="https://ssojet.com/images/logo-black.png">
    <img alt="SSOJet" src="https://ssojet.com/images/logo-black.png" width="150">
  </picture>
</div>

<p align="center">
  SSOJet helps B2B SaaS companies add enterprise single sign-on to their existing
  authentication in days, not months — without a rebuild.
  <br><br>
  Learn more at <a href="https://ssojet.com">ssojet.com</a>.
</p>

## License

MIT — see [LICENSE](./LICENSE).
