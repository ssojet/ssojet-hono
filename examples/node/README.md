# SSOJet + Hono on Node.js

Enterprise SSO in a Node.js Hono server using [`@ssojet/hono`](https://www.npmjs.com/package/@ssojet/hono) and [`@hono/node-server`](https://github.com/honojs/node-server).

> ☁️ **Runs everywhere.** This is the *same* app as the [Cloudflare Workers example](../cloudflare-workers) — only the server bootstrap differs. `@ssojet/hono` is built on Web Standards with zero `node:` imports, so it's Cloudflare-, Vercel Edge-, Bun-, and Deno-compatible too.

## Quick start

```bash
npm install
cp .env.example .env      # then fill in your SSOJet credentials
npm run dev
```

Open **http://localhost:8787** and click **Log in with SSOJet**.

## Configure

Set these in `.env` (loaded automatically via Node's `--env-file`):

| Variable | Description |
|---|---|
| `SSOJET_DOMAIN` | Your tenant, e.g. `your-tenant.auth.ssojet.com` |
| `SSOJET_CLIENT_ID` / `SSOJET_CLIENT_SECRET` | From your SSOJet application |
| `SSOJET_SESSION_ENCRYPTION_KEY` | `openssl rand -base64 32` |
| `APP_BASE_URL` | `http://localhost:8787` locally |

Register `${APP_BASE_URL}/auth/callback` as an allowed callback in the [SSOJet dashboard](https://ssojet.com/docs).

## Routes

| Route | |
|---|---|
| `GET /` | Home — shows login state |
| `GET /auth/login \| /auth/callback`, `POST /auth/logout` | Mounted automatically by `ssojet()` |
| `GET /profile` | Protected — your verified claims (JSON) |
| `GET /api/token` | Protected — a live access token |

📚 [SSOJet Documentation](https://ssojet.com/docs)
