# @ssojet/hono

> **Enterprise SSO for [Hono](https://hono.dev) — in five lines, on every runtime.**

[![npm](https://img.shields.io/npm/v/@ssojet/hono?color=cb3837&logo=npm)](https://www.npmjs.com/package/@ssojet/hono)
[![runtimes](https://img.shields.io/badge/runs%20on-Workers%20·%20Vercel%20Edge%20·%20Node%20·%20Bun%20·%20Deno-000?logo=cloudflare)](#runs-everywhere)
[![zero node: imports](https://img.shields.io/badge/node%3A%20imports-0-3fb950)](#why-ssojethono)
[![license](https://img.shields.io/npm/l/@ssojet/hono?color=blue)](https://opensource.org/licenses/MIT)

**Add [SSOJet](https://ssojet.com) authentication to any Hono app in five lines — then ship the *same code* to Cloudflare Workers, Vercel Edge, Node.js, Bun, or Deno.** No Node polyfills, no cold-start bloat, no per-platform rewrites. Just Web Standards.

📚 **[Documentation](https://ssojet.com/docs)** &nbsp;·&nbsp; ☁️ **[Cloudflare Workers example](https://github.com/ssojet/ssojet-hono/tree/master/examples/cloudflare-workers)** &nbsp;·&nbsp; 🚀 **[Quick start](#quick-start)**

```ts
import { Hono } from 'hono'
import { ssojet, requiresAuth } from '@ssojet/hono'

const app = new Hono()
app.use('*', ssojet())                                    // mounts /auth/login, /auth/callback, /auth/logout
app.get('/profile', requiresAuth(), (c) => c.json(c.var.ssojet.user))

export default app
```

That's the whole integration. `ssojet()` reads its config from the environment, mounts the auth routes, and puts the authenticated user on `c.var.ssojet`. `requiresAuth()` guards any route. Done.

---

## Runs everywhere ☁️

Modern apps run at the edge for sub-millisecond routing — but bolting enterprise identity onto an edge runtime usually means Node polyfills, bloated bundles, and platform-specific hacks. **Not here.** `@ssojet/hono` is built entirely on Web Standards (Web Crypto, `fetch`, `Request`/`Response`) with **zero `node:` imports**, verified by a CI guard on every build. One codebase, every runtime:

| Runtime | Status | |
|---|---|---|
| **Cloudflare Workers** | ✅ First-class | Token validation & session decryption happen *in-isolate* — no database round-trip |
| **Vercel Edge** | ✅ | Same code, same 42 KB gzipped bundle |
| **Node.js 18+** | ✅ | Drop into any Node/Hono server |
| **Bun** | ✅ | |
| **Deno** | ✅ | |

> ☁️ **On Cloudflare Workers?** See the [runnable example](https://github.com/ssojet/ssojet-hono/tree/master/examples/cloudflare-workers) — a complete auth flow deployed with `wrangler`, and notably **no `nodejs_compat` flag required**. That's the edge-purity guarantee paying off.

---

## Why `@ssojet/hono`

- ⚡ **Edge-native, not edge-compatible.** Web Crypto everywhere, no shims, ~42 KB gzipped. Verify tokens at the edge closest to your user.
- 🎯 **Five lines to secure an app.** Login, logout, callback, session, and route protection — all from one `ssojet()` call.
- 🔒 **Secure by construction.** PKCE, JWKS-verified ID tokens, encrypted stateless sessions, CSRF & replay defense, open-redirect protection — on by default, not opt-in.
- 🗄️ **No database required.** Sessions are stateless encrypted cookies. Nothing to provision to get started.
- 🔄 **Migrating from Auth0?** The API mirrors [`@auth0/auth0-hono`](https://github.com/auth0/auth0-hono) — it's close to a find-and-replace.
- 🧩 **Typed out of the box.** `c.var.ssojet.user` is fully typed on a plain `new Hono()` — no generics to wire up.

---

## Install

```bash
npm install @ssojet/hono hono
# or: pnpm add @ssojet/hono hono   ·   bun add @ssojet/hono hono
```

`hono` is a peer dependency (you already have it).

---

## Quick start

### 1. Configure

`ssojet()` reads these from the environment — `c.env` bindings on Workers, `process.env` on Node/Bun/Deno:

```bash
SSOJET_DOMAIN=your-tenant.auth.ssojet.com
SSOJET_CLIENT_ID=your-client-id
SSOJET_CLIENT_SECRET=your-client-secret
SSOJET_SESSION_ENCRYPTION_KEY=a-random-string-at-least-32-characters-long   # openssl rand -base64 32
APP_BASE_URL=https://your-app.com
```

- **Cloudflare Workers:** `.dev.vars` locally, `wrangler secret put` in production. Read from `c.env` automatically.
- **Node / Bun / Deno:** a `.env` file or real environment variables.

Register `${APP_BASE_URL}/auth/callback` as an allowed callback in your SSOJet application. Grab these values from the **[SSOJet dashboard](https://ssojet.com/docs)**.

### 2. Add the middleware

```ts
import { Hono } from 'hono'
import { ssojet, requiresAuth } from '@ssojet/hono'

const app = new Hono()
app.use('*', ssojet())

app.get('/', (c) =>
  c.var.ssojet.isAuthenticated
    ? c.html(`Hi ${c.var.ssojet.user!.name}! · <a href="/auth/logout">Log out</a>`)
    : c.html('<a href="/auth/login">Log in with SSOJet →</a>'))

app.get('/profile', requiresAuth(), (c) => c.json(c.var.ssojet.user))

export default app
```

> **Mount on `*`.** `ssojet()` must run for every request so it can populate `c.var.ssojet` and intercept the auth routes.

You now have working login, logout, session management, and route protection. 🎉

---

## API

### `ssojet(options?)`

Mounts three routes and attaches session state to every request:

| Route | Purpose |
|-------|---------|
| `GET /auth/login` | Starts the OpenID Connect flow (PKCE), redirects to SSOJet. |
| `GET /auth/callback` | Handles the redirect back, verifies the ID token, establishes the session. |
| `GET /auth/logout` | Clears the local session (see [Logout](#logout)). |

On every other request:

```ts
c.var.ssojet = {
  user: UserClaims | null,   // verified ID-token claims (sub, email, name, …)
  isAuthenticated: boolean,
  session: SessionData | null,
}
```

**Login options via query string:** `GET /auth/login` accepts `returnTo` (a same-origin path) and forwards `connection`, `organization`, `login_hint`, and `prompt` to SSOJet — perfect for routing to a specific enterprise connection:

```
/auth/login?returnTo=/dashboard&connection=okta-acme
```

Configure everything in code too (explicit options win over the environment):

```ts
app.use('*', ssojet({
  domain: 'your-tenant.auth.ssojet.com',
  clientId: '...', clientSecret: '...',
  appBaseUrl: 'https://your-app.com',
  sessionSecrets: [process.env.NEW_KEY!, process.env.OLD_KEY!],  // key rotation
  authorizationParams: { connection: 'okta-acme' },              // default connection
}))
```

### `requiresAuth()`

Guards a route. Content-negotiates the unauthenticated response:

- **Browser** (`Accept: text/html`) → `302` redirect to `/auth/login?returnTo=<current path>`.
- **API** → `401 { "error": "unauthorized" }`.

```ts
app.get('/dashboard', requiresAuth(), (c) => c.html(`Hello ${c.var.ssojet.user!.name}`))
```

### `claimEquals(claim, value)` / `claimIncludes(claim, ...values)`

Authorization middleware behind `requiresAuth()`. A failed check returns `403 { "error": "forbidden" }`.

```ts
app.get('/admin',   requiresAuth(), claimEquals('role', 'admin'), handler)
app.get('/reports', requiresAuth(), claimIncludes('permissions', 'read:reports'), handler)  // arrays or space-delimited scopes
```

### `getAccessToken(c)`

Returns a valid access token, transparently refreshing an expired one (needs the `offline_access` scope) and rewriting the session cookie automatically.

```ts
app.get('/api/proxy', requiresAuth(), async (c) => {
  const token = await getAccessToken(c)
  const res = await fetch('https://api.example.com/data', { headers: { Authorization: `Bearer ${token}` } })
  return c.json(await res.json())
})
```

---

## Sessions

**Stateless encrypted cookies** (AES-256-GCM via [`jose`](https://github.com/panva/jose)) — no database or binding needed. `HttpOnly`, `SameSite=Lax`, `Path=/`, and `Secure` on HTTPS.

**Key rotation** for zero-downtime secret changes: pass an array to `sessionSecrets`. The SDK **decrypts with any key and encrypts with the first** — prepend a new key, deploy, retire the old one later. Oversized sessions are automatically chunked across cookies and reassembled on read.

---

## Security

Enterprise-grade defenses, on by default:

- **PKCE (S256)** on every login; `state` (CSRF) and `nonce` (replay) generated, sealed, and validated.
- **ID tokens verified against SSOJet's JWKS (RS256)** — issuer, audience, expiry, and nonce checked before any claim is trusted. On the edge, this happens *in-isolate*: no round-trip to a central database.
- **Open-redirect proof.** `returnTo` is confined to same-origin paths; absolute URLs, `//host`, and backslash tricks all collapse to `/`.
- **No reflected injection.** Callback errors never echo attacker-controllable identity-provider text.
- **Tenant-bound sessions.** A session issued for one tenant is rejected by another.

---

## Logout

> **Honest limitation:** SSOJet does not yet advertise an OpenID Connect `end_session_endpoint`. Today `GET /auth/logout` clears the **local** session cookie only — the identity-provider session survives, so a later login may not re-prompt. The SDK reads discovery at runtime, so **full RP-initiated logout activates automatically the moment SSOJet ships the endpoint** — no code change or upgrade needed.

`GET /auth/logout` accepts `?returnTo=/path` for where to land afterward.

---

## Migrating from `@auth0/auth0-hono`

The surface tracks Auth0's — `requiresAuth`, `claimEquals`, `claimIncludes`, `getAccessToken`, and the `/auth/login|callback|logout` layout:

| Auth0 | SSOJet |
|---|---|
| `auth0()` | `ssojet()` |
| `AUTH0_DOMAIN`, `AUTH0_CLIENT_ID`, … | `SSOJET_DOMAIN`, `SSOJET_CLIENT_ID`, … |
| `c.var.auth0.user` | `c.var.ssojet.user` |

---

## Learn more

- 📚 **[SSOJet Documentation](https://ssojet.com/docs)** — setup, dashboard, connections, SSO configuration
- ☁️ **[Cloudflare Workers example](https://github.com/ssojet/ssojet-hono/tree/master/examples/cloudflare-workers)** — a complete, deployable app
- 🧩 **[`@ssojet/server-js`](https://www.npmjs.com/package/@ssojet/server-js)** — the framework-free core, for building your own adapter
- 🌐 **[ssojet.com](https://ssojet.com)** — enterprise SSO & user management

---

## License

MIT © [SSOJet](https://ssojet.com)
