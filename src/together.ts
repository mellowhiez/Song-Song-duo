import type { DailyState, DayEntry } from './daily.ts'
import type { FocusAction, Wallet } from './focus.ts'
import { notifications } from './notifications.ts'
import type { SupabaseClient } from '@supabase/supabase-js'
import type { Person } from './engine.ts'
import { sealJournal, unsealJournal, type Vault, type Envelope } from './chatCrypto.ts'
import { journalLength, journalReward } from './daily.ts'
import type { CashDay, CashChange } from './cash.ts'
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
      vault: Vault,
      author: Person,
      day: string | null = null,
      body: string | null = null,
      rev: number | null = null,
      confirmedCost: number | null = null,
    ): Promise<DayEntry> {
      if (confirmedCost !== null && (!body || !Number.isSafeInteger(confirmedCost) || confirmedCost <= 0))
        throw Error('makeup price')
      let packet = null
      if (body !== null) {
        if (!day || rev === null) throw Error('journal revision')
        const reward = journalReward(journalLength(body))
        if (body && !reward) throw Error('blank')
        packet =
          body === ''
            ? { remove: true }
            : {
                ...(await sealJournal(vault, author, day, rev + 1, body)),
                reward,
                ...(confirmedCost !== null ? { cost: confirmedCost } : {}),
              }
      }
      const { data, error } = await db
        .rpc('duo_shared_journal', {
          p_author: author,
          p_room: vault.fingerprint,
          p_day: day,
          p_packet: packet,
          p_rev: rev,
        })
        .abortSignal(AbortSignal.timeout(12000))
      if (
        error ||
        !data?.summary ||
        data.author !== author ||
        data.day !== (day ?? data.today) ||
        !Array.isArray(data.marked)
      )
        throw Error('journal')
      let plain = ''
      try {
        if (data.sealed !== null || data.nonce !== null || data.reward !== 0) {
          plain = await unsealJournal(vault, author, data.day, data.rev, data.nonce, data.sealed)
          if (!plain || journalReward(journalLength(plain)) !== data.reward) throw Error()
        }
      } catch {
        throw Error('journal-decrypt')
      }
      return {
        day: data.day,
        today: data.today,
        body: plain,
        rev: data.rev,
        marked: data.marked,
        reward: data.reward,
        summary: data.summary,
        conflict: data.conflict && body !== plain,
        quote: data.quote ?? null,
        blocked: data.blocked ?? null,
        cost: data.cost ?? null,
        late: !!data.late,
      }
    },
    async cash(
      slot: Person,
      day: string | null = null,
      change: CashChange | null = null,
      rev: number | null = null,
    ): Promise<CashDay> {
      const { data, error } = await db
        .rpc('duo_cash_day', { p_slot: slot, p_day: day, p_change: change, p_rev: rev })
        .abortSignal(AbortSignal.timeout(12000))
      if (
        error ||
        !Array.isArray(data?.rows) ||
        !Number.isSafeInteger(data.rev) ||
        data.day !== (day ?? data.today)
      )
        throw Error('cash')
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
