# @ssojet/hono

> **Enterprise SSO for [Hono](https://hono.dev) — in five lines, on every runtime.**

[![npm](https://img.shields.io/npm/v/@ssojet/hono?color=cb3837&logo=npm)](https://www.npmjs.com/package/@ssojet/hono)
[![runtimes](https://img.shields.io/badge/runs%20on-Workers%20·%20Vercel%20Edge%20·%20Node%20·%20Bun%20·%20Deno-000?logo=cloudflare)](#runs-everywhere)
[![zero node: imports](https://img.shields.io/badge/node%3A%20imports-0-3fb950)](#why)

Add [SSOJet](https://ssojet.com) authentication to any Hono app in five lines — then ship the *same code* to Cloudflare Workers, Vercel Edge, Node.js, Bun, or Deno. No Node polyfills, no cold-start bloat, no per-platform rewrites. Just Web Standards.

📚 **[Documentation](https://ssojet.com/docs)** &nbsp;·&nbsp; 📦 **[Full API reference](./packages/hono)** &nbsp;·&nbsp; ☁️ **[Examples](./examples)**

```ts
import { Hono } from 'hono'
import { ssojet, requiresAuth } from '@ssojet/hono'

const app = new Hono()
app.use('*', ssojet())                                    // mounts /auth/login|callback|logout
app.get('/profile', requiresAuth(), (c) => c.json(c.var.ssojet.user))

export default app
```

That's the whole integration. `ssojet()` reads its config from the environment, mounts the auth routes, and puts the authenticated user on `c.var.ssojet`. `requiresAuth()` guards any route.

---

## Install

```bash
npm install @ssojet/hono hono
# or: pnpm add @ssojet/hono hono   ·   bun add @ssojet/hono hono
```

Configure five environment variables (`SSOJET_DOMAIN`, `SSOJET_CLIENT_ID`, `SSOJET_CLIENT_SECRET`, `SSOJET_SESSION_ENCRYPTION_KEY`, `APP_BASE_URL`) and you're done. **[Full setup & API reference →](./packages/hono)**

---

## Why

- ⚡ **Edge-native, not edge-compatible.** Web Crypto everywhere, zero `node:` imports, ~42 KB gzipped. Verify tokens at the edge closest to your user.
- 🎯 **Five lines to secure an app.** Login, logout, callback, session, and route protection from one `ssojet()` call.
- 🔒 **Secure by construction.** PKCE, JWKS-verified ID tokens, encrypted stateless sessions, CSRF & replay defense, open-redirect protection — on by default.
- 🗄️ **No database required.** Sessions are stateless encrypted cookies.
- 🧩 **Typed out of the box.** `c.var.ssojet.user` is fully typed on a plain `new Hono()`.

---

## Runs everywhere

| Runtime | Example |
|---|---|
| ☁️ **Cloudflare Workers** | [`examples/cloudflare-workers`](./examples/cloudflare-workers) — no `nodejs_compat` needed |
| ▲ **Vercel Edge** | [`examples/vercel-edge`](./examples/vercel-edge) |
| 🟢 **Node.js** | [`examples/node`](./examples/node) |
| 🍞 **Bun** | [`examples/bun`](./examples/bun) |
| 🦕 **Deno** | [`examples/deno`](./examples/deno) |

The app definition is **identical** in every example — only the server bootstrap differs. Copy a folder, add your credentials, and run.

---

## Built on `@ssojet/server-js`

This adapter is a thin binding over [`@ssojet/server-js`](https://www.npmjs.com/package/@ssojet/server-js), the framework-free OpenID Connect engine — where discovery, PKCE, token exchange, JWKS verification, and session sealing actually happen.

## Repository layout

```
packages/hono/     @ssojet/hono — the adapter (source, tests, full README)
examples/          runnable apps for Workers, Vercel Edge, Node, Bun, Deno
```

---

## License

MIT © [SSOJet](https://ssojet.com)
