import 'fake-indexeddb/auto'
import { afterEach, describe, expect, it } from 'vitest'
import { gaps, zeros } from '../../src/domain/calc'
import { blank, demo, prepareCommit, reduce, removeMessage } from '../../src/domain/service'
import { rush } from '../../src/domain/rush'
import type { Order, ServiceState } from '../../src/domain/types'
import { closeForTests, DB_NAME, load, save, StaleError } from '../../src/store/db'

const order = (patch: Partial<Order> = {}): Order => ({
  uid: 'a',
  id: '1 int',
  zone: 0,
  num: 1,
  bis: false,
  covers: 2,
  vip: false,
  note: '',
  q: zeros(11),
  mods: [],
  call: false,
  alert: false,
  createdAt: 0,
  ...patch,
})
const withQ = (pairs: Record<number, number>) => {
  const a = zeros(11)
  for (const [i, n] of Object.entries(pairs)) a[+i] = n
  return a
}
const run = (s: ServiceState, ...actions: Parameters<typeof reduce>[1][]) =>
  actions.reduce((acc, a) => reduce(acc, a) ?? acc, s)

describe('service', () => {
  it('démarre à vide, hors démo, stocks à saisir', () => {
    const s = blank()
    expect(s).toMatchObject({ demo: false, stockReady: false, orders: [], sent: [], stock: zeros(9) })
    expect(demo().demo).toBe(true)
  })

  it('envoi atomique : retrait, consommation plancher zéro, historique en tête', () => {
    let s = run(
      { ...blank(), stock: [1, 0, 0, 0, 0, 0, 0, 0, 2] },
      { type: 'saveOrder', order: order({ uid: 'a', q: withQ({ 3: 3 }), note: 'Sauce' }) },
      { type: 'saveOrder', order: order({ uid: 'b', id: 'V2', q: withQ({ 5: 1 }) }) },
    )
    expect(reduce(s, { type: 'send', uid: 'a', now: 5 })).toBeNull() // non réclamé
    s = run(s, { type: 'claim', uid: 'a' }, { type: 'send', uid: 'a', now: 5 })
    expect(s.orders.map((o) => o.uid)).toEqual(['b'])
    expect(s.stock).toEqual([0, 0, 0, 0, 0, 0, 0, 0, 0])
    expect(s.sent[0]).toMatchObject({ uid: 'a', note: 'Sauce', sentAt: 5 })
  })

  it('double appui : une action sur un bon déjà envoyé ne fait rien', () => {
    const s = run(blank(), { type: 'saveOrder', order: order({ call: true, q: withQ({ 2: 1 }) }) }, { type: 'send', uid: 'a', now: 1 })
    expect(reduce(s, { type: 'send', uid: 'a', now: 2 })).toBeNull()
    expect(reduce(s, { type: 'claim', uid: 'a' })).toBeNull()
    expect(reduce(run(blank(), { type: 'saveOrder', order: order({ call: true }) }), { type: 'claim', uid: 'a' })).toBeNull()
  })

  it('quenelles : entrées envoyées, puis mise au four une seule fois', () => {
    let s = run(blank(), { type: 'saveOrder', order: order({ q: withQ({ 0: 2 }) }) })
    s = run(s, { type: 'entrees', uid: 'a' })
    expect(s.orders[0].alert).toBe(true)
    s = run(s, { type: 'oven', uid: 'a', now: 1000 })
    expect(reduce(s, { type: 'oven', uid: 'a', now: 2000 })).toBeNull()
    expect(s.orders[0].start).toBe(1000)
    s = run(s, { type: 'claim', uid: 'a' })
    expect(s.orders[0].start).toBe(1000) // réclamer ne déplace pas le chrono
  })

  it('direct : quenelle à enfourner immédiatement ; en attente : surveiller les entrées', () => {
    expect(prepareCommit(order({ q: withQ({ 0: 1 }) }), undefined, true).order).toMatchObject({ call: true, alert: true })
    expect(prepareCommit(order({ q: withQ({ 0: 1 }) }), undefined, false).order).toMatchObject({ call: false, alert: false })
  })

  it('modifier un autre plat garde le chrono ; changer les quenelles au four prévient', () => {
    const orig = order({ q: withQ({ 0: 2 }), alert: true, start: 0 })
    const same = prepareCommit({ ...orig, q: withQ({ 0: 2, 2: 1 }) }, orig, false, 60_000)
    expect(same.order.start).toBe(0)
    expect(same.warning).toBeUndefined()
    const more = prepareCommit({ ...orig, q: withQ({ 0: 3 }) }, orig, false, 6 * 60_000)
    expect(more.order.start).toBeUndefined()
    expect(more.order.alert).toBe(true)
    expect(more.warning).toContain('2 quenelles au four depuis 6 min')
    const less = prepareCommit({ ...orig, q: withQ({ 0: 1 }) }, orig, false, 60_000)
    expect(less.order.start).toBe(0)
    expect(less.warning).toContain('plus que 1')
    const none = prepareCommit({ ...orig, q: withQ({ 2: 1 }) }, orig, false, 60_000)
    expect(none.order.start).toBeUndefined()
    expect(none.warning).toContain('plus que 0')
    expect(removeMessage(orig)).toContain('2 quenelle(s) sont au four')
  })

  it('nouveau service : tout à zéro, historique compris', () => {
    const s = run(demo(), { type: 'newService', now: 1 })
    expect(s).toMatchObject({ demo: false, stockReady: false, orders: [], sent: [], stock: zeros(9) })
    expect(run(s, { type: 'setStock', stock: [1, 1, 1, 1, 1, 1, 1, 1, 4] }).stockReady).toBe(true)
  })
})

