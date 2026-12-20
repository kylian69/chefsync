// Statistiques de service : fonctions pures, sur un service (en cours ou clos) ou plusieurs.
import { cost, describe, sum, zeros } from './calc'
import { DISHES, QUENELLE } from './catalog'
import { labelOf, weekday } from './label'
import type { Order, SentOrder, ServiceLabel, ServiceRecord, ServiceState } from './types'

const MIN = 60_000
/** Tranche du rythme d'envoi. */
export const SLICE_MS = 15 * MIN

/** Données communes à un service en cours et à un service clos. */
export interface ServiceData extends ServiceLabel {
  serviceId: string
  startedAt: number
  closedAt?: number
  stockStart?: number[]
  stockEnd: number[]
  sent: SentOrder[]
  unsent: Order[]
}

export function fromState(s: ServiceState): ServiceData {
  return { ...labelOf(s), serviceId: s.serviceId, startedAt: s.startedAt, stockStart: s.stockStart, stockEnd: s.stock, sent: s.sent, unsent: s.orders }
}

export const fromRecord = (r: ServiceRecord): ServiceData => r

/** Médiane, 90e centile et maximum, en minutes (null sans donnée). */
export interface Spread {
  n: number
  median: number
  p90: number
  max: number
}

export function spread(minutes: number[]): Spread | null {
  if (!minutes.length) return null
  const a = minutes.slice().sort((x, y) => x - y)
  const at = (p: number) => a[Math.min(a.length - 1, Math.ceil(p * a.length) - 1)]
  const mid = a.length >> 1
  const median = a.length % 2 ? a[mid] : (a[mid - 1] + a[mid]) / 2
  return { n: a.length, median: Math.round(median), p90: Math.round(at(0.9)), max: Math.round(a[a.length - 1]) }
}

export interface Slice {
  at: number
  covers: number
  orders: number
}

export interface Summary {
  label: ServiceLabel
  serviceId: string
  covers: number
  orders: number
  plates: number
  unsent: number
  dishes: number[]
  /** Plats spéciaux envoyés, par nom (assiettes). */
  specials: { name: string; n: number }[]
  /** Groupes envoyés. */
  groups: number
  /** Bons et couverts par zone (intérieur, véranda, terrasse). */
  zones: { orders: number; covers: number }[]
  vip: number
  /** Premier et dernier envoi. */
  first?: number
  last?: number
  /** Réclamé → envoyé. */
  passe: Spread | null
  /** Bons les plus longs au passe : table, minutes. */
  slowest: { id: string; minutes: number }[]
  /** Saisie → réclamé (hors bons en direct). */
  wait: Spread | null
  /** Quenelles : mise au four → envoi. */
  oven: Spread | null
  slices: Slice[]
  peak?: Slice
  /** Garnitures consommées par les bons envoyés. */
  used: number[]
  stockStart?: number[]
  stockEnd: number[]
  /** Assiettes modifiées, et toutes les modifications, des plus fréquentes aux plus rares. */
  modified: number
  mods: { text: string; n: number }[]
}

const minutes = (a: number, b: number) => (b - a) / MIN

export function summarize(d: ServiceData): Summary {
  const sent = d.sent
  const dishes = zeros(11)
  const zones = [0, 1, 2].map(() => ({ orders: 0, covers: 0 }))
  const used = zeros(9)
  const mods = new Map<string, number>()
  const specials = new Map<string, number>()
  let modified = 0
  for (const o of sent) {
    for (const sp of o.specials ?? []) specials.set(sp.name, (specials.get(sp.name) ?? 0) + sp.n)
    o.q.forEach((n, i) => (dishes[i] += n))
    zones[o.zone].orders++
    zones[o.zone].covers += o.covers
    cost(o).forEach((v, j) => (used[j] += v))
    for (const m of o.mods ?? []) {
      modified += m.n
      const t = DISHES[m.i] + ' · ' + describe(m.d)
      mods.set(t, (mods.get(t) ?? 0) + m.n)
    }
    if (o.extra?.some(Boolean)) {
      const t = 'Table · ' + describe(o.extra)
      mods.set(t, (mods.get(t) ?? 0) + 1)
    }
  }
  const claimed = sent.filter((o) => o.claimedAt !== undefined)
  const passe = claimed.map((o) => ({ id: o.id, minutes: minutes(o.claimedAt!, o.sentAt) }))
  // Bons saisis en direct exclus : aucune attente. Bons d'avant ce marquage : moins de 30 s = direct.
  // Groupes exclus aussi : saisis avant le service, leur attente ne dit rien du rythme.
  const waited = claimed
    .filter((o) => o.direct !== true && !o.group)
    .map((o) => ({ o, m: minutes(o.createdAt, o.claimedAt!) }))
    .filter(({ o, m }) => o.direct === false || m >= 0.5)
    .map(({ m }) => m)
  const oven = sent.filter((o) => o.start !== undefined && o.q[QUENELLE]).map((o) => minutes(o.start!, o.sentAt))

  const times = sent.map((o) => o.sentAt)
  const first = times.length ? Math.min(...times) : undefined
  const last = times.length ? Math.max(...times) : undefined
  const slices: Slice[] = []
  if (first !== undefined && last !== undefined) {
    const from = Math.floor(first / SLICE_MS) * SLICE_MS
    for (let at = from; at <= last; at += SLICE_MS) slices.push({ at, covers: 0, orders: 0 })
    for (const o of sent) {
      const s = slices[Math.floor((o.sentAt - from) / SLICE_MS)]
      s.covers += o.covers
      s.orders++
    }
  }
  const peak = slices.reduce<Slice | undefined>((best, s) => (!best || s.covers > best.covers ? s : best), undefined)

  return {
    label: { date: d.date, slot: d.slot },
    serviceId: d.serviceId,
    covers: sum(sent.map((o) => o.covers)),
    orders: sent.length,
    plates: sum(dishes) + sum([...specials.values()]),
    unsent: d.unsent.length,
    dishes,
    specials: ranked(specials).map(({ text, n }) => ({ name: text, n })),
    groups: sent.filter((o) => o.group).length,
    zones,
    vip: sent.filter((o) => o.vip).length,
    first,
    last,
    passe: spread(passe.map((p) => p.minutes)),
    slowest: passe
      .sort((a, b) => b.minutes - a.minutes)
      .slice(0, 3)
      .map((p) => ({ id: p.id, minutes: Math.round(p.minutes) })),
    wait: spread(waited),
    oven: spread(oven),
    slices,
    peak,
    used,
    stockStart: d.stockStart,
    stockEnd: d.stockEnd,
    modified,
    mods: ranked(mods),
  }
}

