const env = process.env
if (env.VITE_PROVIDER === 'supabase') {
  if (
    !/^https:\/\/[a-z0-9-]+\.supabase\.co\/?$/.test(env.VITE_SUPABASE_URL) ||
    !/^sb_publishable_[A-Za-z0-9_-]{10,}$/.test(env.VITE_SUPABASE_PUBLISHABLE_KEY)
  ) {
    throw Error('Cần URL dự án và khóa công khai sb_publishable_ của Supabase. Không dùng khóa quản trị.')
  }
} else if (env.VITE_PROVIDER === 'firebase') {
  if (
    !env.VITE_FIREBASE_APP_ID?.includes(':web:') ||
    !env.VITE_FIREBASE_PROJECT_ID ||
    !env.VITE_FIREBASE_API_KEY?.startsWith('AIza')
  )
    throw Error('Điền đủ thông số của Firebase Web App.')
} else throw Error('Chọn supabase hoặc firebase. Không phát hành bản mẫu lên GitHub Pages.')
