import { LoginProblem } from './account.ts'

export type PasswordAPI = ReturnType<typeof passwordAccess>
type AuthIssue = { status?: number; code?: string }
const encoder = new TextEncoder()
const hex = (bytes: Uint8Array) => Array.from(bytes, (v) => v.toString(16).padStart(2, '0')).join('')
const offline = 'Mất kết nối. Hãy thử đăng nhập bằng mật khẩu mới trước khi thử lại.'
const invalid = 'Gmail hoặc mã khôi phục chưa đúng, mã đã dùng hoặc đã hết hạn.'
const issueFailed = 'Không thể cập nhật mã. Kiểm tra mạng và phiên đăng nhập rồi thử lại.'

export function validatePassword(value: string) {
  if ([...value].length < 10 || !value.trim() || value.includes('\0'))
    throw new LoginProblem('Hãy đặt mật khẩu riêng có ít nhất 10 ký tự.')
  if (encoder.encode(value).length > 72)
    throw new LoginProblem('Mật khẩu quá dài. Hãy dùng tối đa 72 byte, gồm cả dấu tiếng Việt.')
}
export function passwordAccess(
  url: string,
  publishableKey: string,
  change: (password: string) => Promise<{ error: AuthIssue | null }>,
  saveDigest: (digest: string | null) => Promise<boolean>,
) {
  async function update(password: string) {
    validatePassword(password)
    const { error } = await change(password).catch(() => {
      throw new LoginProblem(offline)
    })
    if (!error) return
    if (error.code === 'same_password') throw new LoginProblem('Hãy chọn mật khẩu khác mật khẩu hiện tại.')
    if (error.code === 'weak_password')
      throw new LoginProblem('Hãy đặt mật khẩu mạnh hơn, có cả chữ, số và ký tự đặc biệt.')
    if (error.status === 429) throw new LoginProblem('Bạn đã thử nhiều lần. Hãy đợi vài phút rồi thử lại.')
    if (
      error.status === 401 ||
      error.status === 403 ||
      error.code?.includes('reauthentication') ||
      error.code === 'current_password_required'
    )
      throw new LoginProblem(
        'Cần xác minh lại. Giữ phiên này và mở “Quên mật khẩu” trên trình duyệt khác để dùng mã khôi phục.',
      )
    throw new LoginProblem('Chưa đổi được mật khẩu. Hãy kiểm tra mạng và thử lại.')
  }
  async function recover(email: string, code: string, password: string) {
    email = email.toLowerCase().trim()
    code = code.replace(/[\s-]/g, '').toLowerCase()
    if (!/^[^\s@]{1,64}@gmail\.com$/.test(email))
      throw new LoginProblem('Nhập đúng địa chỉ Gmail đã dùng cho lịch.')
    if (!/^[a-f0-9]{32}$/.test(code))
      throw new LoginProblem('Hãy dán đủ 32 ký tự của mã khôi phục. Mã mời và mã chat không dùng được ở đây.')
    validatePassword(password)
    const r = await fetch(new URL('/functions/v1/calendar-recover', url), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', apikey: publishableKey },
      credentials: 'omit',
      cache: 'no-store',
      redirect: 'error',
      signal: AbortSignal.timeout(25000),
      body: JSON.stringify({ email, code, password }),
    }).catch(() => {
      throw new LoginProblem(offline)
    })
    if (r.status === 403) throw new LoginProblem(invalid)
    if (r.status === 422)
      throw new LoginProblem(
        'Mật khẩu bị từ chối. Hãy tạo mã khôi phục mới và chọn mật khẩu mạnh hơn, khác mật khẩu cũ.',
      )
    if (r.status === 429) throw new LoginProblem('Hãy đợi vài phút rồi thử lại. Bạn có thể cần tạo mã mới.')
    if (!r.ok || (await r.json()).ok !== true)
      throw new LoginProblem(
        'Chưa xác nhận được kết quả. Thử đăng nhập bằng mật khẩu mới. Nếu mã đã dùng, hãy tạo mã khác.',
      )
  }
  async function issue() {
    const code = hex(crypto.getRandomValues(new Uint8Array(16)))
    const digest = hex(new Uint8Array(await crypto.subtle.digest('SHA-256', encoder.encode(code))))
    if (!(await saveDigest(digest).catch(() => false))) throw new LoginProblem(issueFailed)
    return code.match(/.{4}/g)!.join('-')
  }
  async function revoke() {
    if (!(await saveDigest(null).catch(() => false))) throw new LoginProblem(issueFailed)
  }
  return { update, recover, issue, revoke }
}
