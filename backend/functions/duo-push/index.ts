// @ts-types="npm:@types/web-push@3.6.4"
import webpush from 'npm:web-push@3.6.7'

// This function accepts only DB-issued, short-lived, single-use delivery tickets.
// Targets and payload types come from the private queue, never the caller.
const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
const providers =
  /^(?:fcm\.googleapis\.com|(?:[a-z0-9-]+\.)*push\.apple\.com|updates\.push\.services\.mozilla\.com|(?:[a-z0-9-]+\.)*notify\.windows\.com)$/
const subject = 'https://mellowhiez.github.io/Song-Song-duo/'
const respond = (status: number) => new Response(null, { status, headers: { 'Cache-Control': 'no-store' } })
type Job = {
  receipt: string
  kind: 'chat' | 'pet' | 'test' | 'setup' | 'event'
  day?: string
  minute?: number
  ref?: string
  ttl: number
  subscription: { endpoint: string; keys: { p256dh: string; auth: string } }
  publicKey: string
  privateKey: string
}

async function exchange(action: string, ticket: string, result: object = {}) {
  const url = Deno.env.get('SUPABASE_URL')
  const key =
    JSON.parse(Deno.env.get('SUPABASE_SECRET_KEYS') || '{}')?.default ||
    Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')
  if (!url || !key) throw Error('configuration')
  const headers = new Headers({ 'Content-Type': 'application/json', apikey: key })
  if (key.startsWith('eyJ')) headers.set('Authorization', 'Bearer ' + key)
  const response = await fetch(new URL('/rest/v1/rpc/duo_push_worker', url), {
    method: 'POST',
    headers,
    redirect: 'error',
    signal: AbortSignal.timeout(5000),
    body: JSON.stringify({ p_action: action, p_ticket: ticket, p_result: result }),
  })
  if (!response.ok) throw Error('database')
  const data = await response.text()
  return data ? JSON.parse(data) : null
}

async function send(job: Job) {
  const address = new URL(job.subscription.endpoint)
  if (
    address.protocol !== 'https:' ||
    address.username ||
    address.password ||
    address.port ||
    address.hash ||
    !providers.test(address.hostname) ||
    !['chat', 'test', 'pet', 'event'].includes(job.kind)
  )
    return 400
  const activity = job.kind === 'event'
  if (
    activity &&
    (!job.day ||
      !/^\d{4}-\d\d-\d\d$/.test(job.day) ||
      typeof job.minute !== 'number' ||
      !Number.isInteger(job.minute) ||
      job.minute < 0 ||
      job.minute >= 1440 ||
      !job.ref ||
      !/^[0-9a-f]{20}$/.test(job.ref))
  )
    return 400
  const payload = activity
    ? { kind: job.kind, day: job.day, minute: job.minute, ref: job.ref }
    : { kind: job.kind }
  const request = webpush.generateRequestDetails(job.subscription, JSON.stringify(payload), {
    vapidDetails: { subject, publicKey: job.publicKey, privateKey: job.privateKey },
    TTL: job.ttl,
    urgency: 'high',
    topic: activity ? 'event-' + job.ref : 'song-song-' + job.kind,
    contentEncoding: 'aes128gcm',
  })
  const headers = new Headers()
  for (const [key, value] of Object.entries(request.headers)) {
    if (key.toLowerCase() !== 'content-length') headers.set(key, String(value))
  }
  const reply = await fetch(address, {
    method: 'POST',
    headers,
    body: new Uint8Array(request.body),
    redirect: 'error',
    signal: AbortSignal.timeout(7000),
  })
  await reply.body?.cancel().catch(() => {})
  return reply.status
}

Deno.serve(async (req: Request) => {
  if (req.method !== 'POST' || !req.headers.get('content-type')?.startsWith('application/json'))
    return respond(403)
  if (!req.body || Number(req.headers.get('content-length')) > 200) return respond(400)
  let ticket: string
  try {
    const reader = req.body.getReader()
    let text = ''
    while (true) {
      const { done, value } = await reader.read()
      if (done) break
      if (value.length + text.length > 200) {
        await reader.cancel()
        return respond(400)
      }
      text += new TextDecoder().decode(value)
    }
    ticket = JSON.parse(text)?.ticket
    if (typeof ticket !== 'string' || !uuid.test(ticket)) return respond(403)
  } catch {
    return respond(400)
  }
  try {
    const job: Job | null = await exchange('claim', ticket)
    if (!job || !uuid.test(job.receipt)) return respond(403)
    if (job.kind === 'setup') {
      // Only the public half is available to authenticated browsers.
      const keys = webpush.generateVAPIDKeys()
      if (!(await exchange('finish', job.receipt, { status: 201, ...keys }))) return respond(503)
      return respond(204)
    }
    const status = await send(job).catch(() => 0)
    if (!(await exchange('finish', job.receipt, { status }))) return respond(503)
    return respond(status >= 200 && status < 300 ? 204 : 502)
  } catch {
    // No logging of capability URLs, key material or user activity.
    return respond(503)
  }
})
