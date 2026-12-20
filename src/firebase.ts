import { initializeApp } from 'firebase/app'
import { getAuth, GoogleAuthProvider, onAuthStateChanged, signInWithPopup, signOut } from 'firebase/auth'
import { doc, getDocFromServer, getFirestore, onSnapshot, runTransaction } from 'firebase/firestore'
import { type Provider, authFail, check, stale } from './provider.ts'
import { type Book, lanes, empty } from './engine.ts'
export function make(): Provider {
  const projectId = import.meta.env.VITE_FIREBASE_PROJECT_ID
  if (!projectId || !import.meta.env.VITE_FIREBASE_API_KEY || !import.meta.env.VITE_FIREBASE_APP_ID)
    throw Error('Thiếu cấu hình Firebase')
  const app = initializeApp({
    apiKey: import.meta.env.VITE_FIREBASE_API_KEY,
    projectId,
    appId: import.meta.env.VITE_FIREBASE_APP_ID,
    authDomain: projectId + '.firebaseapp.com',
  })
  const db = getFirestore(app),
    auth = getAuth(app)
  return {
    async login() {
      const p = new GoogleAuthProvider()
      p.setCustomParameters({ prompt: 'select_account' })
      await signInWithPopup(auth, p)
    },
    async logout() {
      await signOut(auth)
      location.replace(location.pathname)
    },
    watch(next, onError, paused) {
      let version = 0,
        unsubs: (() => void)[] = []
      function stop() {
        version++
        unsubs.forEach((stop) => stop())
        unsubs = []
      }
      const cancel = onAuthStateChanged(auth, async (user) => {
        stop()
        next(null, 'a')
        if (!user) return
        const token = version
        try {
          const pair = (await getDocFromServer(doc(db, 'access', 'pair'))).data()
          if (token !== version) return
          const me =
            user.emailVerified && pair && (user.email === pair.a ? 'a' : user.email === pair.b ? 'b' : null)
          if (!me) return onError(authFail)
          const s = empty(),
            seen = new Set<string>(),
            fallback = new Set<string>()
          for (const key of lanes) {
            unsubs.push(
              onSnapshot(
                doc(db, 'books', key),
                { includeMetadataChanges: true },
                (d) => {
                  if (token !== version || d.metadata.hasPendingWrites) return
                  if (d.metadata.fromCache) {
                    fallback.add(key)
                    paused(true)
                    return
                  }
                  fallback.delete(key)
                  paused(fallback.size > 0)
                  s[key] = d.exists() ? (d.data() as Book) : empty()[key]
                  seen.add(key)
                  if (seen.size === 3) {
                    try {
                      next(check({ ...s }), me)
                    } catch {
                      stop()
                      onError('Dữ liệu lịch không hợp lệ.')
                    }
                  }
                },
                () => {
                  stop()
                  onError(authFail)
                },
              ),
            )
          }
        } catch {
          if (token === version) onError(authFail)
        }
      })
      return () => {
        stop()
        cancel()
      }
    },
    async save(key, b) {
      return runTransaction(db, async (tx) => {
        const ref = doc(db, 'books', key),
          cur = await tx.get(ref)
        if ((cur.data()?.rev ?? 0) !== b.rev) throw Error(stale)
        const next = { ...b, rev: b.rev + 1 }
        tx.set(ref, next)
        return next
      })
    },
  }
}
