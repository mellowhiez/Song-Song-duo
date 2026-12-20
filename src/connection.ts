export class WaitingForConfig extends Error {}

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
  return publicConfig(await response.json())
}
