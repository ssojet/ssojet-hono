# SSOJet + Hono on Deno

Enterprise SSO in a [Deno](https://deno.com) Hono server using [`@ssojet/hono`](https://www.npmjs.com/package/@ssojet/hono) via `npm:` specifiers.

> ☁️ **Runs everywhere.** This is the *same* app as the [Cloudflare Workers example](../cloudflare-workers) — only the server bootstrap differs. `@ssojet/hono` is built on Web Standards with zero `node:` imports, so it's Cloudflare-, Vercel Edge-, Node-, and Bun-compatible too.

## Quick start

```bash
cp .env.example .env      # then fill in your SSOJet credentials
deno task dev
```

Open **http://localhost:8787** and click **Log in with SSOJet**.

The task runs with `--allow-net --allow-env --env-file` so the app can serve HTTP and read your `.env` (through Deno's Node-compat layer, which `npm:@ssojet/hono` uses). Deploys to [Deno Deploy](https://deno.com/deploy) as-is.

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
