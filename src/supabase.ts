import { together, type TogetherAPI } from './together.ts'
import { deviceVault } from './chatCrypto.ts'
import { passwordAccess } from './passwords.ts'
import { accountAccess } from './account.ts'
import { createClient } from '@supabase/supabase-js'
import { empty, type Lane } from './engine.ts'
import { type Provider, authFail, check, stale } from './provider.ts'
import { pagesConfig } from './connection.ts'
export async function make(): Promise<Provider> {
  const { url, publishableKey } =
    import.meta.env.MODE === 'pages'
      ? await pagesConfig()
      : {
          url: import.meta.env.VITE_SUPABASE_URL,
          publishableKey: import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY,
        }
  const db = createClient(url, publishableKey, {
    auth: { detectSessionInUrl: false, storageKey: 'song-song:' + location.pathname },
  })
  let pair: TogetherAPI | undefined
  return {
    get pair() {
      return pair
    },
    passwords: passwordAccess(
      url,
      publishableKey,
      (password) => db.auth.updateUser({ password }),
      async (digest) => {
        const { data, error } = await db.rpc('duo_set_my_recovery', { p_digest: digest })
        return !error && data === true
      },
    ),
    ...accountAccess(url, publishableKey, (credentials) => db.auth.signInWithPassword(credentials)),
    async logout() {
      if (pair) {
        await Promise.allSettled([deviceVault(pair.scope, null), pair.alerts.signOut()])
      }
      await db.auth.signOut({ scope: 'local' })
      location.replace(location.pathname)
    },
    watch(next, onError, paused) {
      let stopped = false,
        uid = '',
        run = 0,
        channel: ReturnType<typeof db.channel> | null = null,
        ready = false
      const load = async () => {
        if (stopped || !uid) return
        const token = ++run
        const [p, r] = await Promise.all([
          db.rpc('my_calendar_slot'),
          db.from('duo_books').select('slot,rev,payload'),
        ])
        if (stopped || token !== run) return
        if (p.error || r.error) {
          if (ready && (!navigator.onLine || r.status === 0 || r.status >= 500)) {
            paused(true)
            return
          }
          return onError(authFail)
        }
        if ((p.data !== 'a' && p.data !== 'b') || r.data?.length !== 3) return onError(authFail)
        const state = empty()
        for (const row of r.data) state[row.slot as Lane] = { ...row.payload, rev: row.rev }
        try {
          next(check(state), p.data)
          ready = true
          paused(false)
        } catch {
          onError('Không đọc được dữ liệu lịch.')
        }
      }
      const {
        data: { subscription },
      } = db.auth.onAuthStateChange((event, session) => {
        if (stopped) return
        if (!session) {
          run++
          pair = undefined
          uid = ''
          ready = false
          if (channel) {
            void db.removeChannel(channel)
            channel = null
          }
          next(null, 'a')
          return
        }
        if (uid === session.user.id) {
          if (event === 'TOKEN_REFRESHED') setTimeout(load, 0)
          return
        }
        uid = session.user.id
        pair = together(db, [url, location.pathname, uid].join('|'))
        ready = false
        next(null, 'a')
        setTimeout(() => {
          if (stopped || !uid) return
          if (channel) void db.removeChannel(channel)
          channel = db
            .channel('my-calendar')
            .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'duo_books' }, load)
            .subscribe((s) => {
              if (s === 'SUBSCRIBED') void load()
              else if (s === 'CHANNEL_ERROR' || s === 'TIMED_OUT') paused(true)
            })
          void load()
        }, 0)
      })
      const refresh = () => {
        if (!document.hidden) void load()
      }
      const timer = setInterval(refresh, 60000)
      window.addEventListener('online', refresh)
      document.addEventListener('visibilitychange', refresh)
      return () => {
        stopped = true
        subscription.unsubscribe()
        clearInterval(timer)
        if (channel) void db.removeChannel(channel)
        window.removeEventListener('online', refresh)
        document.removeEventListener('visibilitychange', refresh)
      }
    },
    async save(lane, book) {
      const { rev, ...payload } = book
      const r = await db
        .from('duo_books')
        .update({ payload, rev: rev + 1 })
        .eq('slot', lane)
        .eq('rev', rev)
        .select('rev')
        .maybeSingle()
      if (r.error) throw Error('Không lưu được lịch. Hãy kiểm tra kết nối và quyền chỉnh sửa.')
      if (!r.data) throw Error(stale)
      return { ...book, rev: r.data.rev }
    },
  }
}
