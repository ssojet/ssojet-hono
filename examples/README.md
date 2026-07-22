# @ssojet/hono examples

**The exact same five-line integration, running on every major JavaScript runtime.** Each example uses the published [`@ssojet/hono`](https://www.npmjs.com/package/@ssojet/hono) from npm — copy a folder, add your credentials, and run.

```ts
const app = new Hono()
app.use('*', ssojet())                                    // mounts /auth/login|callback|logout
app.get('/profile', requiresAuth(), (c) => c.json(c.var.ssojet.user))
```

The **app definition is identical in every example** — only the server bootstrap differs. That's the whole point: enterprise SSO that ships wherever your app runs.

| Runtime | Example | Deploy target |
|---|---|---|
| ☁️ **Cloudflare Workers** | [`cloudflare-workers/`](./cloudflare-workers) | Workers (edge) — no `nodejs_compat` needed |
| ▲ **Vercel Edge** | [`vercel-edge/`](./vercel-edge) | Vercel Edge Functions |
| 🟢 **Node.js** | [`node/`](./node) | Any Node 18+ server |
| 🍞 **Bun** | [`bun/`](./bun) | Bun |
| 🦕 **Deno** | [`deno/`](./deno) | Deno / Deno Deploy |

All five run the same `@ssojet/hono` build — **zero `node:` imports**, pure Web Standards. What works on Cloudflare Workers works everywhere in this list, unmodified.

---

## Setup (any example)

1. **Create a SSOJet application** and grab its **Domain**, **Client ID**, and **Client Secret** from the [SSOJet dashboard](https://ssojet.com/docs).
2. Register the example's callback URL (e.g. `http://localhost:8787/auth/callback`) as an **allowed callback**.
3. Copy the example's `.env.example` (or `.dev.vars.example` for Cloudflare) and fill in your values. Generate the session key with `openssl rand -base64 32`.
4. Install and run — see each example's README.

📚 **[SSOJet Documentation](https://ssojet.com/docs)** · 🌐 **[ssojet.com](https://ssojet.com)**