describe('coup de feu fictif', () => {
  it('25 bons, 100 couverts, 12 envois, marqué DÉMO, avec toutes les situations', () => {
    const s = rush(1_000_000_000)
    expect(s.demo).toBe(true)
    expect(s.orders).toHaveLength(25)
    expect(s.orders.reduce((n, o) => n + o.covers, 0)).toBe(100)
    expect(s.sent).toHaveLength(12)
    expect(new Set([...s.orders, ...s.sent].map((o) => o.id)).size).toBe(37)
    expect(s.orders.filter((o) => o.call)).toHaveLength(9)
    expect(s.orders.some((o) => o.start !== undefined && o.start < 1_000_000_000 - 15 * 60_000)).toBe(true)
    expect(s.orders.some((o) => o.bis) && s.orders.some((o) => o.vip) && s.orders.some((o) => o.mods.length)).toBe(true)
    expect(Math.min(...gaps(s.stock, s.orders))).toBeLessThan(0)
  })
})

describe('IndexedDB', () => {
  afterEach(async () => {
    await closeForTests()
    indexedDB.deleteDatabase(DB_NAME)
  })

  it('enregistre et relit le service complet (ordre, minuterie, variantes, envois)', async () => {
    expect(await load()).toBeNull()
    let s = run(
      { ...blank(), stockReady: true, stock: [5, 5, 5, 5, 5, 5, 5, 5, 20] },
      { type: 'saveOrder', order: order({ uid: 'z', id: '9 int', q: withQ({ 0: 1, 3: 2 }) }) },
      { type: 'saveOrder', order: order({ uid: 'a', id: '1 int', q: withQ({ 3: 1 }), call: true }) },
      { type: 'customize', uid: 'z', rowIndex: 1, many: 1, delta: [-1, 1, 0, 0, 0, 0, 0, 0, 0] },
      { type: 'entrees', uid: 'z' },
      { type: 'oven', uid: 'z', now: 1234 },
      { type: 'send', uid: 'a', now: 99 },
    )
    expect(await save(s, ['x'], 0)).toBe(1)
    await closeForTests()
    const back = await load()
    expect(back?.state).toEqual(s)
    expect(back?.undo).toEqual(['x'])
    expect(back?.rev).toBe(1)
    s = run(s, { type: 'newService', now: 2 })
    // Copie périmée (révision 0) : refusée, rien n'est écrit.
    await expect(save(s, [], 0)).rejects.toBeInstanceOf(StaleError)
    expect((await load())?.state).toEqual(back?.state)
    await save(s, [], 1)
    expect((await load())?.state).toEqual(s)
  })
})
