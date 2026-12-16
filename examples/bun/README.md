# SSOJet + Hono on Bun

Enterprise SSO in a [Bun](https://bun.sh) Hono server using [`@ssojet/hono`](https://www.npmjs.com/package/@ssojet/hono).

> ☁️ **Runs everywhere.** This is the *same* app as the [Cloudflare Workers example](../cloudflare-workers) — only the server bootstrap differs. `@ssojet/hono` is built on Web Standards with zero `node:` imports, so it's Cloudflare-, Vercel Edge-, Node-, and Deno-compatible too.

## Quick start

```bash
bun install
cp .env.example .env      # then fill in your SSOJet credentials
bun run dev
```

Bun loads `.env` automatically. Open **http://localhost:8787** and click **Log in with SSOJet**.

## Configure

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
