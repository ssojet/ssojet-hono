import { getAccessToken, requiresAuth, ssojet } from '@ssojet/hono'
import { Hono } from 'hono'

// ─────────────────────────────────────────────────────────────────────────────
// This app is IDENTICAL across every runtime (Node, Bun, Deno, Vercel Edge,
// Cloudflare Workers). Only the server bootstrap at the bottom differs.
// ─────────────────────────────────────────────────────────────────────────────
const app = new Hono()

// Bun auto-loads .env into process.env, which ssojet() reads.
app.use('*', ssojet())

app.get('/', (c) => {
  const { user, isAuthenticated } = c.var.ssojet
  if (isAuthenticated) {
    const name = (user!.name as string) ?? user!.sub
    return c.html(
      `<h1>Signed in as ${name}</h1>
       <ul>
         <li><a href="/profile">/profile</a> — your verified claims (JSON)</li>
         <li><a href="/api/token">/api/token</a> — a live access token</li>
         <li><form method="post" action="/auth/logout"><button>Log out</button></form></li>
       </ul>`,
    )
  }
  return c.html(
    `<h1>SSOJet + Hono on Bun</h1>
     <p>The same five-line integration also runs on Cloudflare Workers, Vercel Edge, Node.js, and Deno.</p>
     <a href="/auth/login">Log in with SSOJet →</a>`,
  )
})

app.get('/profile', requiresAuth(), (c) => c.json(c.var.ssojet.user))

app.get('/api/token', requiresAuth(), async (c) => {
  const accessToken = await getAccessToken(c)
  return c.json({ tokenPreview: `${accessToken.slice(0, 12)}…`, length: accessToken.length })
})

// ── Bun bootstrap ────────────────────────────────────────────────────────────
// Bun serves the default export's `fetch`.
export default {
  port: Number(process.env.PORT ?? 8787),
  fetch: app.fetch,
}
