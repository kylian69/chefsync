// Calculs du poste chaud, portés à l'identique de la V4.
import { DISHES, RECIPES, SHORT } from './catalog'
import type { Delta, Mod, Order, SpecialDish, Zone } from './types'

export const zeros = (n: number): number[] => Array(n).fill(0)
export const sum = (a: readonly number[]): number => a.reduce((x, y) => x + y, 0)

/** Besoins en garnitures pour des quantités de plats, selon la recette. */
export function needs(q: readonly number[]): number[] {
  const a = zeros(9)
  q.forEach((v, i) => RECIPES[i].forEach((j) => (a[j] += v)))
  return a
}

/** Besoins effectifs d'un bon : recette, variantes d'assiettes, plats spéciaux et supplément de table. */
export function cost(o: Pick<Order, 'q' | 'mods' | 'extra' | 'specials'>): number[] {
  const a = needs(o.q)
  for (const m of o.mods ?? []) m.d.forEach((v, j) => (a[j] += v * m.n))
  for (const s of o.specials ?? []) s.sides.forEach((v, j) => (a[j] += v * s.n))
  return a.map((v, j) => v + (o.extra?.[j] ?? 0))
}

/** Texte d'une variante : « Gratin → Riz blanc », « Sans ¼ citron · + 2 × Gribiche ». */
export function describe(d: readonly number[]): string {
  const minus: string[] = []
  const plus: string[] = []
  d.forEach((v, j) => {
    if (v < 0) minus.push(SHORT[j])
    if (v > 0) plus.push((v > 1 ? v + ' × ' : '') + SHORT[j])
  })
  if (minus.length === 1 && plus.length === 1 && sum(d) === 0) return minus[0] + ' → ' + plus[0]
  return [...minus.map((s) => 'Sans ' + s), ...plus.map((s) => '+ ' + s)].join(' · ')
}

/** Lignes d'un bon : assiettes à la recette, puis chaque variante. */
export function portions(o: Pick<Order, 'q' | 'mods'>): Mod[] {
  const rows: Mod[] = []
  o.q.forEach((qty, i) => {
    const variants = (o.mods ?? []).filter((m) => m.i === i)
    const left = qty - sum(variants.map((m) => m.n))
    if (left > 0) rows.push({ i, n: left, d: zeros(9) })
    rows.push(...variants)
  })
  return rows
}

export function summaryText(o: Pick<Order, 'q' | 'mods' | 'extra' | 'specials'>): string {
  return (
    portions(o)
      .map((m) => DISHES[m.i] + ' ' + describe(m.d))
      .concat((o.specials ?? []).flatMap((s) => [s.name, ...(s.own ?? [])]))
      .join(' ') + (o.extra ? ' ' + describe(o.extra) : '')
  )
}

/** Garnitures d'une assiette de plat spécial : « Gratin · 2 × Légumes ». */
export function sidesText(sides: readonly number[]): string {
  return sides
    .map((v, j) => (v > 0 ? (v > 1 ? v + ' × ' : '') + SHORT[j] : ''))
    .filter(Boolean)
    .join(' · ')
}

/** Garnitures d'un plat spécial : celles du poste puis les siennes (« Gratin · Purée de céleri »). */
export function specialText(sp: Pick<SpecialDish, 'sides' | 'own'>): string {
  return [sidesText(sp.sides), ...(sp.own ?? [])].filter(Boolean).join(' · ')
}

/** Assiettes d'un bon : plats de la carte et plats spéciaux. */
export function plates(o: Pick<Order, 'q' | 'specials'>): number {
  return sum(o.q) + sum((o.specials ?? []).map((s) => s.n))
}

export function signed(n: number): string {
  return n > 0 ? '+' + n : n < 0 ? '−' + Math.abs(n) : '0'
}

export type Tone = 'red' | 'green' | 'exact'
export function tone(n: number): Tone {
  return n < 0 ? 'red' : n > 0 ? 'green' : 'exact'
}

/** Libellé de table selon la zone : « 3 int », « V2 bis », « T4 ». */
export function tableId(num: number, zone: Zone, bis: boolean): string {
  const b = bis ? ' bis' : ''
  return [num + b + ' int', 'V' + num + b, 'T' + num + b][zone]
}

/** Citrons entiers coupés + quarts en plus, en quarts. NaN si saisie invalide. */
export function lemonQuarters(whole: number, extra: number): number {
  return Number.isSafeInteger(whole) && whole >= 0 && extra >= 0 && extra <= 3 ? whole * 4 + extra : NaN
}

export interface Totals {
  /** Plats, tous bons actifs. */
  all: number[]
  /** Plats des bons réclamés. */
  called: number[]
  /** Garnitures, tous bons actifs (chaque bon compté une fois). */
  total: number[]
  /** Garnitures des bons réclamés. */
  req: number[]
  /** Plats spéciaux par nom : total et réclamés. */
  specials: { name: string; n: number; called: number }[]
  /** Garnitures propres aux plats spéciaux (hors stock), par nom : total et réclamés. */
  own: { name: string; n: number; called: number }[]
}

export function totals(orders: readonly Order[]): Totals {
  const all = zeros(11)
  const called = zeros(11)
  const total = zeros(9)
  const req = zeros(9)
  const specials = new Map<string, { name: string; n: number; called: number }>()
  const own = new Map<string, { name: string; n: number; called: number }>()
  const add = (m: typeof own, name: string, n: number, call: boolean) => {
    const key = name.toLowerCase()
    const row = m.get(key) ?? { name, n: 0, called: 0 }
    row.n += n
    if (call) row.called += n
    m.set(key, row)
  }
  for (const o of orders) {
    for (const sp of o.specials ?? []) {
      add(specials, sp.name, sp.n, o.call)
      for (const g of sp.own ?? []) add(own, g, sp.n, o.call)
    }
    o.q.forEach((n, j) => {
      all[j] += n
      if (o.call) called[j] += n
    })
    cost(o).forEach((v, j) => {
      total[j] += v
      if (o.call) req[j] += v
    })
  }
  return { all, called, total, req, specials: [...specials.values()], own: [...own.values()] }
}

