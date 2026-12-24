import type { SupabaseClient } from '@supabase/supabase-js'
import { sealCash, unsealCash, type CashPacket, type Vault } from './chatCrypto.ts'
import { checkRows, updatedCash, validAmount, type CashDay, type CashChange, type CashItem } from './cash.ts'
import { fmt, vnNow, type Person } from './engine.ts'

type Action = 'read' | 'save' | 'legacy' | 'import' | 'share'
type Write = CashChange | { action: 'share'; shared: boolean } | { action: 'import' }
function validDay(d: string) {
  return (
    /^\d{4}-\d\d-\d\d$/.test(d) &&
    Number.isFinite(Date.parse(d)) &&
    new Date(d).toISOString().slice(0, 10) === d
  )
}
export function cashVault(db: SupabaseClient) {
  async function rpc(
    vault: Vault,
    owner: Person,
    day: string | null,
    action: Action,
    rev: number | null = null,
    payload: object | null = null,
  ) {
    const { data, error } = await db
      .rpc('duo_cash_book', {
        p_owner: owner,
        p_day: day,
        p_room: vault.fingerprint,
        p_action: action,
        p_rev: rev,
        p_data: payload,
      })
      .abortSignal(AbortSignal.timeout(action === 'import' || action === 'legacy' ? 60000 : 15000))
    if (error || data?.owner !== owner) throw Error('cash request')
    return data
  }
  async function decode(vault: Vault, owner: Person, day: string | null, data: any): Promise<CashDay> {
    const blank: CashDay = {
      owner,
      mode: 'locked',
      today: '',
      day: '',
      balance: null,
      rev: 0,
      rows: [],
      cutoff: 0,
      conflict: false,
    }
    if (data.locked === true) return blank
    if (
      !validDay(data.today) ||
      data.day !== (day ?? data.today) ||
      !validDay(data.day) ||
      !Number.isSafeInteger(data.rev) ||
      data.rev < 0
    )
      throw Error('cash snapshot')
    const base = { ...blank, day: data.day, today: data.today, rev: data.rev, conflict: !!data.conflict }
    if (data.legacy) return { ...base, mode: 'legacy' }
    if (!data.rev && !data.head && !data.page && !data.shared) return { ...base, mode: 'private' }
    const head = await unsealCash(vault, owner, 'head', data.rev, data.head)
    if (
      !validAmount(head.balance) ||
      !Number.isSafeInteger(head.cutoff) ||
      head.cutoff < 0 ||
      head.cutoff > data.rev ||
      head.shared !== data.shared ||
      typeof head.shared !== 'boolean'
    )
      throw Error('cash header')
    if (data.page?.rev > data.rev) throw Error('cash revision')
    const rows: CashItem[] = data.page
      ? await unsealCash(vault, owner, data.day, data.page.rev, data.page.packet)
      : []
    checkRows(rows, data.page?.rev ?? 0)
    // A new manual balance covers all previously posted transactions, even on other days.
    for (const r of rows) if (r.kind !== 'balance' && (r.createdRev ?? 0) < head.cutoff) r.included = true
    return {
      ...base,
      mode: head.shared ? 'shared' : 'private',
      balance: head.balance,
      cutoff: head.cutoff,
      rows,
    }
  }
  return {
    async cash(vault: Vault, owner: Person, day: string | null = null) {
      return decode(vault, owner, day, await rpc(vault, owner, day, 'read'))
    },
    async writeCash(vault: Vault, me: Person, book: CashDay, change: Write) {
      if (
        book.owner !== me ||
        book.mode === 'locked' ||
        (book.mode === 'legacy') !== (change.action === 'import')
      )
        throw Error('cash read only')
      const { day, rev } = book
      const next = rev + 1
      let action: Action
      let payload: object
      if (change.action === 'import') {
        const old = await rpc(vault, me, null, 'legacy')
        if (
          old.rev !== rev ||
          !validAmount(old.balance) ||
          !old.pages ||
          typeof old.pages !== 'object' ||
          Array.isArray(old.pages)
        )
          throw Error('cash import')
        // Verify each encrypted day and balance in memory before replacing the old rows.
        async function verified(part: string, body: unknown) {
          const packet = await sealCash(vault, me, part, next, body)
          const plain = await unsealCash(vault, me, part, next, packet)
          if (JSON.stringify(plain) !== JSON.stringify(body)) throw Error('cash verification')
          return packet
        }
        const pages: Record<string, CashPacket> = {}
        for (const [date, rows] of Object.entries(old.pages as Record<string, CashItem[]>)) {
          if (!validDay(date)) throw Error('cash date')
          checkRows(rows, rev)
          pages[date] = await verified(date, rows)
        }
        action = 'import'
        payload = { head: await verified('head', { balance: old.balance, cutoff: 0, shared: false }), pages }
      } else if (change.action === 'share') {
        if (book.balance === null) throw Error('cash empty')
        action = 'share'
        const head = await sealCash(vault, me, 'head', next, {
          balance: book.balance,
          cutoff: book.cutoff,
          shared: change.shared,
        })
        payload = { head, shared: change.shared }
      } else {
        action = 'save'
        const { rows, balance, cutoff } = updatedCash(book, change, fmt(vnNow().minutes))
        const head = await sealCash(vault, me, 'head', next, {
          balance,
          cutoff,
          shared: book.mode === 'shared',
        })
        payload = { head, page: await sealCash(vault, me, day, next, rows) }
      }
      const value = await rpc(vault, me, day, action, rev, payload)
      if (!value.conflict && value.rev !== next) throw Error('cash revision')
      return decode(vault, me, day, value)
    },
  }
}
