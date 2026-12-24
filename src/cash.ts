export const categories = {
  food: 'Ăn uống',
  transport: 'Đi lại',
  shopping: 'Mua sắm',
  home: 'Nhà cửa',
  health: 'Sức khỏe',
  fun: 'Giải trí',
  other: 'Khác',
}
export type Category = keyof typeof categories
export type CashKind = 'expense' | 'income' | 'balance'
export type CashItem = {
  id: string
  kind: CashKind
  category: Category | 'income' | 'balance'
  included: boolean
  amount: number
  note: string
  createdRev?: number
  time: string
}
export type CashChange =
  | ({ action: 'create' | 'edit' } & Omit<CashItem, 'time'>)
  | { action: 'remove'; id: string }
export type CashDay = {
  day: string
  today: string
  balance: number | null
  rev: number
  rows: CashItem[]
  conflict: boolean
  owner: 'a' | 'b'
  mode: 'legacy' | 'locked' | 'shared' | 'private'
  cutoff: number
}
const format = new Intl.NumberFormat('vi-VN', { maximumFractionDigits: 0 })
export const dong = (n: number) => format.format(n) + ' ₫'
export function parseCash(raw: string) {
  const s = raw.trim()
  if (!/^([0-9]+|[0-9]{1,3}(\.[0-9]{3})+)$/.test(s)) return null
  const digits = s.replaceAll('.', '')
  return digits.length <= 15 ? Number(digits) : null
}
export function cashTotals(rows: CashItem[]) {
  let expense = 0n,
    income = 0n
  for (const row of rows) {
    if (row.kind === 'expense') expense += BigInt(row.amount)
    if (row.kind === 'income') income += BigInt(row.amount)
  }
  return { expense: format.format(expense) + ' ₫', income: format.format(income) + ' ₫' }
}

const limit = 999999999999999
export const validAmount = (n: unknown): n is number =>
  typeof n === 'number' && Number.isSafeInteger(n) && Math.abs(n) <= limit
function checkItem(row: CashItem) {
  if (
    !row ||
    typeof row.id !== 'string' ||
    !row.id ||
    !['balance', 'income', 'expense'].includes(row.kind) ||
    (row.kind === 'expense' ? !Object.hasOwn(categories, row.category) : row.category !== row.kind) ||
    !validAmount(row.amount) ||
    row.amount < 0 ||
    (row.amount === 0 && row.kind !== 'balance') ||
    typeof row.note !== 'string' ||
    [...row.note].length > 140 ||
    typeof row.included !== 'boolean' ||
    typeof row.time !== 'string' ||
    !/^([01]\d|2[0-3]):[0-5]\d$/.test(row.time) ||
    (row.createdRev !== undefined && (!Number.isSafeInteger(row.createdRev) || row.createdRev < 1))
  )
    throw Error('cash row')
}
export function checkRows(rows: CashItem[], rev: number) {
  if (!Array.isArray(rows)) throw Error('cash rows')
  const ids = new Set<string>()
  for (const row of rows) {
    checkItem(row)
    if (ids.has(row.id) || (row.createdRev ?? 0) > rev) throw Error('cash duplicate')
    ids.add(row.id)
  }
}
export function updatedCash(book: CashDay, change: CashChange, time: string) {
  const prev = book.rows.find((r) => r.id === change.id)
  if (change.action === 'create' ? !!prev : !prev || prev.kind === 'balance') throw Error('cash id')
  let balance = book.balance ?? 0,
    cutoff = book.cutoff
  const rev = book.rev + 1
  if (prev && !prev.included) balance += prev.kind === 'expense' ? prev.amount : -prev.amount
  let rows = book.rows.filter((r) => r.id !== change.id)
  if (change.action !== 'remove') {
    const { id, kind, amount, note, category } = change
    if (kind === 'balance' ? !!prev || book.day !== book.today : book.balance === null)
      throw Error('cash change')
    const row: CashItem = {
      id,
      kind,
      amount,
      note,
      category,
      time: prev?.time ?? time,
      createdRev: prev ? prev.createdRev : rev,
      included: kind === 'balance' ? false : (prev?.included ?? change.included),
    }
    checkItem(row)
    if (kind === 'balance') {
      cutoff = rev
      balance = amount
      rows = rows.map((r) => (r.kind === 'balance' ? r : { ...r, included: true }))
    } else if (!row.included) balance += kind === 'expense' ? -amount : amount
    rows = prev ? book.rows.map((r) => (r.id === id ? row : r)) : [row, ...rows]
  }
  if (!validAmount(balance)) throw Error('cash limit')
  return { balance, cutoff, rows }
}
