import type { Credentials } from './account.ts'
import {
  type State,
  type Book,
  type Person,
  type Lane,
  empty,
  example,
  vnNow,
  validBook,
  lanes,
} from './engine.ts'
export type Mode = 'demo' | 'supabase' | 'firebase'
export type Viewer = Person | 'demo'
export type Provider = {
  passwords?: import('./passwords.ts').PasswordAPI
  pair?: import('./together.ts').TogetherAPI
  login: (input?: Credentials) => Promise<void>
  checkInvitationService?: () => Promise<void>
  logout: () => Promise<void>
  watch: (
    next: (data: State | null, viewer: Viewer) => void,
    error: (why: string) => void,
    paused: (b: boolean) => void,
  ) => () => void
  save: (lane: Lane, b: Book) => Promise<Book>
}
export const mode = import.meta.env.VITE_PROVIDER || 'demo'
export const authFail = 'Tài khoản chưa được mời hoặc dịch vụ đăng nhập chưa sẵn sàng.'
export const stale = 'Lịch vừa thay đổi trên thiết bị khác. Vui lòng mở lại để sửa.'
export const storageKey = 'song-song:demo:v1:' + location.pathname
export function check(data: State) {
  if (!lanes.every((k) => validBook(data[k])))
    throw Error('Không đọc được lịch này. Hãy kiểm tra dữ liệu gốc.')
  return data
}
export function demoProvider(): Provider {
  const load = () => {
    const raw = localStorage.getItem(storageKey)
    if (raw) return check(JSON.parse(raw))
    const s = example(vnNow().day)
    localStorage.setItem(storageKey, JSON.stringify(s))
    return s
  }
  return {
    async login() {},
    async logout() {},
    watch(next, error) {
      const refresh = () => {
        try {
          next(load(), 'demo')
        } catch {
          error('Không thể đọc lịch thử. Kiểm tra quyền lưu trữ của trình duyệt.')
        }
      }
      const onStorage = (e: StorageEvent) => {
        if (e.key === storageKey) refresh()
      }
      refresh()
      window.addEventListener('storage', onStorage)
      return () => window.removeEventListener('storage', onStorage)
    },
    async save(lane, b) {
      const save = () => {
        const s = load()
        if (s[lane].rev !== b.rev) throw Error(stale)
        const next = { ...b, rev: b.rev + 1 }
        localStorage.setItem(storageKey, JSON.stringify({ ...s, [lane]: next }))
        return next
      }
      return navigator.locks ? navigator.locks.request(storageKey, save) : save()
    },
  }
}
export function blankOrSample(sample: boolean) {
  localStorage.setItem(storageKey, JSON.stringify(sample ? example(vnNow().day) : empty()))
  location.reload()
}
export async function getProvider(): Promise<Provider> {
  if (mode === 'demo') return demoProvider()
  if (mode === 'supabase') return (await import('./supabase.ts')).make()
  if (mode === 'firebase') return (await import('./firebase.ts')).make()
  throw Error('Thiếu cấu hình đăng nhập')
}
