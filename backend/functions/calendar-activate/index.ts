import { createClient } from 'npm:@supabase/supabase-js@2.120.1'

// Pre-login endpoint. A high-entropy, per-address invitation is the credential.
// Never log a request, its digest, or an Auth response.
const origin = 'https://mellowhiez.github.io'
const headers = {
  'Access-Control-Allow-Origin': origin,
  'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
  'Access-Control-Allow-Headers': 'apikey, authorization, content-type, x-client-info',
  'Access-Control-Max-Age': '600',
  'Cache-Control': 'no-store',
  'X-Content-Type-Options': 'nosniff',
  Vary: 'Origin',
}
const reply = (status: number) => Response.json({ ok: status === 200 }, { status, headers })
const encoder = new TextEncoder()

Deno.serve(async (req: Request) => {
  if (req.headers.get('origin') !== origin) return reply(403)
  if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers })
  if (req.method !== 'POST' && req.method !== 'GET') return reply(405)
  try {
    const url = Deno.env.get('SUPABASE_URL')
    const key =
      JSON.parse(Deno.env.get('SUPABASE_SECRET_KEYS') || '{}')?.default ||
      Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')
    if (!url || !key) return reply(503)
    const admin = createClient(url, key, {
      auth: { autoRefreshToken: false, persistSession: false, detectSessionInUrl: false },
    })
    if (req.method === 'GET') {
      // Readiness only. No email, invite, or account information is returned.
      const { data, error } = await admin.rpc('duo_activation_grant', { p_email: '', p_digest: '' })
      return reply(error || data ? 503 : 200)
    }
    if (req.headers.get('content-type')?.split(';')[0] !== 'application/json') return reply(400)
    if (Number(req.headers.get('content-length')) > 2048 || !req.body) return reply(400)
    const reader = req.body.getReader()
    const decoder = new TextDecoder()
    let size = 0,
      text = ''
    while (true) {
      const { done, value } = await reader.read()
      if (done) break
      size += value.length
      if (size > 2048) {
        await reader.cancel()
        return reply(400)
      }
      text += decoder.decode(value, { stream: true })
    }
    let form
    try {
      form = JSON.parse(text + decoder.decode())
    } catch {
      return reply(400)
    }
    if (typeof form?.email !== 'string' || typeof form.password !== 'string' || typeof form.code !== 'string')
      return reply(400)
    const email = form.email.toLowerCase().trim()
    const password = form.password
    const code = form.code.replace(/[\s-]/g, '').toUpperCase()
    if (!/^[^\s@]{1,64}@gmail\.com$/.test(email) || !/^[A-HJ-NP-Z2-9]{24}$/.test(code)) return reply(403)
    if (
      [...password].length < 10 ||
      encoder.encode(password).length > 72 ||
      !password.trim() ||
      password.includes('\0')
    )
      return reply(400)
    const hash = await crypto.subtle.digest('SHA-256', encoder.encode(code))
    const digest = Array.from(new Uint8Array(hash), (b) => b.toString(16).padStart(2, '0')).join('')
    const { data: id, error } = await admin.rpc('duo_activation_grant', { p_email: email, p_digest: digest })
    if (error) return reply(503)
    if (!id || typeof id !== 'string') return reply(403)
    // Possession of the private invite authorizes this reserved account.
    // The database trigger consumes it in the same transaction as user creation.
    const result = await admin.auth.admin.createUser({ id, email, password, email_confirm: true })
    if (result.error) {
      if (result.error.code === 'weak_password') return reply(422)
      if (result.error.status === 429) return reply(429)
      return reply((result.error.status ?? 500) >= 500 ? 503 : 403)
    }
    return reply(result.data.user?.id === id ? 200 : 503)
  } catch {
    return reply(503)
  }
})
