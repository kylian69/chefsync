import { describe as group, expect, it } from 'vitest'
import {
  adjustDelta,
  applyCustom,
  consume,
  cost,
  describe,
  gaps,
  lemonQuarters,
  matches,
  needs,
  ovenText,
  portions,
  removePortion,
  signed,
  sum,
  tableId,
  totals,
  zeros,
} from '../../src/domain/calc'
import type { Order } from '../../src/domain/types'

const q = (pairs: Record<number, number>) => {
  const a = zeros(11)
  for (const [i, n] of Object.entries(pairs)) a[+i] = n
  return a
}
const order = (patch: Partial<Order> = {}): Order => ({
  uid: 'u',
  id: 'V3',
  zone: 1,
  num: 3,
  bis: false,
  covers: 4,
  vip: false,
  note: '',
  q: zeros(11),
  mods: [],
  call: false,
  alert: false,
  createdAt: 0,
  ...patch,
})

group('compositions (SERVICE.md)', () => {
  it('décompose chaque plat selon sa recette (cas de la V4)', () => {
    expect(needs([4, 3, 5, 6, 2, 3, 2, 1, 1, 2, 1])).toEqual([11, 10, 4, 15, 3, 3, 2, 2, 13])
  })
  it('une TDV consomme une portion de légumes TDV et une gribiche', () => {
    expect(needs(q({ 1: 1 }))).toEqual([0, 0, 0, 0, 1, 1, 0, 0, 0])
  })
  it('duo, grenouilles et bar prennent ¼ citron chacun', () => {
    expect(needs(q({ 2: 1, 3: 1, 6: 1 }))[8]).toBe(3)
  })
  it('chaque cuisson de filet prend gratin et légumes', () => {
    for (const i of [7, 8, 9, 10]) expect(needs(q({ [i]: 1 }))).toEqual([1, 0, 0, 1, 0, 0, 0, 0, 0])
  })
})

group('stocks et écarts', () => {
  it('10 gratins pour 9 dus : +1 ; 7 pour 9 : −2 ; 0 sans signe', () => {
    const orders = [order({ q: q({ 3: 9 }) })]
    expect(signed(gaps([10, 0, 0, 0, 0, 0, 0, 0, 40], orders)[0])).toBe('+1')
    expect(signed(gaps([7, 0, 0, 0, 0, 0, 0, 0, 40], orders)[0])).toBe('−2')
    expect(signed(0)).toBe('0')
  })
  it('3 citrons et 1 quart = 13 quarts ; saisie invalide refusée', () => {
    expect(lemonQuarters(3, 1)).toBe(13)
    expect(lemonQuarters(-1, 0)).toBeNaN()
    expect(lemonQuarters(1.5, 0)).toBeNaN()
  })
  it('les réclamés sont comptés une seule fois dans le total', () => {
    const t = totals([order({ q: q({ 3: 2 }), call: true }), order({ q: q({ 3: 1 }) })])
    expect(t.total[0]).toBe(3)
    expect(t.req[0]).toBe(2)
    expect(t.all[3]).toBe(3)
    expect(t.called[3]).toBe(2)
  })
  it("l'envoi déduit la composition effective, plancher zéro", () => {
    // V4 : stock [10,4,0,4,2,2,0,0,13], V8 = 1 duo + 1 TDV + 1 grenouilles + 1 bar
    const o = order({ q: q({ 3: 1, 2: 1, 6: 1, 1: 1 }) })
    expect(consume([10, 4, 0, 4, 2, 2, 0, 0, 13], o)).toEqual([9, 2, 0, 2, 1, 1, 0, 0, 10])
  })
})

group('modifications d’assiettes', () => {
  it('4 grenouilles dont 1 au riz blanc : 3 gratins, 1 riz blanc, 4 quarts', () => {
    let d = order({ q: q({ 3: 4 }) })
    // « Remplacer » le gratin (0) par du riz blanc (1)
    const delta = adjustDelta(zeros(9), 1, 1, 0, 3)
    d = applyCustom(d, 0, 1, delta)
    expect(cost(d)).toEqual([3, 1, 0, 0, 0, 0, 0, 0, 4])
    expect(portions(d).map((r) => r.n)).toEqual([3, 1])
    expect(describe(delta)).toBe('Gratin → Riz blanc')
  })
  it('supplément table indépendant : couverts et plats inchangés', () => {
    let d = order({ q: q({ 3: 4 }) })
    d = applyCustom(d, null, 1, [0, 0, 0, 0, 0, 2, 0, 0, 0])
    expect(cost(d)[5]).toBe(2)
    expect(sum(d.q)).toBe(4)
    expect(d.covers).toBe(4)
    expect(describe(d.extra!)).toBe('+ 2 × Gribiche')
  })
  it('regroupe les variantes identiques et revient à la recette', () => {
    let d = order({ q: q({ 3: 4 }) })
    d = applyCustom(d, 0, 2, [0, 0, 0, 0, 0, 0, 0, 0, -1])
    expect(cost(d)[8]).toBe(2)
    d = applyCustom(d, 0, 1, [0, 0, 0, 0, 0, 0, 0, 0, -1])
    expect(portions(d).map((r) => r.n)).toEqual([1, 3])
    d = applyCustom(d, 1, 3, zeros(9))
    expect(d.mods).toEqual([])
    expect(cost(d)[8]).toBe(4)
  })
  it('ne retire pas une garniture absente de la recette', () => {
    expect(adjustDelta(zeros(9), 2, -1, -1, 3)).toEqual(zeros(9))
    expect(adjustDelta(zeros(9), 0, -1, -1, 3)[0]).toBe(-1)
  })
  it('− Corriger retire d’abord une assiette à la recette, puis demande pour une variante', () => {
    let d = order({ q: q({ 3: 4 }) })
    d = applyCustom(d, 0, 1, [-1, 1, 0, 0, 0, 0, 0, 0, 0])
    d = removePortion(d, 3, () => false)
    expect(d.q[3]).toBe(3)
    expect(cost(d)[0]).toBe(2)
    d = removePortion(removePortion(d, 3, () => true), 3, () => true)
    const asked: string[] = []
    const kept = removePortion(d, 3, (m) => (asked.push(m), false))
    expect(asked[0]).toContain('Gratin → Riz blanc')
    expect(kept).toBe(d)
    expect(removePortion(d, 3, () => true).q[3]).toBe(0)
  })
})

group('tables, minuterie, recherche', () => {
  it('libellés de table par zone', () => {
    expect(tableId(3, 0, false)).toBe('3 int')
    expect(tableId(1, 0, true)).toBe('1 bis int')
    expect(tableId(2, 1, true)).toBe('V2 bis')
    expect(tableId(4, 2, false)).toBe('T4')
  })
  it('rappel de cuisson à 15 minutes', () => {
    expect(ovenText(0, 899_000)).toEqual({ text: 'Au four · 14 min 59 s / 15 min', done: false })
    expect(ovenText(0, 900_000).done).toBe(true)
  })
  it('recherche sans accents dans table, plats, notes et VIP', () => {
    const o = order({ q: q({ 3: 1 }), note: 'Sauce spéciale', vip: true })
    expect(matches(o, 'speciale')).toBe(true)
    expect(matches(o, 'grenouilles')).toBe(true)
    expect(matches(o, 'vip')).toBe(true)
    expect(matches(o, 'v3')).toBe(true)
    expect(matches(o, 'bar')).toBe(false)
  })
})
