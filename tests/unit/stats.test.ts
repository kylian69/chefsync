import { describe, expect, it } from 'vitest'
import { compareLabels, labelAt, labelOf, labelText, nextLabel } from '../../src/domain/label'
import { rush } from '../../src/domain/rush'
import { reduce } from '../../src/domain/service'
import { forecast, fromState, overview, shortages, spread, summarize } from '../../src/domain/stats'
import type { SentOrder } from '../../src/domain/types'

const at = (d: string, h: number, m = 0) => new Date(d + 'T' + String(h).padStart(2, '0') + ':' + String(m).padStart(2, '0') + ':00').getTime()

describe('date et créneau', () => {
  it('midi avant 16 h, soir ensuite', () => {
    expect(labelAt(at('2026-12-19', 11, 30))).toEqual({ date: '2026-12-19', slot: 'midi' })
    expect(labelAt(at('2026-12-19', 18))).toEqual({ date: '2026-12-19', slot: 'soir' })
  })
  it('service suivant : midi → soir, soir → lendemain midi, ou le créneau de maintenant s’il est plus tard', () => {
    expect(nextLabel({ date: '2026-12-19', slot: 'midi' }, at('2026-12-19', 15))).toEqual({ date: '2026-12-19', slot: 'soir' })
    expect(nextLabel({ date: '2026-12-19', slot: 'soir' }, at('2026-12-19', 23, 30))).toEqual({ date: '2026-12-20', slot: 'midi' })
    expect(nextLabel({ date: '2026-12-31', slot: 'soir' }, at('2027-01-01', 1))).toEqual({ date: '2027-01-01', slot: 'midi' })
    // Clos trois jours plus tard, le soir : on propose ce soir.
    expect(nextLabel({ date: '2026-12-19', slot: 'midi' }, at('2026-12-22', 18))).toEqual({ date: '2026-12-22', slot: 'soir' })
  })
  it('déduit le créneau d’un service ouvert avant l’historique', () => {
    expect(labelOf({ startedAt: at('2026-12-18', 19) })).toEqual({ date: '2026-12-18', slot: 'soir' })
    expect(labelOf({ startedAt: at('2026-12-18', 19), date: '2026-12-19', slot: 'midi' })).toEqual({ date: '2026-12-19', slot: 'midi' })
  })
  it('ordre et libellés', () => {
    expect(compareLabels({ date: '2026-12-19', slot: 'midi' }, { date: '2026-12-19', slot: 'soir' })).toBeLessThan(0)
    expect(labelText({ date: '2026-12-19', slot: 'soir' })).toBe('Sam. 19 déc. · Soir')
    expect(labelText({ date: '2026-12-19', slot: 'midi' }, true)).toBe('19/12 Midi')
  })
  it('setLabel change la date ; le stock de départ est le dernier saisi avant le premier envoi', () => {
    let s = reduce(rush(at('2026-12-19', 20)), { type: 'setLabel', label: { date: '2026-12-19', slot: 'soir' } })!
    expect(s).toMatchObject({ date: '2026-12-19', slot: 'soir' })
    expect(reduce(s, { type: 'setLabel', label: { date: '2026-12-19', slot: 'soir' } })).toBeNull()
    s = { ...s, sent: [] }
    s = reduce(s, { type: 'setStock', stock: Array(9).fill(5) })!
    s = reduce(s, { type: 'setStock', stock: Array(9).fill(6) })!
    expect(s.stockStart).toEqual(Array(9).fill(6))
    s = reduce(s, { type: 'claim', uid: s.orders[10].uid, now: Date.now() })!
    s = reduce(s, { type: 'send', uid: s.orders[10].uid, now: Date.now() })!
    s = reduce(s, { type: 'setStock', stock: Array(9).fill(9) })!
    expect(s.stockStart).toEqual(Array(9).fill(6))
  })
})

