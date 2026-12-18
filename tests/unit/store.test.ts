import 'fake-indexeddb/auto'
import { afterEach, describe, expect, it } from 'vitest'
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


describe('clôture du service', () => {
  const sendAll = (s: ServiceStore, n: number) => {
    const st = s.get().state!
    st.orders.filter((o) => o.call).slice(0, n).forEach((o) => s.dispatch({ type: 'send', uid: o.uid, now: Date.now() }))
  }

  it('range le service clos et ouvre le suivant dans la même écriture', async () => {
    const a = await open()
    a.dispatch({ type: 'setStock', stock: Array(9).fill(40) })
    a.dispatch({ type: 'saveOrder', order: { ...(await import('../../src/domain/service')).demo().orders[1], uid: 'x1' } })
    a.dispatch({ type: 'send', uid: 'x1', now: Date.now() })
    a.dispatch({ type: 'saveOrder', order: { ...(await import('../../src/domain/service')).demo().orders[2], uid: 'x2' } })
    await a.flushed()
    const before = a.get().state!
    expect(a.closeService({ date: '2026-12-19', slot: 'midi' })).toBe(true)
    await a.flushed()

    const [r] = await db.listRecords()
    expect(r.serviceId).toBe(before.serviceId)
    expect(r.sent.map((o) => o.uid)).toEqual(['x1'])
    expect(r.unsent.map((o) => o.uid)).toEqual(['x2'])
    expect(r.stockStart).toEqual(Array(9).fill(40))
    const saved = (await db.load())!
    expect(saved.state).toMatchObject({ date: '2026-12-19', slot: 'midi', orders: [], sent: [], stockReady: false })
    expect(saved.undo).toEqual([]) // la clôture ne s'annule pas
    expect(a.get().canUndo).toBe(false)
  })

  it('ne garde ni la démo ni un service vide', async () => {
    const a = await open()
    a.closeService({ date: '2026-12-19', slot: 'midi' })
    a.dispatch({ type: 'rush', now: Date.now() })
    sendAll(a, 2)
    a.closeService({ date: '2026-12-19', slot: 'soir' })
    await a.flushed()
    expect(await db.listRecords()).toEqual([])
    expect((await db.load())!.state).toMatchObject({ date: '2026-12-19', slot: 'soir', demo: false })
  })

  it("une écriture ratée garde le service clos et le range à la nouvelle tentative", async () => {
    const x = io()
    const a = await open(x)
    a.dispatch({ type: 'saveOrder', order: { ...(await import('../../src/domain/service')).demo().orders[1], uid: 'x1' } })
    a.dispatch({ type: 'send', uid: 'x1', now: Date.now() })
    await a.flushed()
    x.fail.save = 1
    a.closeService({ date: '2026-12-20', slot: 'midi' })
    await a.flushed()
    expect(a.get().saveError).not.toBe('')
    expect(await db.listRecords()).toEqual([])
    expect((await db.load())!.state.sent).toHaveLength(1) // rien de perdu : le service reste ouvert en base
    await a.retrySave()
    expect((await db.listRecords()).map((r) => r.sent.length)).toEqual([1])
    expect((await db.load())!.state).toMatchObject({ date: '2026-12-20', sent: [] })
  })

  it("une fenêtre périmée ne peut pas clore : rien n'est rangé ni écrasé", async () => {
    const a = await open()
    a.dispatch({ type: 'saveOrder', order: { ...(await import('../../src/domain/service')).demo().orders[1], uid: 'x1' } })
    await a.flushed()
    const b = await open()
    a.dispatch({ type: 'send', uid: 'x1', now: Date.now() })
    await a.flushed()
    b.closeService({ date: '2026-12-20', slot: 'midi' })
    await b.flushed()
    expect(b.get().stale).toBe(true)
    expect(await db.listRecords()).toEqual([])
    expect((await db.load())!.state.sent).toHaveLength(1)
  })

  it('retire un service de l’historique', async () => {
    const a = await open()
    a.dispatch({ type: 'saveOrder', order: { ...(await import('../../src/domain/service')).demo().orders[1], uid: 'x1' } })
    a.closeService({ date: '2026-12-20', slot: 'midi' })
    await a.flushed()
    const [r] = await db.listRecords()
    await db.removeRecord(r.serviceId)
    expect(await db.listRecords()).toEqual([])
    expect((await db.load())!.state.date).toBe('2026-12-20')
  })
})
