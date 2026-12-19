// Coup de feu fictif pour s'entraîner : 25 bons en cours, 100 couverts, 12 envois déjà faits.
// Toujours marqué DÉMO. Toutes les situations du service y sont : réclamés et en attente,
// quenelles à surveiller, à enfourner, au four (en cours et cuites), direct, VIP, notes,
// tables bis, modifications d'assiette, supplément, plats ≠ couverts, écarts négatifs.
import { gaps, tableId } from './calc'
import type { Mod, Order, SentOrder, ServiceState, Zone } from './types'
import { uid } from './service'

const MIN = 60_000

// Plats : 0 Quenelle, 1 TDV, 2 Duo, 3 Grenouilles, 4 Travers, 5 Volaille, 6 Bar, 7-10 Truffée B/S/AP/BC.
type Row = {
  t: string // table : « 12 », « V3 », « T8 », suivi de « bis » au besoin
  c: number // couverts
  p: Record<number, number> // plats
  call?: boolean
  q?: 'watch' | 'fire' | number // quenelles : surveiller, à enfourner, au four depuis N min
  vip?: boolean
  note?: string
  mods?: Mod[]
  extra?: number[]
  age: number // minutes depuis la saisie
}

const ROWS: Row[] = [
  // Réclamés (9)
  { t: '1', c: 4, p: { 0: 2, 2: 1, 6: 1 }, call: true, q: 16, age: 38 },
  { t: 'V2', c: 2, p: { 3: 1, 9: 1 }, call: true, age: 35 },
  { t: 'T5', c: 6, p: { 1: 2, 4: 2, 8: 1, 9: 1 }, call: true, note: 'Sans sel pour 1 travers', age: 33 },
  { t: '7', c: 3, p: { 0: 1, 5: 1, 10: 1 }, call: true, q: 9, vip: true, age: 31 },
  { t: 'V4', c: 4, p: { 2: 2, 6: 2 }, call: true, mods: [{ i: 6, n: 1, d: [1, -1, 0, 0, 0, 0, 0, 0, 0] }], age: 29 },
  { t: '9 bis', c: 2, p: { 0: 2 }, call: true, q: 'fire', age: 27 },
  { t: 'T3', c: 5, p: { 3: 2, 5: 1, 7: 1, 9: 1 }, call: true, extra: [1, 0, 0, 0, 0, 0, 0, 0, 0], age: 26 },
  { t: '11', c: 4, p: { 1: 1, 4: 1, 6: 1, 8: 1 }, call: true, note: 'Allergie fruits à coque', age: 24 },
  { t: 'V6', c: 3, p: { 0: 1, 2: 1, 3: 1 }, call: true, q: 3, age: 22 },
  // En attente (16)
  { t: 'T9', c: 6, p: { 0: 2, 4: 2, 9: 2 }, q: 'watch', age: 20 },
  { t: '14', c: 4, p: { 2: 1, 5: 2, 10: 1 }, age: 19 },
  { t: 'V8', c: 3, p: { 6: 1, 8: 1 }, vip: true, note: 'Anniversaire, bougie au dessert', age: 18 },
  { t: '15', c: 5, p: { 0: 1, 1: 2, 3: 2 }, q: 'watch', age: 17 },
  { t: 'T10', c: 4, p: { 3: 2, 4: 1, 7: 1 }, mods: [{ i: 3, n: 1, d: [-1, 0, 0, 1, 0, 0, 0, 0, 0] }], age: 16 },
  { t: '16', c: 3, p: { 2: 1, 6: 1, 9: 1 }, age: 14 },
  { t: 'V9', c: 6, p: { 0: 3, 5: 1, 8: 1, 10: 1 }, q: 'fire', age: 13 },
  { t: '17', c: 2, p: { 1: 1, 4: 1 }, age: 12 },
  { t: 'T11', c: 5, p: { 2: 2, 3: 1, 9: 2 }, note: 'Sauce à part', age: 10 },
  { t: '18', c: 4, p: { 0: 2, 6: 1, 8: 1 }, q: 'watch', age: 9 },
  { t: 'V9 bis', c: 2, p: { 5: 1, 9: 1 }, age: 8 },
  { t: '19', c: 6, p: { 1: 2, 4: 2, 7: 1, 8: 1 }, age: 7 },
  { t: 'T12', c: 4, p: { 3: 1, 6: 2, 10: 1 }, mods: [{ i: 6, n: 1, d: [0, -1, 0, 0, 0, 0, 0, 1, 0] }], age: 5 },
  { t: '20', c: 5, p: { 0: 2, 2: 1, 5: 1 }, q: 'watch', age: 4 }, // 4 plats pour 5 couverts
  { t: 'V10', c: 4, p: { 2: 1, 3: 1, 8: 1, 9: 1 }, age: 2 },
  { t: 'T13', c: 4, p: { 1: 1, 6: 1, 10: 1 }, age: 1 },
]

