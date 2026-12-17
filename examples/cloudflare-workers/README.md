# SSOJet + Hono on Cloudflare Workers

Enterprise SSO in a [Cloudflare Workers](https://workers.cloudflare.com) Hono app using [`@ssojet/hono`](https://www.npmjs.com/package/@ssojet/hono) — token validation and session decryption happen **in-isolate at the edge**, with no database round-trip.

> ☁️ **No `nodejs_compat` required.** `@ssojet/hono` is built on Web Standards (Web Crypto, `fetch`) with zero `node:` imports, so this Worker bundles clean (~42 KB gzipped). The *same* app also runs on Vercel Edge, Node.js, Bun, and Deno — see the [other examples](../).

## Quick start

```bash
npm install
cp .dev.vars.example .dev.vars   # then fill in your SSOJet credentials
npm run dev                       # wrangler dev
```

Open **http://localhost:8787** and click **Log in with SSOJet**.

## Configure

Local secrets go in `.dev.vars` (git-ignored); production secrets via `wrangler secret put`. The SDK reads them from `c.env` automatically.

| Variable | Description |
|---|---|
| `SSOJET_DOMAIN` | Your tenant, e.g. `your-tenant.auth.ssojet.com` |
| `SSOJET_CLIENT_ID` / `SSOJET_CLIENT_SECRET` | From your SSOJet application |
| `SSOJET_SESSION_ENCRYPTION_KEY` | `openssl rand -base64 32` |
| `APP_BASE_URL` | `http://localhost:8787` locally; your `*.workers.dev` (or custom domain) in production |

Register `${APP_BASE_URL}/auth/callback` as an allowed callback in the [SSOJet dashboard](https://ssojet.com/docs).

## Deploy

```bash
npx wrangler secret put SSOJET_CLIENT_SECRET      # and the other secrets
npx wrangler secret put SSOJET_SESSION_ENCRYPTION_KEY
npm run deploy                                     # wrangler deploy
```

## Routes

| Route | |
|---|---|
| `GET /` | Home — shows login state |
| `GET /auth/login \| /auth/callback`, `POST /auth/logout` | Mounted automatically by `ssojet()` |
| `GET /profile` | Protected — your verified claims (JSON) |
| `GET /api/token` | Protected — a live access token |

📚 [SSOJet Documentation](https://ssojet.com/docs)
