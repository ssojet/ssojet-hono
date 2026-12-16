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

`@ssojet/hono` adds SSOJet single sign-on to a [Hono](https://hono.dev) application. One middleware call mounts the login, callback, logout, and session routes, manages the session, and exposes the authenticated user on the request context.

Because it is built on Web Standards with no `node:` imports, the same code runs on Node.js, Bun, Deno, Cloudflare Workers, and Vercel Edge.

```ts
import { Hono } from 'hono'
import { ssojet, requiresAuth } from '@ssojet/hono'

const app = new Hono()
app.use('*', ssojet())
app.get('/profile', requiresAuth(), (c) => c.json(c.var.ssojet.user))

export default app
```

`export default app` is how Cloudflare Workers, Bun and Deno start a Hono app. Node.js
needs a server: install `@hono/node-server` and replace the last line with

```ts
import { serve } from '@hono/node-server'

serve({ fetch: app.fetch, port: 3000 })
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
    ? c.html(`Signed in as ${c.var.ssojet.user!.name}. <form method="post" action="/auth/logout"><button>Log out</button></form>`)
    : c.html('<a href="/auth/login">Log in with SSOJet</a>'))

app.get('/profile', requiresAuth(), (c) => c.json(c.var.ssojet.user))
```

Mount `ssojet()` on `*` so it runs for every request. `c.var.ssojet` is typed automatically — a plain `new Hono()` is enough.

## API

- **`ssojet(options?)`** — mounts `GET /auth/login`, `GET /auth/callback`, `POST /auth/logout` (and the deprecated `GET /auth/logout`, see [Logout](#logout)), `GET /auth/session`, and attaches `{ user, isAuthenticated, session }` to `c.var.ssojet`. Configuration is read from the environment, or passed explicitly.
- **`requiresAuth()`** — protects a route. Unauthenticated browsers are redirected to login; API requests receive `401`.
- **`claimEquals(claim, value)`** / **`claimIncludes(claim, ...values)`** — authorization checks; a failed check returns `403`.
- **`getAccessToken(c)`** — returns a valid access token, refreshing it if necessary.

`/auth/login` accepts `returnTo` and forwards `connection_id`, `login_hint`, `connection`, `organization`, and `prompt` to SSOJet. To send a user straight to one customer's identity provider, pass `connection_id`; to route by email domain, pass `login_hint`.

### Session endpoint

`GET /auth/session` tells a browser app who is signed in. It is what [`@ssojet/react`](https://github.com/ssojet/ssojet-react) calls. It always answers `200` with JSON and `Cache-Control: no-store`:

```json
{ "isAuthenticated": true,
  "user": { "sub": "...", "email": "...", "name": "...", "claims": {} },
  "expiresAt": 1730000000 }
```

Signed out, or with an invalid or expired cookie: `{ "isAuthenticated": false, "user": null }`. Tokens are never returned; they stay in the encrypted, `httpOnly` session cookie.

If the browser app is served from a different origin than this API (for example `app.example.com` and `api.example.com`), allow that one origin with credentials, and nothing wider:

```ts
import { cors } from 'hono/cors'

app.use('/auth/session', cors({ origin: 'https://app.example.com', credentials: true }))
```

The session cookie is `SameSite=Lax`, so the app and the API must share a registrable domain (`app.example.com` and `api.example.com` do; `example.com` and `example-api.net` do not).

Full reference: [ssojet.com/docs](https://ssojet.com/docs).

## Runtimes

The same build runs everywhere, with no compatibility flags:

| Node.js 20+ | Bun | Deno | Cloudflare Workers | Vercel Edge |
|:---:|:---:|:---:|:---:|:---:|
| ✅ | ✅ | ✅ | ✅ | ✅ |

## Examples

Runnable apps for each runtime, using the published package:

- [Cloudflare Workers](https://github.com/ssojet/ssojet-hono/tree/main/examples/cloudflare-workers)
- [Vercel Edge](https://github.com/ssojet/ssojet-hono/tree/main/examples/vercel-edge)
- [Node.js](https://github.com/ssojet/ssojet-hono/tree/main/examples/node)
- [Bun](https://github.com/ssojet/ssojet-hono/tree/main/examples/bun)
- [Deno](https://github.com/ssojet/ssojet-hono/tree/main/examples/deno)

## Logout

SSOJet does not currently advertise an OpenID Connect `end_session_endpoint`. Until it does, `/auth/logout` clears the local session cookie; the identity-provider session is not ended. The SDK reads the provider's discovery document at runtime, so full RP-initiated logout begins working automatically once the endpoint is available — no code change required.

Log out with a POST form:

```html
<form method="post" action="/auth/logout">
  <input type="hidden" name="returnTo" value="/goodbye" />
  <button type="submit">Log out</button>
</form>
```

While GET logout is allowed (the default), `POST /auth/logout` behaves exactly as in earlier releases: `302` to the same redirect, `returnTo` from the query string, no origin check. Checking POST would protect nothing while a cross-site GET can log the user out anyway.

Once you set `logout: { allowGet: false }`, POST is the only way to log out and it is hardened: it answers `303 See Other` with the same redirect, `returnTo` is read from the form field, else from the query string, and goes through the same open-redirect check as login. Form bodies over 4 KB are refused with `413`. If an earlier middleware already read the body with `c.req.parseBody()`, its result is reused.

**Cross-site request protection (with `allowGet: false`).** The POST route then only accepts requests from your own origin, or from an origin listed in `logout.trustedOrigins`, using standard origin verification (OWASP CSRF Prevention Cheat Sheet, "Fetch Metadata" and "Verifying Origin With Standard Headers"):

1. `Sec-Fetch-Site: same-origin` or `none` is accepted; `same-site` or `cross-site` is accepted only when `Origin` is in `logout.trustedOrigins`.
2. Without it, `Origin` must equal the origin of `APP_BASE_URL` or be in `logout.trustedOrigins`.
3. With neither header, `Referer` must be on one of those origins.
4. Otherwise the answer is `403` and the session is left alone.

No CSRF token is needed: browsers set these headers and page scripts cannot forge them. `APP_BASE_URL` must be the public URL users see.

### GET logout is deprecated

`GET /auth/logout` still works exactly as before, so existing `<a href="/auth/logout">` links keep working. It is deprecated because any other site can log your users out with it (for example with an `<img>` tag). Set `logout: { warnOnGet: true }` to have the first GET logout in a process (or Worker isolate) print one `console.warn` as a reminder to migrate. It is off by default, so your log output does not change.

```ts
app.use('*', ssojet({
  logout: {
    allowGet: false, // GET /auth/logout answers 405 with `Allow: POST`
    // warnOnGet: true, // or keep GET and print a one-time reminder
    // trustedOrigins: ['https://app.example.com'], // a browser app on another origin
  },
}))
```

| Option | Default | Effect |
|---|---|---|
| `logout.allowGet` | `true` | Serve `GET /auth/logout` (and any other non-POST method, as before). When `false`, those answer `405` with `Allow: POST`. |
| `logout.warnOnGet` | `false` | Print a one-time deprecation warning when GET is used. |
| `logout.trustedOrigins` | `[]` | Extra origins allowed to POST `/auth/logout` once `allowGet` is `false`. Exact origins only (`https://app.example.com`, no path or trailing slash; `http` only for `localhost`, `127.0.0.1`, `[::1]`). A bad entry throws `ConfigError` when `ssojet()` is called. |

**Browser app on another origin.** If your front end is served from a different origin than this API (for example `app.example.com` calling `api.example.com`), its logout POST is cross-origin and is refused by default once GET is off. List that origin in `logout.trustedOrigins`. Sibling subdomains count too: `same-site` is not `same-origin`.

**Migrating.** Replace logout links with the form above, then set `logout: { allowGet: false }`. The next major version will default `allowGet` to `false`. A deprecated link looks like this and keeps working until then:

```html
<!-- Deprecated: works while logout.allowGet is true (the default in 0.x). -->
<a href="/auth/logout">Log out</a>
```

**When you turn GET off.** Until now `/auth/logout` logged out on any HTTP method with no origin check, and with the default options it still does. After `allowGet: false`, a `POST` needs a same-origin or trusted-origin request: a cross-site form post, or a non-browser client sending none of `Sec-Fetch-Site`, `Origin` or `Referer`, gets `403`. A server-side client can send `Origin: <APP_BASE_URL>`.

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
