import { getAccessToken, requiresAuth, ssojet } from '@ssojet/hono'
import { Hono } from 'hono'
import { handle } from 'hono/vercel'

// Run this function on Vercel's Edge runtime (V8 isolates, Web Standards) —
// the same runtime family as Cloudflare Workers. No Node compatibility needed.
export const config = { runtime: 'edge' }

// ─────────────────────────────────────────────────────────────────────────────
// This app is IDENTICAL across every runtime (Node, Bun, Deno, Vercel Edge,
// Cloudflare Workers). Only the export at the bottom differs.
// ─────────────────────────────────────────────────────────────────────────────
const app = new Hono()

// ssojet() reads SSOJET_* + APP_BASE_URL from Vercel's environment variables
// (available on the Edge runtime via process.env).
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
    `<h1>SSOJet + Hono on Vercel Edge</h1>
     <p>The same five-line integration also runs on Cloudflare Workers, Node.js, Bun, and Deno.</p>
     <a href="/auth/login">Log in with SSOJet →</a>`,
  )
})

app.get('/profile', requiresAuth(), (c) => c.json(c.var.ssojet.user))

app.get('/api/token', requiresAuth(), async (c) => {
  const accessToken = await getAccessToken(c)
  return c.json({ tokenPreview: `${accessToken.slice(0, 12)}…`, length: accessToken.length })
})

// ── Vercel bootstrap ─────────────────────────────────────────────────────────
export default handle(app)
