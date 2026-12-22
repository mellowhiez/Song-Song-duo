import type { DailyState, DayEntry } from './daily.ts'
import type { FocusAction, Wallet } from './focus.ts'
import { notifications } from './notifications.ts'
import type { SupabaseClient } from '@supabase/supabase-js'
import type { Person } from './engine.ts'
import type { Envelope } from './chatCrypto.ts'
export type Overview = {
  today: string
  me: Person
  streak: number
  best: number
  a: string[]
  b: string[]
  room: string | null
  creator: Person | null
  last_peer: number
}
export type Letter = Envelope & { seq: number; created_at: string }
export const pageSize = 40
const fields = 'seq,id,sender,nonce,sealed,created_at'
export function together(db: SupabaseClient, scope: string) {
  return {
    scope,
    alerts: notifications(db, scope),
    async daily(): Promise<DailyState> {
      const { data, error } = await db.rpc('duo_daily_state').abortSignal(AbortSignal.timeout(12000))
      if (error || !data?.clocks || !Number.isFinite(data.server) || !Number.isFinite(data.total))
        throw Error('daily')
      return data
    },
    async journal(
      slot: Person,
      day: string | null = null,
      body: string | null = null,
      rev: number | null = null,
    ): Promise<DayEntry> {
      const { data, error } = await db
        .rpc('duo_journal', { p_slot: slot, p_day: day, p_body: body, p_rev: rev })
        .abortSignal(AbortSignal.timeout(12000))
      if (error || !data?.summary || typeof data.body !== 'string' || !Array.isArray(data.marked))
        throw Error('journal')
      return data
    },
    watchFocus(wake: () => void) {
      const channel = db
        .channel('paired-focus')
        .on('postgres_changes', { event: '*', schema: 'public', table: 'duo_focus_status' }, () => wake())
        .subscribe((status) => {
          if (status === 'SUBSCRIBED') wake()
        })
      return () => {
        void db.removeChannel(channel)
      }
    },
    async focus(action: FocusAction, minutes: number | null, revision: number | null): Promise<Wallet> {
      const { data, error } = await db
        .rpc('duo_focus', { p_action: action, p_minutes: minutes, p_rev: revision })
        .abortSignal(AbortSignal.timeout(12000))
      if (error || !data || !Number.isFinite(data.server) || !Number.isFinite(data.total))
        throw Error('focus')
      return data
    },
    async read(me: Person): Promise<Overview> {
      const { data, error } = await db.rpc('duo_overview')
      if (error || !data || data.me !== me || !Array.isArray(data.a) || !Array.isArray(data.b))
        throw Error('overview')
      return data
    },
    async checkIn(slot: Person) {
      const { error } = await db.from('duo_checkins').insert({ slot })
      if (error && error.code !== '23505') throw Error('checkin')
    },
    async begin(creator: Person, fingerprint: string) {
      const { error } = await db.from('duo_chat_room').insert({ creator, fingerprint })
      if (error && error.code !== '23505') throw Error('room')
    },
    async messages(range: { before?: number; after?: number } = {}): Promise<Letter[]> {
      let q = db.from('duo_messages').select(fields)
      if (range.before) q = q.lt('seq', range.before)
      if (range.after) q = q.gt('seq', range.after)
      const { data, error } = await q.order('seq', { ascending: !!range.after }).limit(pageSize)
      if (error || !data) throw Error('messages')
      return range.after ? data : data.reverse()
    },
    async send({ id, sender, nonce, sealed }: Envelope): Promise<Letter> {
      // Explicit allow-list: no plaintext or key is accepted here. A retry of
      // a lost response reuses the exact envelope and can recover its receipt.
      const r = await db.from('duo_messages').insert({ id, sender, nonce, sealed }).select(fields).single()
      if (r.error?.code === '23505') {
        const { data } = await db.from('duo_messages').select(fields).eq('id', id).maybeSingle()
        if (data?.nonce === nonce && data?.sender === sender && data?.sealed === sealed) return data
      }
      if (r.error || !r.data) throw Error('send')
      return r.data
    },
    listen(wake: (message?: Letter) => void) {
      const channel = db
        .channel('pair-activity')
        .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'duo_checkins' }, () => wake())
        .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'duo_chat_room' }, () => wake())
        .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'duo_messages' }, (event) =>
          wake(event.new as Letter),
        )
        .subscribe((status) => {
          if (status === 'SUBSCRIBED') wake()
        })
      return () => {
        void db.removeChannel(channel)
      }
    },
  }
}
export type TogetherAPI = ReturnType<typeof together>
export const other = (me: Person): Person => (me === 'a' ? 'b' : 'a')
export function progress(streak: number) {
  const level = Math.floor(streak / 10)
  return { level, remaining: 10 - (streak % 10), next: 10 * (level + 1), size: level / (level + 4) }
}
