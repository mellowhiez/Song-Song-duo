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
  ShieldCheck,
  UsersRound,
  Pencil,
  RefreshCw,
  LockKeyhole,
  CalendarDays,
} from 'lucide-react'
import { motion, useReducedMotion } from 'motion/react'
import type { Vault } from './chatCrypto.ts'
import { Dialog, Seg } from './ui.tsx'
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

export function Cash({
  api,
  me,
  close,
  vault,
  peerName,
  notice,
}: {
  api: TogetherAPI
  me: Person
  close: () => void
  vault: Vault
  peerName: string
  notice: string
}) {
  const [owner, choose] = useState<Person>(me)
  const mine = owner === me
  const other = me === 'a' ? 'b' : 'a'
  const reduce = useReducedMotion()
  const [confirming, confirm] = useState(false)
  const [backedUp, acknowledge] = useState(false)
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
  const shared = snapshot?.mode === 'shared'
  const first = snapshot?.balance === null
  const today = snapshot?.day === snapshot?.today
  const value = (n: number) => (hidden ? '•••••• ₫' : dong(n))
  const totals = cashTotals(snapshot?.rows ?? [])
  const ready = !!draft && amount !== null && (draft.kind === 'balance' || amount > 0) && !clash
  const balance = draft?.kind === 'balance'
  const title = confirming
    ? 'Quyền xem sổ'
    : !draft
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
  function switchBook(next: Person) {
    if (next === owner || draft || busy.current) return
    set(undefined)
    load(true)
    choose(next)
    select({ day: request.day })
    acknowledge(false)
    warn('')
  }
  useEffect(() => {
    let live = true,
      sequence = 0,
      fetching = false
    const refresh = async (initial = false) => {
      if (!initial && (draft || busy.current || confirming)) return
      const token = ++sequence
      if (!mine && (document.hidden || !navigator.onLine)) {
        fetching = false
        set(undefined)
        warn('Kết nối lại để kiểm tra quyền xem sổ.')
        load(false)
        return
      }
      if (document.hidden && !initial) return
      fetching = true
      try {
        const next = await api.cash(vault, owner, request.day)
        if (live && token === sequence && !busy.current) {
          if (!mine && next.mode !== 'locked' && next.mode !== 'shared') throw Error('not shared')
          set((previous) =>
            previous &&
            previous.owner === owner &&
            next.rev === previous.rev &&
            next.mode === previous.mode &&
            next.today === previous.today &&
            next.day === previous.day
              ? previous
              : next,
          )
          warn('')
        }
      } catch {
        if (live && token === sequence && !busy.current) {
          if (!mine || initial) set(undefined)
          warn('Chưa mở được sổ. Kiểm tra kết nối và mã ghép đôi rồi thử lại.')
        }
      } finally {
        if (token === sequence) fetching = false
        if (live && token === sequence) load(false)
      }
    }
    if (draft || saving || confirming) return
    if (!snapshot || snapshot.owner !== owner || (request.day ?? snapshot.today) !== snapshot.day) {
      set(undefined)
      load(true)
    }
    void refresh(true)
    const wake = () => void refresh()
    const id = window.setInterval(
      () => {
        if (!fetching && !document.hidden) wake()
      },
      mine ? 30000 : 6000,
    )
    document.addEventListener('visibilitychange', wake)
    window.addEventListener('online', wake)
    window.addEventListener('offline', wake)
    return () => {
      live = false
      window.clearInterval(id)
      document.removeEventListener('visibilitychange', wake)
      window.removeEventListener('online', wake)
      window.removeEventListener('offline', wake)
    }
  }, [api, vault, owner, request, mine, draft, saving, confirming])
  async function manage(mode: 'share' | 'import') {
    if (!snapshot || !mine || busy.current || snapshot.owner !== me || (mode === 'import' && !backedUp))
      return
    busy.current = true
    save(true)
    warn('')
    try {
      const data = await api.writeCash(
        vault,
        me,
        snapshot,
        mode === 'import' ? { action: 'import' } : { action: 'share', shared: !shared },
      )
      set(data)
      confirm(false)
      if (data.conflict) warn('Sổ vừa được cập nhật trên máy khác. Kiểm tra lại quyền xem.')
    } catch {
      warn(
        mode === 'import'
          ? 'Chưa xác nhận được việc mã hóa. Mở lại sổ để kiểm tra.'
          : 'Chưa xác nhận được quyền xem. Mở lại sổ để kiểm tra.',
      )
    } finally {
      busy.current = false
      save(false)
    }
  }
  function start(kind: CashKind, item?: CashItem) {
    if (
      !mine ||
      busy.current ||
      snapshot?.owner !== me ||
      !snapshot ||
      !['shared', 'private'].includes(snapshot.mode)
    )
      return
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
    if (confirming) {
      confirm(false)
      warn('')
      return
    }
    if (!draft) {
      close()
      return
    }
    edit(undefined)
    warn('')
    flag(false)
  }
  async function apply(removing = false) {
    if (
      !mine ||
      !draft ||
      !snapshot ||
      snapshot.owner !== me ||
      busy.current ||
      clash ||
      (!ready && !removing)
    )
      return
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
      const data = await api.writeCash(vault, me, snapshot, change)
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
  const Flow = mine ? 'button' : 'div'
  const inflow = draft?.kind === 'income'
  const next =
    amount === null ? null : balance ? amount : (snapshot?.balance ?? 0) + (inflow ? amount : -amount)
  return (
    <Dialog
      key={draft?.id ?? 'list'}
      className={'pairSheet cashSheet' + (!draft && !confirming ? ' cashBrowse' : '')}
      title={title}
      close={back}
      locked={saving}
      foot={
        confirming ? (
          <>
            <button className="soft" disabled={saving} onClick={back}>
              Quay lại
            </button>
            <button
              className={(shared ? 'danger' : 'primary') + ' grow'}
              disabled={saving}
              onClick={() => void manage('share')}
            >
              {saving ? <LoaderCircle size={16} className="spin" /> : <Check size={16} />}
              {shared ? 'Dừng chia sẻ' : 'Cho phép xem'}
            </button>
          </>
        ) : (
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
        )
      }
    >
      {!draft && !confirming && (
        <div className="cashOwners">
          <Seg
            id="cash-owner"
            value={owner}
            onChange={switchBook}
            options={[
              [me, 'Sổ của tôi'],
              [other, 'Sổ của ' + peerName],
            ]}
          />
        </div>
      )}
      {notice && <p className="logIssue">{notice}</p>}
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
      ) : !mine && snapshot.mode !== 'shared' ? (
        <motion.section
          className="cashGate"
          key="locked"
          initial={reduce ? false : { opacity: 0, x: 12 }}
          animate={{ opacity: 1, x: 0 }}
        >
          <span>
            <LockKeyhole size={24} />
          </span>
          <h3>{peerName} chưa chia sẻ sổ</h3>
          <p>Khi {peerName} bật chia sẻ, bạn có thể xem số dư và giao dịch ở đây.</p>
          <button className="soft" onClick={() => select({ ...request })}>
            <RefreshCw size={15} />
            Kiểm tra lại
          </button>
        </motion.section>
      ) : snapshot.mode === 'legacy' ? (
        <section className="cashGate">
          <span>
            <ShieldCheck size={25} />
          </span>
          <h3>Mã hóa sổ hiện có</h3>
          <p>
            Thiết bị này sẽ mã hóa số dư và toàn bộ lịch sử bằng mã ghép đôi của chat. Bản đã mã hóa sẽ thay
            thế dữ liệu cũ trên máy chủ. Sổ vẫn riêng tư.
          </p>
          <p>Nếu mất mã và không còn thiết bị mở khóa, bạn sẽ không đọc lại được sổ.</p>
          <label className="cashIncluded">
            <input
              type="checkbox"
              checked={backedUp}
              disabled={saving}
              onChange={(e) => acknowledge(e.target.checked)}
            />
            Tôi đã lưu mã ghép đôi.
          </label>
          <button className="primary" disabled={!backedUp || saving} onClick={() => void manage('import')}>
            {saving ? <LoaderCircle size={16} className="spin" /> : <LockKeyhole size={16} />}Mã hóa sổ của
            tôi
          </button>
          {error && (
            <p className="logIssue" role="alert">
              {error}
            </p>
          )}
        </section>
      ) : confirming && mine ? (
        <section className="cashGate">
          <span>{shared ? <LockKeyhole size={25} /> : <UsersRound size={25} />}</span>
          <h3>{shared ? 'Dừng chia sẻ với ' + peerName + '?' : 'Cho ' + peerName + ' xem sổ của bạn?'}</h3>
          <p>
            {shared
              ? 'Sau khi tắt, ' +
                peerName +
                ' sẽ không tải được sổ nữa. Những gì đã xem hoặc lưu trước đó vẫn có thể được giữ lại.'
              : peerName +
                ' sẽ thấy số dư hiện tại và tất cả giao dịch, kể cả lịch sử, ghi chú và các khoản mới. Chỉ bạn có thể thêm, sửa hoặc xóa.'}
          </p>
          {!shared && <p>Bạn có thể tắt chia sẻ bất cứ lúc nào.</p>}
          {error && (
            <p className="logIssue" role="alert">
              {error}
            </p>
          )}
        </section>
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
        <motion.div
          key={owner}
          className="cashBook"
          initial={reduce ? false : { opacity: 0.65, x: mine ? -14 : 14 }}
          animate={{ opacity: 1, x: 0 }}
          transition={{ duration: 0.22, ease: [0.22, 0.78, 0.3, 1] }}
        >
          {error && (
            <p className="logIssue" role="alert">
              {error}
            </p>
          )}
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
                {mine && (
                  <button className="cashSet" onClick={() => start('balance')}>
                    <Pencil size={13} />
                    Nhập số dư
                  </button>
                )}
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
                {!mine && today ? (
                  <span className="cashRead">
                    <Eye size={14} />
                    Chỉ xem
                  </span>
                ) : today ? (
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
          {mine && !first && (
            <button
              type="button"
              className="cashShare"
              role="switch"
              aria-checked={shared}
              aria-label={'Cho ' + peerName + ' xem sổ'}
              onClick={() => {
                warn('')
                confirm(true)
              }}
            >
              <UsersRound size={19} />
              <span>
                <b>Cho {peerName} xem sổ</b>
                <small>{shared ? 'Đang chia sẻ · Chỉ bạn được sửa' : 'Đang tắt · Chỉ bạn xem được'}</small>
              </span>
              <i className={'switch ' + (shared ? 'on' : '')} />
            </button>
          )}
          {first ? (
            <div className="cashFirst">
              <h3>Bắt đầu từ số tiền bạn đang có</h3>
              <p>Nhập số dư để theo dõi thu chi. Sau đó bạn có thể bật quyền xem cho {peerName}.</p>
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
                <Flow
                  className="cashOut"
                  onClick={mine ? () => start('expense') : undefined}
                  aria-label={mine ? 'Thêm khoản chi' : undefined}
                >
                  <span>
                    <ArrowUpRight size={17} />
                    Đã chi
                  </span>
                  <strong>{hidden ? '•••• ₫' : totals.expense}</strong>
                  {mine && <b>+ Khoản chi</b>}
                </Flow>
                <Flow
                  onClick={mine ? () => start('income') : undefined}
                  aria-label={mine ? 'Thêm khoản thu' : undefined}
                >
                  <span>
                    <ArrowDownLeft size={17} />
                    Đã thu
                  </span>
                  <strong>{hidden ? '•••• ₫' : totals.income}</strong>
                  {mine && <b>+ Khoản thu</b>}
                </Flow>
              </div>
              <section className="cashList">
                <h3>Giao dịch trong ngày</h3>
                {snapshot.rows.length === 0 && (
                  <p className="cashHelp">Chưa ghi giao dịch nào trong ngày này.</p>
                )}
                {snapshot.rows.map((row) => {
                  const Icon = symbols[row.category]
                  const recorded = row.kind === 'balance'
                  const Tag = recorded || !mine ? 'div' : 'button'
                  return (
                    <Tag
                      className={'cashItem ' + row.kind}
                      key={row.id}
                      onClick={recorded || !mine ? undefined : () => start(row.kind, row)}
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
                      {mine && !recorded && <ChevronRight size={15} />}
                    </Tag>
                  )
                })}
              </section>
            </>
          )}
          <div className="cashPrivate">
            <LockKeyhole size={13} />
            Mã hóa đầu cuối · {mine ? (shared ? 'Đã chia sẻ quyền xem' : 'Sổ riêng') : 'Chỉ xem'}
          </div>
        </motion.div>
      )}
    </Dialog>
  )
}
