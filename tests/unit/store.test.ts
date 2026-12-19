import 'fake-indexeddb/auto'
import { afterEach, describe, expect, it, vi } from 'vitest'
import * as db from '../../src/store/db'
import { ServiceStore } from '../../src/store/store'

const opened: ServiceStore[] = []
afterEach(async () => {
  opened.splice(0).forEach((s) => s.stop())
  await db.closeForTests()
  await new Promise<void>((ok) => {
    const r = indexedDB.deleteDatabase(db.DB_NAME)
    r.onsuccess = r.onerror = () => ok()
  })
})

/** Accès à la base, avec pannes simulables. */
function io() {
  const fail = { load: 0, save: 0 }
  return {
    fail,
    load: () => (fail.load-- > 0 ? Promise.reject(new Error('lecture impossible')) : db.load()),
    save: (...a: Parameters<typeof db.save>) => (fail.save-- > 0 ? Promise.reject(new Error('quota')) : db.save(...a)),
  }
}

/** Une fenêtre. Sans `broadcast`, seule la vérification de révision à l'écriture protège. */
async function open(x = io(), broadcast = false): Promise<ServiceStore> {
  const s = new ServiceStore(x, broadcast)
  opened.push(s)
  await s.start()
  await s.flushed()
  return s
}

describe('deux fenêtres sur la même base', () => {
  it('une copie périmée ne peut pas annuler un envoi fait ailleurs', async () => {
    const a = await open()
    a.dispatch({ type: 'demo', now: Date.now() })
    await a.flushed()
    const b = await open() // B charge le même service de démo
    const three = a.get().state!.orders.find((o) => o.id === '3 int')!
    const t4 = b.get().state!.orders.find((o) => o.id === 'T4')!

    expect(a.dispatch({ type: 'send', uid: three.uid, now: Date.now() })).toBe(true)
    await a.flushed()
    b.dispatch({ type: 'claim', uid: t4.uid }) // B ne sait pas encore que A a écrit
    await b.flushed()

    const saved = (await db.load())!
    expect(saved.state.orders).toHaveLength(2)
    expect(saved.state.sent.map((o) => o.id)).toEqual(['3 int'])
    expect(saved.state.stock).toEqual(a.get().state!.stock)
    // B est averti et bloqué jusqu'au rechargement.
    expect(b.get()).toMatchObject({ stale: true, lost: true })
    expect(b.dispatch({ type: 'claim', uid: t4.uid })).toBe(false)
    // Après rechargement, B voit l'envoi de A et peut reprendre.
    await b.reload()
    expect(b.get().stale).toBe(false)
    expect(b.get().state!.sent).toHaveLength(1)
    expect(b.dispatch({ type: 'claim', uid: t4.uid })).toBe(true)
    await b.flushed()
    expect((await db.load())!.state.orders.find((o) => o.uid === t4.uid)!.call).toBe(true)
  })

  it('une annulation dans une fenêtre périmée est refusée aussi', async () => {
    const a = await open()
    a.dispatch({ type: 'demo', now: Date.now() })
    await a.flushed()
    const b = await open()
    a.dispatch({ type: 'setStock', stock: Array(9).fill(7) })
    await a.flushed()
    b.undo()
    await b.flushed()
    expect((await db.load())!.state.stock).toEqual(Array(9).fill(7))
    expect(b.get().stale).toBe(true)
  })

  it("avec BroadcastChannel, l'autre fenêtre est bloquée dès l'écriture, avant toute action", async () => {
    const a = await open(io(), true)
    const b = await open(io(), true)
    a.dispatch({ type: 'setStock', stock: Array(9).fill(2) })
    await a.flushed()
    await new Promise((r) => setTimeout(r, 20))
    expect(b.get()).toMatchObject({ stale: true, lost: false })
    expect(a.get().stale).toBe(false)
    await b.reload()
    expect(b.get().state!.stock).toEqual(Array(9).fill(2))
  })
})

describe('erreur de lecture', () => {
  it("n'écrase jamais un service existant par un service vide", async () => {
    const a = await open()
    a.dispatch({ type: 'demo', now: Date.now() })
    await a.flushed()
    const before = (await db.load())!.state

    const x = io()
    x.fail.load = 1
    const b = new ServiceStore(x, false)
    opened.push(b)
    await b.start()
    expect(b.get().state).toBeNull()
    expect(b.get().loadError).toBe(true)
    // Aucune action possible tant que la lecture n'a pas réussi.
    expect(b.dispatch({ type: 'setStock', stock: Array(9).fill(1) })).toBe(false)
    await b.flushed()
    expect((await db.load())!.state).toEqual(before)

    await b.retry()
    expect(b.get().loadError).toBe(false)
    expect(b.get().state).toEqual(before)
  })
})

describe('échec d’écriture', () => {
  it('réessaie la dernière écriture sans nouvelle action', async () => {
    const x = io()
    const a = await open(x)
    x.fail.save = 1
    a.dispatch({ type: 'setStock', stock: Array(9).fill(3) })
    await a.flushed()
    expect(a.get().saveError).not.toBe('')
    await a.retrySave()
    expect(a.get().saveError).toBe('')
    expect((await db.load())!.state.stock).toEqual(Array(9).fill(3))
  })
})


describe('nouvelle tentative pendant une écriture (revue Codex de 404b674)', () => {
  it('ne rejoue pas un état dépassé pendant une écriture', async () => {
    const x = io()
    const a = await open(x)
    const { demo } = await import('../../src/domain/service')
    const order = demo().orders[1]
    a.dispatch({ type: 'saveOrder', order })
    await a.flushed()
    x.fail.save = 1
    a.dispatch({ type: 'setStock', stock: Array(9).fill(10) })
    await a.flushed()
    a.dispatch({ type: 'send', uid: order.uid, now: Date.now() })
    await a.retrySave()
    expect((await db.load())!.state).toEqual(a.get().state)
  })

  it('la relance automatique (5 s) pendant une écriture lente ne fait pas disparaître un envoi', async () => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] })
    try {
      const fail = { save: 0 }
      let release: (() => void) | null = null
      const slow = {
        load: db.load,
        save: async (...p: Parameters<typeof db.save>) => {
          if (fail.save-- > 0) throw new Error('quota')
          if (release === null) await new Promise<void>((ok) => (release = ok)) // la 1re écriture réussie traîne
          return db.save(...p)
        },
      }
      const a = new ServiceStore(slow, false)
      opened.push(a)
      release = () => undefined // lecture initiale et service vide : pas de retard
      await a.start()
      await a.flushed()
      release = null
      const { demo } = await import('../../src/domain/service')
      const order = { ...demo().orders[1], call: true }
      fail.save = 1
      a.dispatch({ type: 'saveOrder', order })
      await a.flushed() // échec : nouvelle tentative programmée dans 5 s
      expect(a.get().saveError).not.toBe('')
      a.dispatch({ type: 'send', uid: order.uid, now: Date.now() }) // écriture lente en cours
      await Promise.resolve()
      await vi.advanceTimersByTimeAsync(5000) // la relance automatique tombe pendant l'écriture
      ;(release as unknown as () => void)()
      await vi.runAllTimersAsync()
      await a.flushed()
      const saved = (await db.load())!.state
      expect(saved.orders).toHaveLength(0)
      expect(saved.sent.map((o) => o.uid)).toEqual([order.uid])
      expect(saved).toEqual(a.get().state)
    } finally {
      vi.useRealTimers()
    }
  })
})
