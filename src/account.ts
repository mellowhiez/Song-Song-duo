export type Credentials = { email: string; password: string; code?: string }
export class LoginProblem extends Error {
  activated: boolean
  constructor(message: string, activated = false) {
    super(message)
    this.activated = activated
  }
}
export function accountAccess(
  url: string,
  publishableKey: string,
  signIn: (account: { email: string; password: string }) => Promise<{ error: { status?: number } | null }>,
) {
  const endpoint = new URL('/functions/v1/calendar-activate', url)
  const unavailable = 'Chưa kết nối được dịch vụ kích hoạt. Vui lòng thử lại.'
  const tryLogin = 'Nếu bạn đã đặt mật khẩu, hãy chọn Đăng nhập.'
  async function checkInvitationService() {
    const r = await fetch(endpoint, {
      headers: { apikey: publishableKey },
      credentials: 'omit',
      cache: 'no-store',
      redirect: 'error',
      signal: AbortSignal.timeout(12000),
    })
    if (!r.ok || (await r.json()).ok !== true) throw new LoginProblem(unavailable)
  }
  async function login(input?: Credentials) {
    if (!input) throw new LoginProblem('Hãy nhập Gmail và mật khẩu riêng của lịch.')
    const email = input.email.trim().toLowerCase()
    const { password } = input
    const activating = input.code !== undefined
    if (!/^[^\s@]{1,64}@gmail\.com$/.test(email))
      throw new LoginProblem('Hãy nhập địa chỉ Gmail đã được mời.')
    if (activating) {
      const code = input.code!.replace(/[\s-]/g, '').toUpperCase()
      if (!/^[A-HJ-NP-Z2-9]{24}$/.test(code))
        throw new LoginProblem('Mã mời có 24 chữ và số. Hãy sao chép cả mã trên thẻ của bạn.')
      if ([...password].length < 10 || !password.trim() || password.includes('\0'))
        throw new LoginProblem('Hãy đặt mật khẩu riêng có ít nhất 10 ký tự.')
      if (new TextEncoder().encode(password).length > 72)
        throw new LoginProblem('Mật khẩu quá dài. Hãy dùng tối đa 72 byte, gồm cả dấu tiếng Việt.')
      let r: Response
      try {
        r = await fetch(endpoint, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', apikey: publishableKey },
          credentials: 'omit',
          cache: 'no-store',
          redirect: 'error',
          signal: AbortSignal.timeout(25000),
          body: JSON.stringify({ email, password, code }),
        })
      } catch {
        throw new LoginProblem(
          'Mất kết nối khi kích hoạt. Hãy thử đăng nhập bằng mật khẩu vừa đặt trước khi thử lại.',
        )
      }
      if (r.status === 429) throw new LoginProblem('Bạn đã thử nhiều lần. Hãy đợi một chút rồi thử lại.')
      if (r.status === 422)
        throw new LoginProblem('Hãy chọn mật khẩu mạnh hơn, có cả chữ, số và ký tự đặc biệt.')
      if (r.status === 403)
        throw new LoginProblem('Gmail hoặc mã mời chưa đúng, mã đã dùng hoặc hết hạn. ' + tryLogin)
      if (!r.ok || (await r.json()).ok !== true) throw new LoginProblem(unavailable + ' ' + tryLogin)
    }
    const { error } = await signIn({ email, password }).catch(() => ({ error: { status: 0 } }))
    if (error && activating)
      throw new LoginProblem('Đã kích hoạt. Hãy đăng nhập bằng mật khẩu bạn vừa đặt.', true)
    if (error?.status === 429) throw new LoginProblem('Bạn đã thử nhiều lần. Hãy đợi một chút rồi thử lại.')
    if (error && (!error.status || error.status >= 500))
      throw new LoginProblem('Chưa kết nối được dịch vụ đăng nhập. Hãy kiểm tra mạng rồi thử lại.')
    if (error)
      throw new LoginProblem('Hãy kiểm tra Gmail và mật khẩu của lịch. Lần đầu sử dụng, chọn Kích hoạt.')
  }
  return { checkInvitationService, login }
}
