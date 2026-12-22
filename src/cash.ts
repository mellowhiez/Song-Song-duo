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
