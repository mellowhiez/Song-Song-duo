import { initializeTestEnvironment, assertFails, assertSucceeds } from '@firebase/rules-unit-testing'
import { setDoc, doc, getDoc, updateDoc, deleteDoc, setLogLevel } from 'firebase/firestore'
setLogLevel('error')
if (!/^(127\.0\.0\.1|localhost):[0-9]+$/.test(process.env.FIRESTORE_EMULATOR_HOST || ''))
  throw Error('Run only with a local Firestore emulator.')
const t = await initializeTestEnvironment({ projectId: 'demo-song-song' })
try {
  const book = { entries: [], name: 'Test', avatar: 1, color: 1, rev: 1 }
  await t.withSecurityRulesDisabled(async (c) => {
    const db = c.firestore()
    await setDoc(doc(db, 'access/pair'), { a: 'alpha@gmail.com', b: 'beta@gmail.com' })
  })
  const login = (name, verified = true, provider = 'google.com') =>
    t
      .authenticatedContext(name, {
        email: name + '@gmail.com',
        email_verified: verified,
        firebase: { sign_in_provider: provider, identities: {} },
      })
      .firestore()
  const a = login('alpha'),
    b = login('beta')
  await assertSucceeds(getDoc(doc(a, 'access/pair')))
  await assertSucceeds(getDoc(doc(a, 'books/a')))
  await assertSucceeds(setDoc(doc(a, 'books/a'), book))
  await assertSucceeds(setDoc(doc(b, 'books/b'), book))
  await assertSucceeds(setDoc(doc(a, 'books/both'), book))
  await assertSucceeds(getDoc(doc(b, 'books/a')))
  await assertSucceeds(updateDoc(doc(b, 'books/both'), { rev: 2 }))
  await assertFails(updateDoc(doc(a, 'books/both'), { rev: 2 }))
  await assertFails(updateDoc(doc(a, 'books/b'), { rev: 2 }))
  await assertFails(updateDoc(doc(b, 'books/a'), { rev: 2 }))
  await assertFails(setDoc(doc(a, 'access/pair'), { a: 'beta', b: 'alpha' }))
  await assertFails(deleteDoc(doc(a, 'books/a')))
  for (const db of [
    login('third'),
    login('alpha', false),
    login('alpha', true, 'password'),
    t.unauthenticatedContext().firestore(),
  ]) {
    await assertFails(getDoc(doc(db, 'access/pair')))
    await assertFails(getDoc(doc(db, 'books/a')))
    await assertFails(updateDoc(doc(db, 'books/both'), { rev: 3 }))
  }
  console.log('PASS Firestore permissions with 24 operations')
} finally {
  await t.cleanup()
}