/** Écart signé par garniture : stock restant − besoins de tous les bons actifs. */
export function gaps(stock: readonly number[], orders: readonly Order[]): number[] {
  const { total } = totals(orders)
  return total.map((v, j) => (stock[j] ?? 0) - v)
}

/** Stock après envoi d'un bon : composition effective déduite, plancher zéro. */
export function consume(stock: readonly number[], o: Pick<Order, 'q' | 'mods' | 'extra' | 'specials'>): number[] {
  const used = cost(o)
  return stock.map((x, j) => Math.max(0, x - used[j]))
}

// ——— Modification d'assiettes (fenêtre « garniture ») ———

/**
 * Applique une variante à `many` assiettes de la ligne `rowIndex` (ou au supplément
 * de table si `rowIndex` est null). Rend un nouveau bon, l'original n'est pas modifié.
 */
export function applyCustom<T extends Pick<Order, 'q' | 'mods' | 'extra'>>(
  order: T,
  rowIndex: number | null,
  many: number,
  delta: Delta,
): T {
  const o = structuredClone(order)
  if (rowIndex === null) {
    o.extra = delta.slice()
    return o
  }
  const row = portions(o)[rowIndex]
  if (!row) return o
  const mods = o.mods ?? []
  const old = mods.indexOf(row)
  if (old >= 0) {
    mods[old].n -= many
    if (!mods[old].n) mods.splice(old, 1)
  }
  if (delta.some(Boolean)) {
    const same = mods.find((m) => m.i === row.i && m.d.every((x, j) => x === delta[j]))
    if (same) same.n += many
    else mods.push({ i: row.i, n: many, d: delta.slice() })
  }
  o.mods = mods
  return o
}

/** Une garniture peut-elle encore être retirée de la variante en cours ? */
export function canDecrease(delta: readonly number[], j: number, dish: number | null): boolean {
  return delta[j] + (dish !== null && RECIPES[dish].includes(j) ? 1 : 0) > 0
}

/** Ajuste la variante ; `swap` = garniture remplacée par `j` (remplacement). */
export function adjustDelta(delta: readonly number[], j: number, v: number, swap: number, dish: number | null): Delta {
  if (v < 0 && !canDecrease(delta, j, dish)) return delta.slice()
  const d = delta.slice()
  if (swap >= 0 && v === 1) d[swap]--
  d[j] += v
  return d
}

/**
 * Retire une assiette du plat `i` d'un brouillon. Si toutes les assiettes de ce plat
 * sont des variantes, retire une assiette de la dernière variante (après `confirm`).
 */
export function removePortion<T extends Pick<Order, 'q' | 'mods'>>(
  draft: T,
  i: number,
  confirm: (message: string) => boolean,
): T {
  const o = structuredClone(draft)
  const variants = (o.mods ?? []).filter((m) => m.i === i)
  if (variants.length && sum(variants.map((m) => m.n)) === o.q[i]) {
    const last = variants.at(-1)!
    if (!confirm('Retirer 1 ' + DISHES[i] + ' · ' + describe(last.d) + ' ?')) return draft
    last.n--
    o.mods = o.mods.filter((m) => m.n > 0)
  }
  o.q[i] = Math.max(0, o.q[i] - 1)
  return o
}

/** Texte du chronomètre quenelles. */
export function ovenText(start: number, now: number): { text: string; done: boolean } {
  const s = Math.max(0, Math.floor((now - start) / 1000))
  if (s >= 900) return { text: '15 min minimum atteintes · Vérifier la cuisson', done: true }
  return {
    text: 'Au four · ' + Math.floor(s / 60) + ' min ' + String(s % 60).padStart(2, '0') + ' s / 15 min',
    done: false,
  }
}

/** Recherche sans casse ni accents dans l'historique. */
export function clean(s: string): string {
  return s
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim()
}

/** Recherche sur le tableau : un nombre seul vise le numéro de table (« 2 » → 2 int, V2, T2 bis). */
export function findOrder(o: Order, term: string): boolean {
  const t = term.trim()
  if (!t) return true
  if (/^\d+$/.test(t)) return o.num === +t
  return matches(o, t)
}

export function matches(o: Order, term: string): boolean {
  return clean(o.id + ' ' + summaryText(o) + ' ' + o.note + (o.vip ? ' VIP' : '') + (o.group ? ' groupe' : '')).includes(clean(term))
}

/**
 * Colonne « Réclamés » : du plus anciennement réclamé au plus récent (bons d'avant
 * l'heure de réclamation : heure de saisie). Tri stable : à égalité, ordre de saisie.
 */
export function byClaim(orders: readonly Order[]): Order[] {
  return orders
    .map((o, k) => ({ o, k, t: o.claimedAt ?? o.createdAt }))
    .sort((a, b) => a.t - b.t || a.k - b.k)
    .map((x) => x.o)
}

/** Section « Groupes » : par heure prévue (sans heure : à la fin), puis ordre de saisie. */
export function byGroupTime(orders: readonly Order[]): Order[] {
  return orders
    .map((o, k) => ({ o, k, t: o.group?.at || '99:99' }))
    .sort((a, b) => a.t.localeCompare(b.t) || a.k - b.k)
    .map((x) => x.o)
}
