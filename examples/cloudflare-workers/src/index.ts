import { getAccessToken, requiresAuth, ssojet } from '@ssojet/hono'
import { Hono } from 'hono'

const app = new Hono()

// One line to wire up SSOJet: reads SSOJET_* + APP_BASE_URL from the Worker
// environment (c.env) and mounts /auth/login, /auth/callback, /auth/logout.
app.use('*', ssojet())

// Public home — shows login state.
app.get('/', (c) => {
  const { user, isAuthenticated } = c.var.ssojet
  if (isAuthenticated) {
    const name = (user!.name as string) ?? user!.sub
    return c.html(
      `<h1>Signed in as ${name}</h1>
       <p>This ran entirely on Cloudflare Workers — token verified at the edge, no database round-trip.</p>
       <ul>
         <li><a href="/profile">/profile</a> — your verified claims (JSON)</li>
         <li><a href="/api/token">/api/token</a> — a live access token</li>
         <li><form method="post" action="/auth/logout"><button>Log out</button></form></li>
       </ul>`,
    )
  }
  return c.html(
    `<h1>SSOJet + Hono on Cloudflare Workers</h1>
     <p>Enterprise SSO at the edge in five lines.</p>
     <a href="/auth/login">Log in with SSOJet →</a>`,
  )
})

// Protected API route — 401 for API clients, redirect for browsers.
app.get('/profile', requiresAuth(), (c) => c.json(c.var.ssojet.user))

// Local token validation in action: the session (and its access token) is read
// and refreshed entirely in-isolate. Never returns the full token to the client.
app.get('/api/token', requiresAuth(), async (c) => {
  const accessToken = await getAccessToken(c)
  return c.json({ tokenPreview: `${accessToken.slice(0, 12)}…`, length: accessToken.length })
})

export default app