describe('statistiques', () => {
  it('spread : médiane, 90e centile, maximum', () => {
    expect(spread([])).toBeNull()
    expect(spread([4, 2, 10, 6])).toEqual({ n: 4, median: 5, p90: 10, max: 10 })
    expect(spread([1, 2, 3, 4, 5, 6, 7, 8, 9, 30])).toMatchObject({ median: 6, p90: 9, max: 30 })
  })

  it('résume le coup de feu fictif', () => {
    const now = at('2026-12-19', 21)
    const s = summarize(fromState(rush(now)))
    expect(s.orders).toBe(12)
    expect(s.covers).toBe(45)
    expect(s.unsent).toBe(25)
    expect(s.plates).toBe(s.dishes.reduce((a, b) => a + b))
    expect(s.zones.reduce((a, z) => a + z.covers, 0)).toBe(45)
    expect(s.passe).toMatchObject({ median: 4, max: 4 }) // réclamé 4 min avant l'envoi
    expect(s.wait).toMatchObject({ median: 16 })
    expect(s.first).toBe(now - 31 * 60_000)
    expect(s.slices.reduce((a, x) => a + x.covers, 0)).toBe(45)
    expect(s.peak!.covers).toBe(Math.max(...s.slices.map((x) => x.covers)))
    expect(s.label).toEqual({ date: '2026-12-19', slot: 'soir' })
  })

  it('modifications, manques de garniture, temps au four', () => {
    const base = { zone: 0 as const, num: 1, bis: false, vip: false, note: '', call: true, alert: true, createdAt: 0, claimedAt: 0 }
    const sent: SentOrder[] = [
      { ...base, uid: 'a', id: '1 int', covers: 2, q: [2, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0], mods: [], start: 0, sentAt: 16 * 60_000 },
      {
        ...base,
        uid: 'b',
        id: '2 int',
        covers: 3,
        q: [0, 0, 0, 0, 0, 0, 3, 0, 0, 0, 0],
        mods: [{ i: 6, n: 2, d: [1, -1, 0, 0, 0, 0, 0, 0, 0] }],
        extra: [0, 0, 0, 0, 0, 0, 0, 0, 1],
        sentAt: 8 * 60_000,
      },
    ]
    const s = summarize({ date: '2026-12-19', slot: 'midi', serviceId: 'x', startedAt: 0, stockStart: [1, 9, 1, 9, 9, 9, 9, 9, 9], stockEnd: Array(9).fill(0), sent, unsent: [] })
    expect(s.modified).toBe(2)
    expect(s.mods[0]).toEqual({ text: 'Bar · Riz blanc → Gratin', n: 2 })
    expect(s.used[0]).toBe(2) // 2 gratins à la place du riz blanc
    expect(shortages(s)).toEqual([0, 2]) // gratins et riz quenelle au-delà du stock de départ
    expect(s.oven).toMatchObject({ median: 16 })
    expect(s.slowest[0]).toEqual({ id: '1 int', minutes: 16 })
  })

  it('vue d’ensemble et mise en place conseillée', () => {
    const mk = (date: string, slot: 'midi' | 'soir', covers: number) => {
      const st = rush(at(date, slot === 'midi' ? 13 : 21))
      const sent = st.sent.slice(0, 1).map((o) => ({ ...o, covers }))
      return { ...fromState(st), date, slot, sent }
    }
    const data = [mk('2026-12-19', 'midi', 40), mk('2026-12-19', 'soir', 80), mk('2026-12-20', 'soir', 60)]
    const o = overview(data.map(summarize), data)
    expect(o).toMatchObject({ services: 3, covers: 180, avg: 60, avgMidi: 40, avgSoir: 70 })
    expect(o.byWeekday[5]).toBe(60) // samedi
    expect(o.byWeekday[6]).toBe(60) // dimanche
    expect(o.best!.covers).toBe(80)
    expect(forecast([2.5, 0, 1], 100)).toEqual([25, 0, 10])
    expect(forecast([0.33], 10)).toEqual([1])
  })
})