/** Modifications triées (fréquence, puis nom), sans limite : l'affichage choisit combien en montrer. */
function ranked(m: Map<string, number>): { text: string; n: number }[] {
  return [...m].map(([text, n]) => ({ text, n })).sort((a, b) => b.n - a.n || a.text.localeCompare(b.text))
}

/** Garnitures pour lesquelles les bons envoyés ont demandé plus que le stock de départ. */
export function shortages(s: Summary): number[] {
  if (!s.stockStart) return []
  return s.used.map((u, j) => (u > s.stockStart![j] ? j : -1)).filter((j) => j >= 0)
}

export interface Overview {
  services: number
  covers: number
  orders: number
  plates: number
  /** Couverts moyens par service : tous, midi, soir. */
  avg: number
  avgMidi: number | null
  avgSoir: number | null
  /** Couverts moyens par jour de la semaine (lundi = 0), null sans service. */
  byWeekday: (number | null)[]
  dishes: number[]
  specials: { name: string; n: number }[]
  /** Garnitures consommées (total) et pour 10 couverts (affichage). */
  used: number[]
  per10: number[]
  passe: Spread | null
  best?: Summary
  mods: { text: string; n: number }[]
}

const mean = (a: number[]) => (a.length ? sum(a) / a.length : null)

export function overview(list: Summary[], data: ServiceData[]): Overview {
  const covers = sum(list.map((s) => s.covers))
  const used = zeros(9)
  list.forEach((s) => s.used.forEach((v, j) => (used[j] += v)))
  const dishes = zeros(11)
  list.forEach((s) => s.dishes.forEach((v, i) => (dishes[i] += v)))
  const specials = new Map<string, number>()
  list.forEach((s) => s.specials.forEach((x) => specials.set(x.name, (specials.get(x.name) ?? 0) + x.n)))
  const days: number[][] = Array.from({ length: 7 }, () => [])
  list.forEach((s) => days[weekday(s.label.date)].push(s.covers))
  const mods = new Map<string, number>()
  list.forEach((s) => s.mods.forEach((m) => mods.set(m.text, (mods.get(m.text) ?? 0) + m.n)))
  const passe = data.flatMap((d) => d.sent.filter((o) => o.claimedAt !== undefined).map((o) => minutes(o.claimedAt!, o.sentAt)))
  return {
    services: list.length,
    covers,
    orders: sum(list.map((s) => s.orders)),
    plates: sum(list.map((s) => s.plates)),
    avg: mean(list.map((s) => s.covers)) ?? 0,
    avgMidi: mean(list.filter((s) => s.label.slot === 'midi').map((s) => s.covers)),
    avgSoir: mean(list.filter((s) => s.label.slot === 'soir').map((s) => s.covers)),
    byWeekday: days.map(mean),
    dishes,
    specials: ranked(specials).map(({ text, n }) => ({ name: text, n })),
    used,
    per10: used.map((u) => (covers ? (u * 10) / covers : 0)),
    passe: spread(passe),
    best: list.reduce<Summary | undefined>((b, s) => (!b || s.covers > b.covers ? s : b), undefined),
    mods: ranked(mods),
  }
}

/**
 * Mise en place conseillée pour `expected` couverts : consommation observée ramenée aux couverts
 * prévus, arrondie au-dessus. Calcul en entiers (pas de ratio arrondi) : 5 portions pour
 * 11 couverts donnent 5 pour 11 couverts, pas 6.
 */
export function forecast(used: number[], covers: number, expected: number): number[] {
  return used.map((u) => (covers > 0 ? Math.ceil((u * expected) / covers) : 0))
}
