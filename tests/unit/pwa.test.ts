import { afterEach, describe, expect, it, vi } from 'vitest'

vi.mock('virtual:pwa-register', () => ({ registerSW: () => async () => undefined }))
const { checkAccess, onAccessExpired } = await import('../../src/pwa')

const reply = (init: { status?: number; type?: ResponseType; html?: boolean }) =>
  vi.fn(async () => ({
    status: init.status ?? 200,
    ok: (init.status ?? 200) < 300,
    type: init.type ?? 'basic',
    headers: new Headers({ 'content-type': init.html ? 'text/html' : 'application/javascript' }),
  })) as unknown as typeof fetch

describe('session Cloudflare Access expirée', () => {
  let seen = false
  const stop = onAccessExpired((e) => (seen = e))
  afterEach(() => vi.unstubAllGlobals())

  it('redirection vers la connexion : expirée ; service worker reçu : valide ; hors ligne : inchangé', async () => {
    vi.stubGlobal('fetch', reply({ type: 'opaqueredirect', status: 0 }))
    await checkAccess()
    expect(seen).toBe(true)
    vi.stubGlobal('fetch', vi.fn(async () => Promise.reject(new TypeError('hors ligne'))))
    await checkAccess()
    expect(seen).toBe(true) // une coupure réseau ne dit rien de la session
    vi.stubGlobal('fetch', reply({}))
    await checkAccess()
    expect(seen).toBe(false)
    vi.stubGlobal('fetch', reply({ html: true })) // page de connexion servie à la place du script
    await checkAccess()
    expect(seen).toBe(true)
    vi.stubGlobal('fetch', reply({ status: 403 }))
    await checkAccess()
    expect(seen).toBe(true)
    stop()
  })
})
