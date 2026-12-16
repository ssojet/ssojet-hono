<div align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="https://ssojet.com/images/logo-white.png">
    <source media="(prefers-color-scheme: light)" srcset="https://ssojet.com/images/logo-black.png">
    <img alt="SSOJet" src="https://ssojet.com/images/logo-black.png" width="220">
  </picture>

# @ssojet/hono

**Enterprise Authentication & OpenID Connect (OIDC) middleware for Hono**

Authenticate users, protect routes, manage sessions, and add Enterprise SSO to your Hono application in minutes.
<p>
  <a href="https://www.npmjs.com/package/@ssojet/hono">
    <img src="https://img.shields.io/npm/v/%40ssojet%2Fhono" alt="npm version">
  </a>
  <a href="https://www.npmjs.com/package/@ssojet/hono">
    <img src="https://img.shields.io/npm/dm/%40ssojet%2Fhono" alt="npm downloads">
  </a>
  <a href="https://opensource.org/licenses/MIT">
    <img src="https://img.shields.io/badge/License-MIT-blue.svg" alt="License: MIT">
  </a>
</p>

📚 **Documentation:** https://ssojet.com/docs

</div>

---

`@ssojet/hono` is the official **SSOJet authentication middleware** for
[Hono](https://hono.dev).

It provides everything needed to add **OpenID Connect (OIDC)** authentication,
**Enterprise Single Sign-On (SSO)**, secure session management,
route protection, and user authentication to Hono applications.

Built entirely on **Web Standards**, the same package runs on:

- Node.js
- Bun
- Deno
- Cloudflare Workers
- Vercel Edge

without any runtime-specific code.

---

# Features

- 🔐 OpenID Connect (OIDC) Authentication
- 🏢 Enterprise Single Sign-On (SAML & OIDC)
- 👤 Secure Session Management
- 🛡 Authentication Middleware
- 🔒 Route Protection
- 🔄 Automatic Access Token Refresh
- ⚡ Edge Runtime Compatible
- ☁️ Cloudflare Workers Support
- ▲ Vercel Edge Support
- 🦕 Deno Support
- 🥟 Bun Support
- 📦 Fully Typed TypeScript API
- 🚀 Zero Runtime Configuration

---

# Why SSOJet?

Authentication should not require hundreds of lines of OAuth code.

`@ssojet/hono` handles:

- Login
- Callback handling
- Session cookies
- User authentication
- Access token refresh
- Route protection
- Enterprise SSO

so you can focus on building your application instead of identity infrastructure.

---

# Quick Start

Install:

```bash
npm install @ssojet/hono hono
```

Configure your environment:

```bash
SSOJET_DOMAIN=your-tenant.auth.ssojet.com
SSOJET_CLIENT_ID=your-client-id
SSOJET_CLIENT_SECRET=your-client-secret
SSOJET_SESSION_ENCRYPTION_KEY=$(openssl rand -base64 32)
APP_BASE_URL=https://your-app.com
```

Register:

```
${APP_BASE_URL}/auth/callback
```

as an allowed callback URL in your SSOJet Dashboard.

Add the middleware:

```ts
import { Hono } from "hono";
import { ssojet, requiresAuth } from "@ssojet/hono";

const app = new Hono();

app.use("*", ssojet());

app.get("/", (c) =>
  c.var.ssojet.isAuthenticated
    ? c.html(`Welcome ${c.var.ssojet.user!.name}`)
    : c.html(`<a href="/auth/login">Login</a>`)
);

app.get("/profile",
  requiresAuth(),
  (c) => c.json(c.var.ssojet.user)
);

export default app;
```

`export default app` starts the app on Cloudflare Workers, Bun and Deno. On Node.js,
install `@hono/node-server` and start a server instead:

```ts
import { serve } from "@hono/node-server";

serve({ fetch: app.fetch, port: 3000 });
```

That's it.

---

# How it works

```
Browser
    │
    ▼
Hono Application
    │
@ssojet/hono
    │
    ▼
SSOJet Identity Platform
    │
    ▼
Okta • Microsoft Entra ID • Google Workspace • Auth0 • OneLogin
```

---

# API

| Function | Description |
|-----------|-------------|
| `ssojet()` | Mount authentication middleware |
| `requiresAuth()` | Protect authenticated routes |
| `claimEquals()` | Require a claim to equal a value |
| `claimIncludes()` | Require a role/group claim |
| `getAccessToken()` | Retrieve a valid access token (refreshes automatically) |

The middleware automatically mounts:

```
GET /auth/login

GET /auth/callback

POST /auth/logout   (origin-checked once GET is turned off; GET is deprecated, see Logout)

GET /auth/session
```

`/auth/session` returns `{ isAuthenticated, user, expiresAt }` as JSON (never tokens); it is what `@ssojet/react` calls.

and exposes

```ts
c.var.ssojet.user
```

```ts
c.var.ssojet.session
```

```ts
c.var.ssojet.isAuthenticated
```

inside every request.

---

# Supported Runtimes

| Runtime | Supported |
|----------|:---------:|
| Node.js 20+ | ✅ |
| Bun | ✅ |
| Deno | ✅ |
| Cloudflare Workers | ✅ |
| Vercel Edge | ✅ |

No runtime-specific configuration is required.

---

# Common Use Cases

- Enterprise SSO
- OpenID Connect Authentication
- Multi-tenant SaaS
- Internal Admin Portals
- Customer Portals
- Organization Login
- Session Authentication
- Protected APIs
- RBAC
- B2B SaaS Authentication

---

# Examples

Complete runnable applications are available for every supported runtime.

- Cloudflare Workers
- Node.js
- Bun
- Deno
- Vercel Edge

Examples:

```
examples/
├── bun
├── cloudflare-workers
├── deno
├── node
└── vercel-edge
```

---

# Troubleshooting

### Invalid Callback URL

Verify that

```
APP_BASE_URL/auth/callback
```

matches the callback URL configured in the SSOJet Dashboard.

---

### Authentication fails

Verify:

- SSOJET_DOMAIN
- SSOJET_CLIENT_ID
- SSOJET_CLIENT_SECRET

---

### Session not persisting

Ensure

```
SSOJET_SESSION_ENCRYPTION_KEY
```

is at least 32 characters.

---

# Logout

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

## GET logout is deprecated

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

---

# Related SDKs

Looking for another framework?

- JavaScript SDK
- Node.js SDK
- Express SDK
- React SDK
- Next.js SDK
- Hono SDK

See the SSOJet GitHub organization for all official SDKs.

---

# Contributing

Contributions are welcome.

Please open an issue before submitting a pull request to discuss significant changes.

---

# Reporting Issues

Found a bug?

Please open an issue on GitHub.

Have a security issue?

Please report it privately through SSOJet instead of creating a public issue.

---

# About SSOJet

<div align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="https://ssojet.com/images/logo-white.png">
    <source media="(prefers-color-scheme: light)" srcset="https://ssojet.com/images/logo-black.png">
    <img alt="SSOJet" src="https://ssojet.com/images/logo-black.png" width="150">
  </picture>
</div>

SSOJet is a developer-first identity platform that helps B2B SaaS companies add enterprise authentication without rebuilding their existing login system.

With SSOJet you can integrate:

- Enterprise SSO (SAML & OIDC)
- SCIM Provisioning
- Directory Sync
- Organizations
- Multi-tenant Authentication
- Social Login
- MFA
- Passkeys
- User Management

Learn more:

https://ssojet.com

Documentation:

https://ssojet.com/docs

---

# License

MIT License — see [LICENSE](LICENSE).
