import { useEffect, useRef, useState } from 'react'
import {
  ArrowUpRight,
  ArrowDownLeft,
  Wallet,
  Bike,
  Coffee,
  ShoppingBag,
  Home,
  HeartPulse,
  Ticket,
  Ellipsis,
  ChevronLeft,
  ChevronRight,
  ChevronDown,
  Check,
  LoaderCircle,
  Trash2,
  Eye,
  EyeOff,
  Pencil,
  RefreshCw,
  LockKeyhole,
  CalendarDays,
} from 'lucide-react'
import { Dialog } from './ui.tsx'
import type { TogetherAPI } from './together.ts'
import { pretty, shift, weekdays, wd, type Person } from './engine.ts'
import {
  categories,
  dong,
  cashTotals,
  parseCash,
  type CashDay,
  type CashItem,
  type CashChange,
  type Category,
  type CashKind,
} from './cash.ts'

const symbols = {
  food: Coffee,
  transport: Bike,
  shopping: ShoppingBag,
  home: Home,
  health: HeartPulse,
  fun: Ticket,
  other: Ellipsis,
  income: ArrowDownLeft,
  balance: Wallet,
}
const titles = { ...categories, income: 'Tiền vào', balance: 'Ghi nhận số dư' }
type Edit = {
  id: string
  kind: CashKind
  category: Category
  raw: string
  note: string
  included: boolean
  existing: boolean
}

