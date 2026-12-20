export class WaitingForConfig extends Error {}
export class WaitingForEmail extends Error {}

export function publicConfig(data: unknown) {
  if (!data || typeof data !== 'object') throw new WaitingForConfig()
  const { url, publishableKey } = data as Record<string, unknown>
  if (
    typeof url !== 'string' ||
    typeof publishableKey !== 'string' ||
    !/^https:\/\/[a-z0-9-]+\.supabase\.co\/?$/.test(url) ||
    !/^sb_publishable_[A-Za-z0-9_-]{10,}$/.test(publishableKey)
  )
    throw new WaitingForConfig()
  return { url: url.replace(/\/$/, ''), publishableKey }
}

export async function pagesConfig() {
  const response = await fetch(new URL('./supabase.json', location.href), {
    cache: 'no-store',
    credentials: 'omit',
    redirect: 'error',
  })
  if (!response.ok) throw new WaitingForConfig()
  const config = publicConfig(await response.json())
  // Check the configured provider without transmitting credentials.
  const status = await fetch(new URL('/auth/v1/settings', config.url), {
    headers: { apikey: config.publishableKey },
    credentials: 'omit',
    redirect: 'error',
    cache: 'no-store',
    signal: AbortSignal.timeout(12000),
  })
  if (!status.ok) throw new Error('Supabase Auth unavailable')
  const settings = await status.json()
  if (settings?.external?.email !== true) throw new WaitingForEmail()
  return config
}
