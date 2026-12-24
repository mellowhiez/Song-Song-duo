import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { cashVault } from '../src/cashVault.ts'
import { newPairCode, openVault } from '../src/chatCrypto.ts'
export async function encryptedCash({ db, exec, one, login, a, b, cash }) {
  const secret = newPairCode()
  const vault = await openVault(secret),
    peer = await openVault(secret)
  await exec("reset role;update public.duo_chat_room set fingerprint='" + vault.fingerprint + "'")
  const sql = readFileSync('backend/encrypted-cash.sql', 'utf8').replaceAll(
    'clock_timestamp()',
    "current_setting('localtest.instant')::timestamptz",
  )
  await exec('begin;' + sql + ';commit;')
  const raw = async (
    owner,
    day = null,
    action = 'read',
    rev = null,
    payload = null,
    room = vault.fingerprint,
  ) =>
    (
      await db.query('select public.duo_cash_book($1,$2,$3,$4,$5,$6) as result', [
        owner,
        room,
        day,
        action,
        rev,
        payload,
      ])
    ).rows[0].result
  const api = cashVault({
    rpc(name, params) {
      assert.equal(name, 'duo_cash_book')
      assert.ok(!JSON.stringify(params).includes(secret))
      assert.ok(!JSON.stringify(params).includes('Cà phê'))
      assert.ok(!JSON.stringify(params).includes('Ghi chú riêng'))
      assert.ok(!JSON.stringify(params).includes('"amount"'))
      return {
        abortSignal: async () => ({
          data: await raw(
            params.p_owner,
            params.p_day,
            params.p_action,
            params.p_rev,
            params.p_data,
            params.p_room,
          ),
        }),
      }
    },
  })
  const today = '2026-12-23'
  const read = (owner = 'a', day = null) => api.cash(vault, owner, day)
  const write = (book, change) => api.writeCash(vault, 'a', book, change)
  await exec('set role anon')
  await assert.rejects(raw('a'))
  await login(a)
  await assert.rejects(cash('a'))
  await assert.rejects(one('select * from duo_private.cash_books'))
  await assert.rejects(one('select * from duo_private.cash_pages'))
  await assert.rejects(raw('a', null, 'read', null, null, 'bad'))
  await assert.rejects(raw('b', null, 'legacy'))
  assert.deepEqual(await raw('b'), { locked: true, owner: 'b' })
  const initial = await read()
  assert.equal(initial.mode, 'legacy')
  const fake = { nonce: 'n'.repeat(16), sealed: 's'.repeat(32) }
  await assert.rejects(raw('a', today, 'import', initial.rev, { head: fake, pages: {} }))
  await assert.rejects(raw('a', today, 'save', initial.rev, { head: fake, page: fake }))
  assert.equal((await read()).mode, 'legacy')
  let mine = await write(initial, { action: 'import' })
  assert.equal(mine.balance, 1110000)
  assert.equal(mine.mode, 'private')
  assert.equal((await read('a', '2026-12-22')).rows.length, 2)
  assert.equal((await read('a', '2026-12-21')).rows[0].amount, 90000)
  await assert.rejects(raw('a', null, 'legacy'))
  await exec('reset role')
  assert.equal(await one("select count(*)::int from duo_private.cash_entries where owner_id='" + a + "'"), 0)
  assert.equal(await one("select count(*)::int from duo_private.cash_entries where owner_id='" + b + "'"), 1)
  await login(b)
  assert.equal((await read()).mode, 'locked')
  await login(a)
  const expense = {
    action: 'create',
    id: crypto.randomUUID(),
    amount: 34000,
    category: 'food',
    kind: 'expense',
    included: false,
    note: 'Ghi chú riêng',
  }
  const prior = mine
  mine = await write(mine, expense)
  assert.equal(mine.balance, 1076000)
  assert.equal((await write(prior, expense)).conflict, true)
  assert.equal((await write(prior, { action: 'share', shared: true })).mode, 'private')
  await assert.rejects(raw('a', today, 'save', mine.rev, { head: fake, page: { ...fake, note: 'leak' } }))
  mine = await write(mine, { action: 'share', shared: true })
  await login(b)
  const view = await api.cash(peer, 'a')
  assert.equal(view.balance, 1076000)
  assert.equal(view.rows[0].note, expense.note)
  assert.equal(view.mode, 'shared')
  assert.equal((await read('b')).mode, 'legacy')
  await assert.rejects(api.writeCash(peer, 'b', view, expense))
  await assert.rejects(raw('a', null, 'legacy'))
  for (const action of ['save', 'import', 'share', 'remove', null]) {
    await assert.rejects(raw('a', today, action, mine.rev, { head: fake, page: fake }), /Owner required/)
  }
  await assert.rejects(raw('a', today, 'read', mine.rev, { shared: false }))
  await login(a)
  assert.deepEqual(await read(), mine)
  const income = { ...expense, id: crypto.randomUUID(), kind: 'income', category: 'income', amount: 50000 }
  const past = await write(await read('a', '2026-12-22'), income)
  assert.equal(past.balance, 1126000)
  mine = await write(await read(), {
    ...income,
    kind: 'balance',
    category: 'balance',
    id: crypto.randomUUID(),
    amount: 2000000,
  })
  const covered = await read('a', '2026-12-22')
  assert.ok(covered.rows[0].included)
  assert.equal((await write(covered, { action: 'remove', id: income.id })).balance, 2000000)
  mine = await write(await read(), { action: 'share', shared: false })
  await login(b)
  assert.deepEqual(await raw('a'), { locked: true, owner: 'a' })
  assert.equal((await read('a', '2026-12-22')).mode, 'locked')
  // Exercise first use without a previous ledger, using a clean fixture.
  await exec("reset role;delete from duo_private.cash_accounts where owner_id='" + b + "'")
  await login(b)
  const empty = await read('b')
  assert.equal(empty.balance, null)
  const created = await api.writeCash(peer, 'b', empty, {
    ...expense,
    kind: 'balance',
    category: 'balance',
    amount: 0,
  })
  assert.equal(created.balance, 0)
  assert.equal(created.mode, 'private')
  await login(a)
  assert.equal((await read('b')).mode, 'locked')
  console.log(
    'PASS encrypted owner migration, lookups, day revisions, reconciliation, opt-in, peer denial, revocation and private first use',
  )
}