export function Cash({ api, me, close }: { api: TogetherAPI; me: Person; close: () => void }) {
  const [snapshot, set] = useState<CashDay>()
  const [request, select] = useState<{ day: string | null }>({ day: null })
  const [draft, edit] = useState<Edit>()
  const [error, warn] = useState('')
  const [loading, load] = useState(true)
  const [hidden, hide] = useState(false)
  const [saving, save] = useState(false)
  const [clash, flag] = useState(false)
  const busy = useRef(false)
  const amount = parseCash(draft?.raw ?? '')
  const first = snapshot?.balance === null
  const today = snapshot?.day === snapshot?.today
  const value = (n: number) => (hidden ? '•••••• ₫' : dong(n))
  const totals = cashTotals(snapshot?.rows ?? [])
  const ready = !!draft && amount !== null && (draft.kind === 'balance' || amount > 0) && !clash
  const balance = draft?.kind === 'balance'
  const title = !draft
    ? 'Chi tiêu'
    : balance
      ? first
        ? 'Số dư ban đầu'
        : 'Cập nhật số dư'
      : draft.existing
        ? 'Sửa giao dịch'
        : draft.kind === 'expense'
          ? 'Thêm khoản chi'
          : 'Thêm khoản thu'
  useEffect(() => {
    let active = true
    set(undefined)
    load(true)
    warn('')
    api
      .cash(me, request.day)
      .then((data) => {
        if (active) set(data)
      })
      .catch(() => {
        if (active) warn('Chưa tải được sổ chi tiêu. Vui lòng thử lại.')
      })
      .finally(() => {
        if (active) load(false)
      })
    return () => {
      active = false
    }
  }, [api, me, request])
  useEffect(() => {
    if (!snapshot || draft || saving) return
    let active = true
    const refresh = () => {
      if (!document.hidden)
        void api
          .cash(me, request.day)
          .then((data) => {
            if (active && (data.rev > snapshot.rev || data.today !== snapshot.today)) set(data)
          })
          .catch(() => {})
    }
    const id = window.setInterval(refresh, 30000)
    document.addEventListener('visibilitychange', refresh)
    window.addEventListener('online', refresh)
    return () => {
      active = false
      clearInterval(id)
      window.removeEventListener('online', refresh)
      document.removeEventListener('visibilitychange', refresh)
    }
  }, [api, me, snapshot, draft, saving, request])
  function start(kind: CashKind, item?: CashItem) {
    warn('')
    flag(false)
    edit({
      id: item?.id ?? crypto.randomUUID(),
      kind,
      existing: !!item,
      included: item?.included ?? false,
      category: item?.kind === 'expense' ? (item.category as Category) : 'food',
      raw: item ? String(item.amount) : '',
      note: item?.note ?? '',
    })
  }
  function back() {
    if (busy.current) return
    if (!draft) {
      close()
      return
    }
    edit(undefined)
    warn('')
    flag(false)
  }
  async function apply(removing = false) {
    if (!draft || !snapshot || busy.current || clash || (!ready && !removing)) return
    if (
      removing &&
      (!draft.existing ||
        !window.confirm(
          draft.included
            ? 'Xóa giao dịch khỏi lịch sử và giữ nguyên số dư?'
            : 'Xóa giao dịch này và tính lại số dư?',
        ))
    )
      return
    busy.current = true
    save(true)
    warn('')
    const change: CashChange = removing
      ? { action: 'remove', id: draft.id }
      : {
          action: draft.existing ? 'edit' : 'create',
          id: draft.id,
          kind: draft.kind,
          amount: amount!,
          included: draft.included,
          category: draft.kind === 'expense' ? draft.category : draft.kind,
          note: draft.note.trim(),
        }
    try {
      const data = await api.cash(me, snapshot.day, change, snapshot.rev)
      set(data)
      if (data.conflict) {
        const row = data.rows.find((r) => r.id === draft.id)
        const done =
          change.action === 'remove'
            ? !row
            : !!row &&
              row.kind === change.kind &&
              row.amount === change.amount &&
              row.note === change.note &&
              row.category === change.category
        if (!done) {
          flag(true)
          warn('Sổ vừa thay đổi trên thiết bị khác. Quay lại xem số dư mới trước khi nhập lại.')
          return
        }
      }
      edit(undefined)
    } catch {
      warn('Chưa xác nhận được giao dịch. Kiểm tra kết nối và thử lại.')
    } finally {
      busy.current = false
      save(false)
    }
  }
  function dateLabel(day: string) {
    return (
      (today ? 'Hôm nay' : weekdays[wd(day)]) +
      ' · ' +
      pretty(day) +
      (snapshot?.today.slice(0, 4) === day.slice(0, 4) ? '' : '/' + day.slice(0, 4))
    )
  }
  const inflow = draft?.kind === 'income'
  const next =
    amount === null ? null : balance ? amount : (snapshot?.balance ?? 0) + (inflow ? amount : -amount)
  return (
    <Dialog
      key={draft?.id ?? 'list'}
      className="pairSheet cashSheet"
      title={title}
      close={back}
      locked={saving}
      foot={
        draft && (
          <>
            <button className="soft" disabled={saving} onClick={back}>
              Quay lại
            </button>
            <button type="submit" form="cash-form" className="primary grow" disabled={!ready || saving}>
              {saving ? <LoaderCircle className="spin" size={17} /> : <Check size={17} />}
              {balance
                ? 'Lưu số dư'
                : draft.existing
                  ? 'Lưu thay đổi'
                  : inflow
                    ? 'Lưu khoản thu'
                    : 'Lưu khoản chi'}
            </button>
          </>
        )
      }
    >
      {loading ? (
        <div className="logLoading">
          <LoaderCircle className="spin" size={20} />
          Đang mở sổ…
        </div>
      ) : !snapshot ? (
        <div className="logLoading">
          <p role="alert">{error}</p>
          <button className="soft" onClick={() => select({ ...request })}>
            <RefreshCw size={16} />
            Thử lại
          </button>
        </div>
      ) : draft ? (
        <form
          id="cash-form"
          onSubmit={(e) => {
            e.preventDefault()
            void apply()
          }}
          autoComplete="off"
        >
          <fieldset disabled={saving || clash}>
            <div className="cashAmount">
              <label htmlFor="vnd">{balance ? 'Số tiền đang có' : dateLabel(snapshot.day)}</label>
              <div>
                <input
                  id="vnd"
                  inputMode="numeric"
                  maxLength={19}
                  placeholder="0"
                  aria-label="Số tiền"
                  value={draft.raw}
                  onChange={(e) => edit({ ...draft, raw: e.target.value })}
                />
                <b>₫</b>
              </div>
              <small>
                {draft.raw && amount === null
                  ? 'Nhập số nguyên, tối đa 15 chữ số.'
                  : amount !== null
                    ? dong(amount)
                    : 'Đơn vị đồng Việt Nam'}
              </small>
            </div>
            {!balance && (
              <div className="cashQuick">
                {[10000, 20000, 50000, 100000].map((n) => (
                  <button
                    type="button"
                    key={n}
                    disabled={(amount ?? 0) + n > 999999999999999}
                    onClick={() => edit({ ...draft, raw: String((amount ?? 0) + n) })}
                  >
                    +{n / 1000}k
                  </button>
                ))}
              </div>
            )}
            {draft.kind === 'expense' && (
              <div>
                <h3>Danh mục</h3>
                <div className="cashCats">
                  {(Object.keys(categories) as Category[]).map((c) => {
                    const Icon = symbols[c]
                    return (
                      <button
                        key={c}
                        type="button"
                        aria-pressed={draft.category === c}
                        onClick={() => edit({ ...draft, category: c })}
                      >
                        <Icon size={17} />
                        {categories[c]}
                      </button>
                    )
                  })}
                </div>
              </div>
            )}
            <label className="cashNote">
              Ghi chú <span>· Không bắt buộc</span>
              <input
                type="text"
                aria-label="Ghi chú"
                placeholder={
                  balance
                    ? 'Ví dụ, tiền mặt và ngân hàng'
                    : inflow
                      ? 'Ví dụ, tiền lương'
                      : 'Ví dụ, cà phê sáng'
                }
                value={draft.note}
                maxLength={140}
                onChange={(e) => edit({ ...draft, note: e.target.value })}
              />
            </label>
            {!balance && !draft.existing && (
              <label className="cashIncluded">
                <input
                  type="checkbox"
                  checked={draft.included}
                  onChange={(e) => edit({ ...draft, included: e.target.checked })}
                />
                Đã tính trong số dư hiện tại
              </label>
            )}
            <p className="cashHelp">
              {balance
                ? first
                  ? 'Nhập số tiền hiện có. Khi ghi lại khoản đã chi trước đó, chọn “Đã tính trong số dư hiện tại”.'
                  : 'Số dư mới thay thế số hiện tại và được ghi vào lịch sử. Thao tác này không tính là thu hay chi.'
                : draft.included
                  ? 'Chỉ ghi vào lịch sử và tổng trong ngày. Số dư hiện tại sẽ giữ nguyên.'
                  : draft.existing
                    ? 'Khi lưu, số dư sẽ được tính lại theo khoản đã sửa.'
                    : next !== null && !hidden
                      ? 'Số dư sau giao dịch · ' + dong(next)
                      : inflow
                        ? 'Khoản thu sẽ cộng vào số dư hiện tại.'
                        : 'Khoản chi sẽ trừ vào số dư hiện tại.'}
            </p>
            {draft.existing && (
              <button type="button" className="cashDelete" onClick={() => void apply(true)}>
                <Trash2 size={16} />
                Xóa giao dịch
              </button>
            )}
          </fieldset>
          {error && (
            <p className="logIssue" role="alert">
              {error}
            </p>
          )}
        </form>
      ) : (
        <>
          <section className="cashHero">
            <div className="cashHeroTop">
              <Wallet size={18} />
              <span>Số dư hiện tại</span>
              {!first && (
                <button aria-label={hidden ? 'Hiện số dư' : 'Ẩn số dư'} onClick={() => hide(!hidden)}>
                  {hidden ? <EyeOff size={17} /> : <Eye size={17} />}
                </button>
              )}
            </div>
            {snapshot.balance === null ? (
              <>
                <strong>Chưa có số dư</strong>
                <button className="cashSet" onClick={() => start('balance')}>
                  <Pencil size={13} />
                  Nhập số dư
                </button>
              </>
            ) : (
              <>
                <strong
                  key={snapshot.balance}
                  aria-live="polite"
                  className={String(snapshot.balance).length > 10 ? 'largeNumber' : ''}
                >
                  {value(snapshot.balance)}
                </strong>
                {today ? (
                  <button className="cashSet" onClick={() => start('balance')}>
                    <Pencil size={13} />
                    Cập nhật số dư
                  </button>
                ) : (
                  <button className="cashSet" onClick={() => select({ day: null })}>
                    Về hôm nay
                  </button>
                )}
              </>
            )}
          </section>
          {first ? (
            <div className="cashFirst">
              <h3>Bắt đầu từ số tiền bạn đang có</h3>
              <p>Ghi từng khoản chi và thu để theo dõi số tiền còn lại mỗi ngày.</p>
            </div>
          ) : (
            <>
              <div className="cashNav">
                <button
                  aria-label="Ngày trước"
                  disabled={snapshot.day <= '1900-01-01'}
                  onClick={() => select({ day: shift(snapshot.day, -1) })}
                >
                  <ChevronLeft size={18} />
                </button>
                <label>
                  <CalendarDays size={16} />
                  {dateLabel(snapshot.day)}
                  <ChevronDown size={14} />
                  <input
                    type="date"
                    aria-label="Ngày giao dịch"
                    min="1900-01-01"
                    max={snapshot.today}
                    value={snapshot.day}
                    onChange={(e) => {
                      const d = e.target.value
                      if (d && d <= snapshot.today && d >= '1900-01-01')
                        select({ day: d === snapshot.today ? null : d })
                    }}
                  />
                </label>
                <button
                  aria-label="Ngày sau"
                  disabled={today}
                  onClick={() =>
                    select({ day: shift(snapshot.day, 1) >= snapshot.today ? null : shift(snapshot.day, 1) })
                  }
                >
                  <ChevronRight size={18} />
                </button>
              </div>
              <div className="cashFlows">
                <button className="cashOut" onClick={() => start('expense')} aria-label="Thêm khoản chi">
                  <span>
                    <ArrowUpRight size={17} />
                    Đã chi
                  </span>
                  <strong>{hidden ? '•••• ₫' : totals.expense}</strong>
                  <b>+ Khoản chi</b>
                </button>
                <button onClick={() => start('income')} aria-label="Thêm khoản thu">
                  <span>
                    <ArrowDownLeft size={17} />
                    Đã thu
                  </span>
                  <strong>{hidden ? '•••• ₫' : totals.income}</strong>
                  <b>+ Khoản thu</b>
                </button>
              </div>
              <section className="cashList">
                <h3>Giao dịch trong ngày</h3>
                {snapshot.rows.length === 0 && (
                  <p className="cashHelp">Chưa ghi giao dịch nào trong ngày này.</p>
                )}
                {snapshot.rows.map((row) => {
                  const Icon = symbols[row.category]
                  const recorded = row.kind === 'balance'
                  const Tag = recorded ? 'div' : 'button'
                  return (
                    <Tag
                      className={'cashItem ' + row.kind}
                      key={row.id}
                      onClick={recorded ? undefined : () => start(row.kind, row)}
                    >
                      <i>
                        <Icon size={18} />
                      </i>
                      <span>
                        <strong>{row.note || titles[row.category]}</strong>
                        <small>
                          {row.time}
                          {row.included ? ' · Đã tính vào số dư' : ''}
                          {row.note ? ' · ' + titles[row.category] : ''}
                        </small>
                      </span>
                      <b>
                        {row.kind === 'expense' ? '−' : recorded ? '' : '+'}
                        {value(row.amount)}
                      </b>
                      {!recorded && <ChevronRight size={15} />}
                    </Tag>
                  )
                })}
              </section>
            </>
          )}
          <div className="cashPrivate">
            <LockKeyhole size={13} />
            Chỉ bạn xem được trong ứng dụng · Tách biệt với coin
          </div>
        </>
      )}
    </Dialog>
  )
}
