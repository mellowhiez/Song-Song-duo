import type { SupabaseClient } from '@supabase/supabase-js'

export type AlertChoice = { chat: boolean; reminder: boolean; events: boolean; minute: number }
type Delivery = 'waiting' | 'accepted' | 'failed' | 'skipped' | null
type ServerState = AlertChoice & { active: boolean; key: string; test: Delivery }
export type DeviceState = {
  active: boolean
  permission: NotificationPermission
  choice: AlertChoice
  key: string
}
export const defaultAlerts: AlertChoice = { chat: true, reminder: true, events: true, minute: 21 * 60 }
export function notificationKind(
  hash: string,
): 'chat' | 'pet' | 'test' | { day: string; minute: number } | null {
  const event = /^#event\/((?:19|20)\d{2}-\d\d-\d\d)\/(\d{1,4})$/.exec(hash)
  if (event) {
    const day = event[1],
      minute = Number(event[2]),
      time = Date.parse(day + 'T00:00:00Z')
    return minute < 1440 && Number.isFinite(time) && new Date(time).toISOString().slice(0, 10) === day
      ? { day, minute }
      : null
  }
  return hash === '#pet' ? 'pet' : hash === '#chat' ? 'chat' : hash === '#notifications' ? 'test' : null
}
export function alertSupport() {
  const ios =
    /iP(hone|od|ad)/.test(navigator.userAgent) ||
    (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)
  const installed =
    (navigator as Navigator & { standalone?: boolean }).standalone ||
    matchMedia('(display-mode: standalone)').matches
  if (ios && !installed) return 'install'
  if (
    !window.isSecureContext ||
    !('serviceWorker' in navigator) ||
    !('PushManager' in window) ||
    !('Notification' in window)
  )
    return 'unsupported'
  return 'ok'
}
function publicBytes(value: string) {
  if (!/^[A-Za-z0-9_-]{87}$/.test(value)) throw Error('configuration')
  const array = Uint8Array.from(atob(value.replaceAll('-', '+').replaceAll('_', '/')), (c) => c.charCodeAt(0))
  if (array.length !== 65 || array[0] !== 4) throw Error('configuration')
  return array
}
function scope() {
  return new URL('./', location.href).href
}

export function notifications(db: SupabaseClient, account: string) {
  let registration: ServiceWorkerRegistration | undefined
  const localKey = 'ss:push-choice:' + account
  const localChoice = () => {
    try {
      const data = JSON.parse(localStorage.getItem(localKey) || 'null')
      if (
        data &&
        typeof data.chat === 'boolean' &&
        typeof data.reminder === 'boolean' &&
        Number.isInteger(data.minute) &&
        data.minute >= 0 &&
        data.minute < 1440
      )
        return { ...data, events: data.events === true } as AlertChoice
    } catch {}
    return defaultAlerts
  }
  async function rpc(action: 'read' | 'save' | 'test' | 'remove', data: object): Promise<ServerState> {
    const { data: response, error } = await db
      .rpc('duo_push_settings', { p_action: action, p_data: data })
      .abortSignal(AbortSignal.timeout(12000))
    if (error || !response) throw Error('settings')
    return response
  }
  async function remove(sub: PushSubscription | null, reg: ServiceWorkerRegistration) {
    if (sub) {
      await rpc('remove', { endpoint: sub.endpoint })
      await sub.unsubscribe().catch(() => false)
    }
    if (reg.getNotifications)
      await reg
        .getNotifications()
        .then((all) => all.forEach((n) => n.close()))
        .catch(() => {})
  }
  async function existing() {
    const reg = await navigator.serviceWorker.getRegistration(scope())
    return reg?.scope === scope() ? reg : undefined
  }
  async function prepare(): Promise<DeviceState> {
    const registered = await navigator.serviceWorker.register(new URL('notify-sw.js', scope()), {
      scope: scope(),
      updateViaCache: 'none',
    })
    if (registered.scope !== scope()) throw Error('scope')
    const ready = await navigator.serviceWorker.ready
    if (!ready.pushManager || ready.scope !== scope()) throw Error('worker')
    registration = ready
    const sub = await ready.pushManager.getSubscription()
    const state = await rpc('read', { endpoint: sub?.endpoint ?? '' })
    publicBytes(state.key)
    const active = !!sub && state.active && Notification.permission === 'granted'
    const choice = active
      ? { chat: state.chat, reminder: state.reminder, events: state.events === true, minute: state.minute }
      : localChoice()
    return { active, choice, key: state.key, permission: Notification.permission }
  }
  async function save(choice: AlertChoice, key: string): Promise<DeviceState> {
    const reg = registration
    if (!reg) throw Error('worker')
    const enabled = choice.chat || choice.reminder || choice.events
    if (enabled) {
      // Request permission right inside the button gesture (required by iOS).
      const decision =
        Notification.permission === 'default'
          ? await Notification.requestPermission()
          : Notification.permission
      if (decision !== 'granted') throw Error(decision === 'denied' ? 'blocked' : 'permission')
    }
    let sub = await reg.pushManager.getSubscription()
    if (enabled) {
      const bytes = publicBytes(key)
      const existingKey = sub?.options?.applicationServerKey
      if (sub && existingKey && new Uint8Array(existingKey).some((b, i) => bytes[i] !== b)) {
        await remove(sub, reg)
        sub = null
      }
      const fresh = !sub
      sub ??= await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: bytes })
      try {
        const { keys } = sub.toJSON()
        if (!keys?.auth || !keys.p256dh) throw Error('subscription')
        const state = await rpc('save', {
          endpoint: sub.endpoint,
          auth: keys.auth,
          p256dh: keys.p256dh,
          key,
          ...choice,
        })
        if (
          !state.active ||
          state.minute !== choice.minute ||
          state.chat !== choice.chat ||
          state.events !== choice.events ||
          state.reminder !== choice.reminder
        )
          throw Error('settings')
      } catch (e) {
        if (fresh) await sub.unsubscribe().catch(() => false)
        throw e
      }
    } else {
      await remove(sub, reg)
    }
    try {
      localStorage.setItem(localKey, JSON.stringify(choice))
    } catch {}
    return { active: enabled, key, choice, permission: Notification.permission }
  }
  async function trial(action: 'test' | 'read') {
    const sub = await registration?.pushManager.getSubscription()
    if (!sub) throw Error('device')
    const response = await rpc(action, { endpoint: sub.endpoint })
    if (!response.active) return 'failed'
    return response.test
  }
  async function signOut() {
    if (!('serviceWorker' in navigator)) return
    const reg = await existing()
    if (!reg?.pushManager) return
    const sub = await reg.pushManager.getSubscription()
    try {
      await remove(sub, reg)
    } catch {
      await sub?.unsubscribe().catch(() => false)
    }
  }
  return { prepare, save, trial, signOut }
}
export type AlertAPI = ReturnType<typeof notifications>
