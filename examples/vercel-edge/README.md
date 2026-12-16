# SSOJet + Hono on Vercel Edge

Enterprise SSO in a Hono app deployed to [Vercel's Edge runtime](https://vercel.com/docs/functions/runtimes/edge) using [`@ssojet/hono`](https://www.npmjs.com/package/@ssojet/hono) and `hono/vercel`.

> ☁️ **Runs everywhere.** Vercel Edge is the same runtime family as Cloudflare Workers (V8 isolates, Web Standards). This is the *same* app as the [Cloudflare Workers example](../cloudflare-workers) — only the export at the bottom of `api/index.ts` differs. `@ssojet/hono` has zero `node:` imports, so it's also Node-, Bun-, and Deno-compatible.

## Quick start

```bash
npm install
cp .env.example .env.local   # then fill in your SSOJet credentials
npm run dev                  # vercel dev
```

Deploy:

```bash
npm run deploy               # vercel deploy --prod
```

Set the environment variables in the Vercel dashboard (**Project → Settings → Environment Variables**) or with `vercel env add`, and set `APP_BASE_URL` to your deployed `https://…vercel.app` URL. Register `${APP_BASE_URL}/auth/callback` as an allowed callback in the [SSOJet dashboard](https://ssojet.com/docs).

## How it works

- `api/index.ts` runs on the **Edge runtime** (`export const config = { runtime: 'edge' }`) and exports `handle(app)` from `hono/vercel`.
- `vercel.json` rewrites every path to `/api`, so the single Hono app handles all routes — including `/auth/login`, `/auth/callback`, `/auth/logout`, and your protected routes.

## Routes

| Route | |
|---|---|
| `GET /` | Home — shows login state |
| `GET /auth/login \| /auth/callback`, `POST /auth/logout` | Mounted automatically by `ssojet()` |
| `GET /profile` | Protected — your verified claims (JSON) |
| `GET /api/token` | Protected — a live access token |

📚 [SSOJet Documentation](https://ssojet.com/docs)