// Déjà envoyés (historique), du plus récent au plus ancien.
const SENT: [string, number, Record<number, number>, number][] = [
  ['5', 4, { 2: 2, 6: 1, 9: 1 }, 2],
  ['T2', 3, { 0: 1, 4: 1, 8: 1 }, 5],
  ['V1', 2, { 3: 1, 10: 1 }, 7],
  ['3', 6, { 1: 2, 5: 2, 9: 2 }, 9],
  ['T1', 4, { 0: 2, 6: 2 }, 12],
  ['2', 2, { 4: 1, 7: 1 }, 14],
  ['V3', 5, { 2: 1, 3: 2, 8: 2 }, 17],
  ['4', 4, { 1: 1, 5: 1, 6: 1, 9: 1 }, 19],
  ['T4', 3, { 0: 1, 3: 1, 10: 1 }, 22],
  ['6', 2, { 6: 1, 8: 1 }, 25],
  ['V5', 6, { 2: 2, 4: 2, 9: 2 }, 28],
  ['8', 4, { 0: 2, 1: 1, 7: 1 }, 31],
]

function parse(t: string): { num: number; zone: Zone; bis: boolean } {
  const bis = t.endsWith(' bis')
  const s = bis ? t.slice(0, -4) : t
  const zone: Zone = s.startsWith('V') ? 1 : s.startsWith('T') ? 2 : 0
  return { num: +s.replace(/^[VT]/, ''), zone, bis }
}

function q(p: Record<number, number>): number[] {
  const a = Array<number>(11).fill(0)
  for (const [i, n] of Object.entries(p)) a[+i] = n
  return a
}

function base(t: string, c: number, p: Record<number, number>, createdAt: number): Order {
  const { num, zone, bis } = parse(t)
  return {
    uid: uid(),
    id: tableId(num, zone, bis),
    zone,
    num,
    bis,
    covers: c,
    vip: false,
    note: '',
    q: q(p),
    mods: [],
    call: false,
    alert: false,
    createdAt,
  }
}

export function rush(now = Date.now()): ServiceState {
  const orders = ROWS.map((r): Order => {
    const o: Order = {
      ...base(r.t, r.c, r.p, now - r.age * MIN),
      call: !!r.call,
      alert: !!r.call || r.q === 'fire' || typeof r.q === 'number',
      vip: !!r.vip,
      note: r.note ?? '',
      mods: r.mods ?? [],
    }
    if (r.extra) o.extra = r.extra
    // Réclamé quelques minutes après la saisie ; entrées parties 2 min avant la mise au four.
    if (r.call) o.claimedAt = now - Math.max(0, r.age - 6) * MIN
    if (typeof r.q === 'number') {
      o.start = now - r.q * MIN
      o.entreesAt = o.start - 2 * MIN
    } else if (r.q === 'fire') o.entreesAt = now - 1 * MIN
    return o
  })
  const sent = SENT.map(([t, c, p, ago]): SentOrder => ({
    ...base(t, c, p, now - (ago + 20) * MIN),
    call: true,
    alert: true,
    claimedAt: now - (ago + 4) * MIN,
    sentAt: now - ago * MIN,
  }))
  // Stocks : de quoi couvrir les bons en cours, avec quelques garnitures déjà justes ou en manque.
  const margin = [6, 4, 3, 5, 2, -2, 3, 0, -3]
  const need = gaps(Array(9).fill(0), orders).map((g) => -g)
  const stock = need.map((n, i) => Math.max(0, n + margin[i]))
  return { serviceId: uid(), startedAt: now - 45 * MIN, demo: true, stockReady: true, orders, sent, stock }
}
