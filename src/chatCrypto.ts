import type { Person } from './engine.ts'

export type Envelope = { id: string; sender: Person; nonce: string; sealed: string }
export type Vault = { fingerprint: string; key: CryptoKey }
const encoder = new TextEncoder()
function encode(data: Uint8Array) {
  return btoa(String.fromCharCode(...data))
    .replaceAll('+', '-')
    .replaceAll('/', '_')
    .replace(/=+$/, '')
}
function decode(text: string) {
  if (!/^[A-Za-z0-9_-]+$/.test(text)) throw Error('encoding')
  const bytes = Uint8Array.from(atob(text.replaceAll('-', '+').replaceAll('_', '/')), (c) => c.charCodeAt(0))
  if (encode(bytes) !== text) throw Error('noncanonical')
  return bytes
}
export function newPairCode() {
  return 'ss1.' + encode(crypto.getRandomValues(new Uint8Array(32)))
}
export async function openVault(code: string): Promise<Vault> {
  const value = code.replace(/\s/g, '')
  if (!/^ss1\.[A-Za-z0-9_-]{43}$/.test(value)) throw Error('code')
  const raw = decode(value.slice(4))
  try {
    const fingerprint = encode(new Uint8Array(await crypto.subtle.digest('SHA-256', raw)))
    const key = await crypto.subtle.importKey('raw', raw, 'AES-GCM', false, ['encrypt', 'decrypt'])
    return { fingerprint, key }
  } finally {
    raw.fill(0)
  }
}
function params(vault: Vault, id: string, sender: Person, iv: Uint8Array<ArrayBuffer>) {
  if (iv.length !== 12 || !['a', 'b'].includes(sender)) throw Error('envelope')
  return {
    name: 'AES-GCM',
    iv,
    tagLength: 128,
    additionalData: encoder.encode(['song-song', 'v1', vault.fingerprint, id, sender].join(':')),
  }
}
export async function seal(vault: Vault, sender: Person, body: string): Promise<Envelope> {
  if (!body.trim() || body.length > 2000) throw Error('length')
  const id = crypto.randomUUID(),
    iv = crypto.getRandomValues(new Uint8Array(12))
  const sealed = await crypto.subtle.encrypt(params(vault, id, sender, iv), vault.key, encoder.encode(body))
  return { id, sender, nonce: encode(iv), sealed: encode(new Uint8Array(sealed)) }
}
export async function unseal(vault: Vault, row: Envelope) {
  const plain = await crypto.subtle.decrypt(
    params(vault, row.id, row.sender, decode(row.nonce)),
    vault.key,
    decode(row.sealed),
  )
  return new TextDecoder('utf-8', { fatal: true }).decode(plain)
}

// Reuse the existing non-extractable chat key. Domain separation and the
// expected author/day/revision keep a journal packet bound to its context.
function journalParams(
  vault: Vault,
  author: Person,
  day: string,
  revision: number,
  iv: Uint8Array<ArrayBuffer>,
) {
  if (
    iv.length !== 12 ||
    !['a', 'b'].includes(author) ||
    !/^\d{4}-\d{2}-\d{2}$/.test(day) ||
    !Number.isSafeInteger(revision) ||
    revision < 1
  )
    throw Error('journal context')
  return {
    name: 'AES-GCM',
    iv,
    tagLength: 128,
    additionalData: encoder.encode(
      ['song-song', 'journal', 'v1', vault.fingerprint, author, day, revision].join(':'),
    ),
  }
}
export async function sealJournal(vault: Vault, author: Person, day: string, revision: number, text: string) {
  if (!text || text.length > 12000) throw Error('journal length')
  const iv = crypto.getRandomValues(new Uint8Array(12))
  const bytes = await crypto.subtle.encrypt(
    journalParams(vault, author, day, revision, iv),
    vault.key,
    encoder.encode(text),
  )
  return { nonce: encode(iv), sealed: encode(new Uint8Array(bytes)) }
}
export async function unsealJournal(
  vault: Vault,
  author: Person,
  day: string,
  revision: number,
  nonce: string,
  sealed: string,
) {
  if (sealed.length > 64024 || nonce.length !== 16) throw Error('journal size')
  const bytes = await crypto.subtle.decrypt(
    journalParams(vault, author, day, revision, decode(nonce)),
    vault.key,
    decode(sealed),
  )
  return new TextDecoder('utf-8', { fatal: true }).decode(bytes)
}

// A remembered key is a non-extractable CryptoKey scoped to this account and
// origin. Neither the pairing string nor the message history goes into storage.
export function deviceVault(scope: string, change?: Vault | null): Promise<Vault | undefined> {
  return new Promise((resolve, reject) => {
    const open = indexedDB.open('song-song-keys-v1', 1)
    open.onupgradeneeded = () => open.result.createObjectStore('devices')
    open.onerror = open.onblocked = () => reject(Error('storage'))
    open.onsuccess = () => {
      const db = open.result
      try {
        const tx = db.transaction('devices', change === undefined ? 'readonly' : 'readwrite')
        const store = tx.objectStore('devices')
        const request =
          change === undefined ? store.get(scope) : change ? store.put(change, scope) : store.delete(scope)
        tx.oncomplete = () => {
          db.close()
          resolve(change === undefined ? request.result : undefined)
        }
        tx.onabort = () => {
          db.close()
          reject(Error('storage'))
        }
      } catch (e) {
        db.close()
        reject(e)
      }
    }
  })
}
