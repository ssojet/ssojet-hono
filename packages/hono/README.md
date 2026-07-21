# @ssojet/hono

**Add SSOJet authentication to a [Hono](https://hono.dev) app in five lines.** Edge-native — the same code runs unmodified on Cloudflare Workers, Vercel Edge, Node.js, Bun, and Deno.

```ts
import { Hono } from 'hono'
import { ssojet, requiresAuth } from '@ssojet/hono'

const app = new Hono()
app.use('*', ssojet())                                    // mounts /auth/login, /auth/callback, /auth/logout
app.get('/profile', requiresAuth(), (c) => c.json(c.var.ssojet.user))

export default app
```

That's the whole integration. `ssojet()` reads its configuration from the environment, mounts the three auth routes, and puts the authenticated user on `c.var.ssojet`. `requiresAuth()` guards any route.

---

## Why

Authentication shouldn't be the longest file in your project. `@ssojet/hono` is a thin adapter over [`@ssojet/server-js`](../server-js), a framework-free OpenID Connect engine built entirely on Web Standards (Web Crypto, `fetch`, `Request`/`Response`). There are **no `node:` imports** anywhere in the runtime path — enforced by a CI guard — which is why one codebase runs on every modern JavaScript runtime.

The API deliberately mirrors `@auth0/auth0-hono`, so migrating an existing Hono app from Auth0 is close to a find-and-replace.

---

## Install

```bash
npm install @ssojet/hono hono
# or: pnpm add @ssojet/hono hono
```

`hono` is a peer dependency (you already have it).

---

## Configure

`ssojet()` reads these from the environment — `c.env` bindings on Workers, `process.env` on Node/Bun/Deno:

```bash
SSOJET_DOMAIN=your-tenant.auth.ssojet.com
SSOJET_CLIENT_ID=your-client-id
SSOJET_CLIENT_SECRET=your-client-secret
SSOJET_SESSION_ENCRYPTION_KEY=a-random-string-at-least-32-characters-long
APP_BASE_URL=https://your-app.com
```

Generate a session key with `openssl rand -base64 32`. It encrypts the session cookie; length alone is not strength, so use a cryptographically-random value.

- **Cloudflare Workers:** put secrets in `.dev.vars` locally and `wrangler secret put` in production. The SDK reads them from `c.env` automatically.
- **Node / Bun / Deno:** a `.env` file or real environment variables.

**Redirect URI:** register `${APP_BASE_URL}/auth/callback` (e.g. `https://your-app.com/auth/callback`) as an allowed callback in your SSOJet application settings.

### Configuring in code

Every environment variable can also be passed to `ssojet()`; explicit options win over the environment.

```ts
app.use('*', ssojet({
  domain: 'your-tenant.auth.ssojet.com',
  clientId: '...',
  clientSecret: '...',
  appBaseUrl: 'https://your-app.com',
  sessionSecrets: [process.env.NEW_KEY!, process.env.OLD_KEY!],  // key rotation, see below
  scope: 'openid profile email offline_access',
  authorizationParams: { connection: 'okta-acme' },              // default login connection
}))
```

> **Mount on `*`.** `ssojet()` must run for every request (`app.use('*', ...)`) so it can populate `c.var.ssojet` and intercept the auth routes. On a route the middleware never ran, `c.var.ssojet` is `undefined`.

---

## API

### `ssojet(options?)`

The middleware. Mounts three routes and attaches session state:

| Route | Purpose |
|-------|---------|
| `GET /auth/login` | Starts the OpenID Connect flow (PKCE), redirects to SSOJet. |
| `GET /auth/callback` | Handles the redirect back, verifies the ID token, establishes the session. |
| `GET /auth/logout` | Clears the local session (see [Logout](#logout)). |

On every other request it sets:

```ts
c.var.ssojet = {
  user: UserClaims | null,   // verified ID-token claims (sub, email, name, …)
  isAuthenticated: boolean,
  session: SessionData | null,
}
```

`c.var.ssojet` is typed automatically — a plain `new Hono()` is enough, no generic needed.

**Login options via query string:** `GET /auth/login` accepts `returnTo` (a same-origin path to return to after login) and forwards `connection`, `organization`, `login_hint`, and `prompt` to SSOJet:

```
/auth/login?returnTo=/dashboard&connection=okta-acme
```

### `requiresAuth()`

Guards a route. Content-negotiates the unauthenticated response:

- **Browser** (`Accept: text/html`) → `302` redirect to `/auth/login?returnTo=<current path+query>`.
- **API** (anything else) → `401 { "error": "unauthorized" }`.

```ts
app.get('/dashboard', requiresAuth(), (c) => c.html(`Hello ${c.var.ssojet.user!.name}`))
```

### `claimEquals(claim, value)` / `claimIncludes(claim, ...values)`

Authorization middleware. Use behind `requiresAuth()`. A failed check returns `403 { "error": "forbidden" }`.

```ts
app.get('/admin', requiresAuth(), claimEquals('role', 'admin'), handler)

// claimIncludes handles both array claims and space-delimited string claims (e.g. scopes):
app.get('/reports', requiresAuth(), claimIncludes('permissions', 'read:reports'), handler)
```

### `getAccessToken(c)`

Returns a valid access token for the current session, transparently refreshing it if it has expired (requires the `offline_access` scope). When a refresh happens, the rotated session cookie is rewritten on the response automatically.

```ts
app.get('/api/proxy', requiresAuth(), async (c) => {
  const accessToken = await getAccessToken(c)
  const res = await fetch('https://api.example.com/data', {
    headers: { Authorization: `Bearer ${accessToken}` },
  })
  return c.json(await res.json())
})
```

---

## Sessions

Sessions are **stateless encrypted cookies** (AES-256-GCM via [`jose`](https://github.com/panva/jose)) — no database or binding required to get started. The cookie is `HttpOnly`, `SameSite=Lax`, `Path=/`, and `Secure` whenever `APP_BASE_URL` is `https:`.

**Key rotation** is supported for zero-downtime secret changes. Pass an array to `sessionSecrets` (or supply a comma-free single `SSOJET_SESSION_ENCRYPTION_KEY`): the SDK **decrypts with any key and encrypts with the first**, so you prepend a new key, deploy, and retire the old one later.

Sessions larger than a single cookie are automatically split across numbered chunk cookies and reassembled on read.

---

## Logout

> **Important, honest limitation.** SSOJet does not yet advertise an OpenID Connect `end_session_endpoint`. Today, `GET /auth/logout` clears the **local** session cookie only — the SSOJet identity-provider session survives, so a subsequent login may re-authenticate without a prompt. On a shared device, "log out" does not fully log the user out at the IdP.
>
> The SDK reads the discovery document at runtime, so **the moment SSOJet ships `end_session_endpoint`, `/auth/logout` automatically performs full RP-initiated logout** — no SDK upgrade or code change required.

`GET /auth/logout` accepts `?returnTo=/path` for where to land afterward (confined to a same-origin path).

---

## Security

- **PKCE (S256)** on every login; `state` (CSRF) and `nonce` (replay) are generated, sealed, and validated.
- **ID tokens** are verified against SSOJet's JWKS (RS256), including issuer, audience, expiry, and nonce, before any claim is trusted.
- **`returnTo` is confined to same-origin paths** — absolute URLs, protocol-relative `//host`, and backslash tricks all collapse to `/`, closing the open-redirect class.
- **Callback errors never echo identity-provider text.** The `error_description` from a failed callback is attacker-controllable; the adapter returns a fixed `400 { "error": "authentication_failed" }` and never reflects it.
- **Sessions are bound to the tenant** that issued them.

---

## Runtime support

| Runtime | Status |
|---------|--------|
| Cloudflare Workers | ✅ First-class |
| Vercel Edge | ✅ |
| Node.js 18+ | ✅ |
| Bun | ✅ |
| Deno | ✅ |

One codebase, no per-runtime shims. A CI guard fails the build if any `node:` import reaches the bundle.

---

## Migrating from `@auth0/auth0-hono`

The exported surface tracks Auth0's: `requiresAuth`, `claimEquals`, `claimIncludes`, `getAccessToken`, and the `/auth/login|callback|logout` layout. In practice:

- `auth0()` → `ssojet()`
- `AUTH0_DOMAIN` → `SSOJET_DOMAIN`, `AUTH0_CLIENT_ID` → `SSOJET_CLIENT_ID`, etc.
- `c.var.auth0.user` → `c.var.ssojet.user`

---

## License

MIT
