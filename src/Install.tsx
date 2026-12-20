import { useEffect, useState, useSyncExternalStore } from 'react'
import { Check, ChevronLeft, Download, Share, EllipsisVertical } from 'lucide-react'
import { Dialog } from './ui.tsx'
import './install.css'

type Prompt = Event & {
  prompt: () => Promise<void>
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>
}
// Listen from startup so an offer that arrives before login is still usable in Settings.
const standalone = matchMedia('(display-mode: standalone)')
const listeners = new Set<() => void>()
let offered: Prompt | null = null,
  installed = false
function update() {
  listeners.forEach((fn) => fn())
}
function subscribe(fn: () => void) {
  listeners.add(fn)
  return () => {
    listeners.delete(fn)
  }
}
function snapshot() {
  return installed || standalone.matches || (navigator as Navigator & { standalone?: boolean }).standalone
    ? 'installed'
    : offered
}
standalone.addEventListener('change', update)
window.addEventListener('beforeinstallprompt', (event) => {
  event.preventDefault()
  offered = event as Prompt
  update()
})
window.addEventListener('appinstalled', () => {
  offered = null
  installed = true
  update()
})
export function useInstalled() {
  return useSyncExternalStore(subscribe, snapshot) === 'installed'
}
export function InstallSheet({ close, back }: { close: () => void; back?: () => void }) {
  const state = useSyncExternalStore(subscribe, snapshot)
  const ios =
    /iP(hone|od|ad)/.test(navigator.userAgent) ||
    (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)
  const android = /Android/.test(navigator.userAgent)
  const [busy, pending] = useState(false)
  const [detail, note] = useState('')
  const done = state === 'installed'
  const native = !!state && !done
  useEffect(() => {
    if (done) note('')
  }, [done])
  async function promptInstall() {
    if (!state || state === 'installed' || busy) return
    const prompt = state
    pending(true)
    note('')
    offered = null
    update()
    try {
      await prompt.prompt()
      const answer = await prompt.userChoice
      note(
        answer.outcome === 'accepted'
          ? 'Bạn đã chọn cài. Hãy kiểm tra biểu tượng Song song trên máy.'
          : 'Bạn vẫn có thể cài sau từ menu trình duyệt.',
      )
    } catch {
      note('Hãy thử cài từ menu trình duyệt theo hướng dẫn bên dưới.')
    } finally {
      pending(false)
    }
  }
  return (
    <Dialog
      className="installSheet"
      title="Cài Song song"
      close={close}
      locked={busy}
      foot={
        <>
          {back && (
            <button className="soft" disabled={busy} onClick={back}>
              <ChevronLeft size={15} /> Cài đặt
            </button>
          )}
          {native || busy ? (
            <button className="primary grow" disabled={busy} onClick={promptInstall}>
              <Download size={18} />
              {busy ? 'Đang cài…' : 'Cài ứng dụng'}
            </button>
          ) : (
            <button className="primary grow" onClick={close}>
              {done ? (
                <>
                  <Check size={17} />
                  Xong
                </>
              ) : (
                'Đã hiểu'
              )}
            </button>
          )}
        </>
      }
    >
      <div className="installPreview">
        <div>
          <img src="./touch.png" width={74} height={74} alt="" />
          <b>Song song</b>
        </div>
        <div>
          <h3>
            {done ? 'Đã cài Song song' : ios || android ? 'Mở từ Màn hình chính' : 'Mở như một ứng dụng'}
          </h3>
          <p>
            {done
              ? 'Mở lịch bằng biểu tượng Song song trên máy.'
              : 'Chạm vào biểu tượng để mở lịch trong cửa sổ riêng, không cần tìm lại tab.'}
          </p>
        </div>
      </div>
      {!done && (
        <>
          {detail && (
            <p className="small" role="status">
              {detail}
            </p>
          )}
          {ios ? (
            <ol className="installSteps">
              <li>
                Mở trang này bằng <b>Safari</b>. Chạm <Share size={16} /> <b>Chia sẻ</b> trong menu của trang.
              </li>
              <li>
                Chọn <b>Thêm vào Màn hình chính</b>. Nếu chưa thấy, kéo xuống và chọn <b>Sửa tác vụ</b>.
              </li>
              <li>
                Bật <b>Mở dưới dạng ứng dụng web</b> nếu có. Giữ tên <b>Song song</b> rồi chạm <b>Thêm</b>.
              </li>
            </ol>
          ) : native ? (
            <p className="small">
              Bấm <b>Cài ứng dụng</b> bên dưới rồi xác nhận trong hộp thoại của trình duyệt.
            </p>
          ) : android ? (
            <ol className="installSteps">
              <li>
                Mở trang bằng <b>Chrome</b>. Chạm <EllipsisVertical size={16} /> ở cạnh thanh địa chỉ.
              </li>
              <li>
                Chọn <b>Cài đặt và tạo lối tắt</b> hoặc <b>Thêm vào Màn hình chính</b>, rồi chọn{' '}
                <b>Cài đặt</b>.
              </li>
            </ol>
          ) : (
            <p className="small">
              Trong Chrome hoặc Edge, chọn biểu tượng cài đặt trên thanh địa chỉ hoặc mở menu trình duyệt và
              chọn cài trang này dưới dạng ứng dụng. Trên Safari của máy Mac, chọn <b>Tệp → Thêm vào Dock</b>.
            </p>
          )}
          <p className="installTip">
            Lịch cần kết nối mạng. Lần đầu mở từ biểu tượng mới, bạn có thể cần đăng nhập và nhập lại mã ghép
            đôi để đọc tin nhắn.
          </p>
        </>
      )}
    </Dialog>
  )
}
