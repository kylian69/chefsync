import 'fake-indexeddb/auto'
import { describe, expect, it } from 'vitest'
import { byClaim, byGroupTime, consume, cost, findOrder, plates, sidesText, specialText, summaryText, totals } from '../../src/domain/calc'
import { prepareCommit, reduce } from '../../src/domain/service'
import { rush } from '../../src/domain/rush'
import { summarize } from '../../src/domain/stats'
import type { Order, SentOrder, ServiceState } from '../../src/domain/types'
import * as db from '../../src/store/db'
import { newGroup } from '../../src/ui/GroupDialog'

const pintade = { sid: 'p', name: 'Suprême de pintade', sides: [1, 0, 0, 1, 0, 0, 0, 0, 0] } // gratin + légumes
const group = (patch: Partial<Order> = {}): Order => ({
  ...newGroup(),
  id: 'Anniversaire Durand',
  covers: 20,
  q: [8, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0], // 8 quenelles
  specials: [{ ...pintade, n: 12 }],
  group: { name: 'Anniversaire Durand', at: '20:30' },
  ...patch,
})

describe('groupes et plats spéciaux', () => {
  it('les garnitures des plats spéciaux comptent dans les besoins, les écarts et la consommation', () => {
    const g = group()
    expect(cost(g)).toEqual([12, 0, 8, 12, 0, 0, 0, 0, 0]) // 12 gratins, 8 riz quenelle, 12 légumes
    expect(plates(g)).toBe(20)
    const t = totals([g])
    expect(t.total[0]).toBe(12)
    expect(t.specials).toEqual([{ name: 'Suprême de pintade', n: 12, called: 0 }])
    expect(consume(Array(9).fill(15), g)).toEqual([3, 15, 7, 3, 15, 15, 15, 15, 15])
    expect(sidesText(pintade.sides)).toBe('Gratin · Légumes')
  })

  it('les garnitures propres aux plats spéciaux sont comptées par assiette, hors stock et hors écarts', () => {
    const celeri = { sid: 'c', name: 'Joue de bœuf', sides: [1, 0, 0, 0, 0, 0, 0, 0, 0], own: ['Purée de céleri'] }
    const g = group({ specials: [{ ...pintade, n: 12, own: ['Purée de céleri', 'Chips de panais'] }, { ...celeri, n: 5 }] })
    const h = { ...group({ specials: [{ ...celeri, n: 3 }] }), uid: 'h', id: 'Séminaire', call: true }
    expect(cost(g)).toEqual([17, 0, 8, 12, 0, 0, 0, 0, 0]) // stock du poste seulement
    const t = totals([g, h])
    expect(t.own).toEqual([
      { name: 'Purée de céleri', n: 20, called: 3 },
      { name: 'Chips de panais', n: 12, called: 0 },
    ])
    expect(t.total).toEqual([20, 0, 16, 12, 0, 0, 0, 0, 0]) // 2 × 8 quenelles
    expect(specialText(g.specials![0])).toBe('Gratin · Légumes · Purée de céleri · Chips de panais')
    expect(specialText(pintade)).toBe('Gratin · Légumes')
    expect(summaryText(g)).toContain('Purée de céleri') // recherche
    expect(totals([group()]).own).toEqual([])
  })

  it('garnitures des plats spéciaux enregistrées d’un service à l’autre', async () => {
    expect(await db.listSpecialSides()).toEqual([])
    await db.saveSpecialSides(['Purée de céleri', 'Chips de panais'])
    expect(await db.listSpecialSides()).toEqual(['Chips de panais', 'Purée de céleri'])
  })

  it('un groupe suit le service : en attente dans sa section, réclamé, puis envoyé en une fois', () => {
    let s: ServiceState = { ...rush(0), orders: [], sent: [], stock: Array(9).fill(30) }
    const p = prepareCommit(group(), undefined, false, 1000)
    expect(p.order).toMatchObject({ call: false, direct: false, alert: false }) // quenelles : surveiller les entrées
    s = reduce(s, { type: 'saveOrder', order: p.order })!
    s = reduce(s, { type: 'claim', uid: p.order.uid, now: 2000 })!
    s = reduce(s, { type: 'send', uid: p.order.uid, now: 3000 })!
    expect(s.orders).toEqual([])
    expect(s.sent[0]).toMatchObject({ id: 'Anniversaire Durand', group: { at: '20:30' }, sentAt: 3000 })
    expect(s.stock).toEqual([18, 30, 22, 18, 30, 30, 30, 30, 30])
  })

  it('recherche : par nom de groupe, par plat spécial et par le mot « groupe »', () => {
    const g = group()
    expect(findOrder(g, 'durand')).toBe(true)
    expect(findOrder(g, 'pintade')).toBe(true)
    expect(findOrder(g, 'groupe')).toBe(true)
    expect(findOrder(g, '20')).toBe(false) // un numéro vise une table, pas un groupe
  })

  it('statistiques : plats spéciaux comptés, groupes exclus de l’attente saisie → réclamé', () => {
    const sent: SentOrder[] = [
      { ...group(), createdAt: 0, claimedAt: 3 * 3600_000, sentAt: 3 * 3600_000 + 600_000, direct: false },
      { ...group({ id: 'x', group: undefined, specials: [], covers: 2, q: [0, 0, 0, 0, 0, 2, 0, 0, 0, 0, 0] }), createdAt: 0, claimedAt: 300_000, sentAt: 600_000, direct: false },
    ]
    const s = summarize({ date: '2026-12-19', slot: 'soir', serviceId: 's', startedAt: 0, stockEnd: Array(9).fill(0), sent, unsent: [] })
    expect(s.plates).toBe(22)
    expect(s.specials).toEqual([{ name: 'Suprême de pintade', n: 12 }])
    expect(s.groups).toBe(1)
    expect(s.wait).toMatchObject({ n: 1, max: 5 }) // le groupe, saisi 3 h avant, n'est pas compté
    expect(s.passe).toMatchObject({ n: 2, max: 10 })
  })
})

describe('ordre des colonnes', () => {
  const o = (id: string, createdAt: number, claimedAt?: number) => ({ ...group({ id, group: undefined }), createdAt, claimedAt })
  it('réclamés : du plus anciennement réclamé au plus récent, quel que soit l’ordre de saisie', () => {
    const list = [o('saisi tôt, réclamé tard', 0, 900), o('saisi tard, réclamé tôt', 500, 600), o('ancien bon sans heure', 100), o('égalité A', 50, 600)]
    expect(byClaim(list).map((x) => x.id)).toEqual(['ancien bon sans heure', 'saisi tard, réclamé tôt', 'égalité A', 'saisi tôt, réclamé tard'])
  })
  it('groupes : par heure prévue, sans heure à la fin', () => {
    const g = (id: string, at?: string) => group({ id, group: { name: id, at } })
    expect(byGroupTime([g('sans heure'), g('21 h', '21:00'), g('19 h 30', '19:30')]).map((x) => x.id)).toEqual(['19 h 30', '21 h', 'sans heure'])
  })
})

describe('plats spéciaux enregistrés', () => {
  it('gardés hors du service, triés par nom', async () => {
    expect(await db.listSpecials()).toEqual([])
    await db.saveSpecials([pintade, { sid: 'b', name: 'Bœuf bourguignon', sides: [0, 0, 0, 0, 0, 0, 1, 0, 0] }])
    expect((await db.listSpecials()).map((x) => x.name)).toEqual(['Bœuf bourguignon', 'Suprême de pintade'])
    await db.closeForTests()
  })
})
