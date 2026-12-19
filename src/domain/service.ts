// Transitions d'état du service. Fonctions pures : chaque action rend un nouvel état
// complet, enregistré ensuite en une seule transaction IndexedDB (voir store/db.ts).
import { QUENELLE } from './catalog'
import { applyCustom, consume, zeros } from './calc'
import { labelOf } from './label'
import type { Delta, Order, ServiceLabel, ServiceRecord, ServiceState } from './types'
import { rush } from './rush'

/** Identifiant unique, disponible aussi hors contexte sécurisé (http sur le réseau local). */
export function uid(): string {
  if (typeof crypto !== 'undefined' && 'randomUUID' in crypto && globalThis.isSecureContext !== false) {
    try {
      return crypto.randomUUID()
    } catch {
      /* repli ci-dessous */
    }
  }
  return Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 10)
}

/** Service réel vide : aucun bon, aucun envoi, stocks à saisir. */
export function blank(now = Date.now(), label?: ServiceLabel): ServiceState {
  const s: ServiceState = { serviceId: uid(), startedAt: now, demo: false, stockReady: false, orders: [], sent: [], stock: zeros(9) }
  if (label) Object.assign(s, { date: label.date, slot: label.slot })
  return s
}

/** Un service vaut la peine d'être gardé : réel, et au moins un bon saisi. */
export function worthKeeping(s: ServiceState): boolean {
  return !s.demo && (s.sent.length > 0 || s.orders.length > 0)
}

/** Fiche d'historique d'un service clos. */
export function toRecord(s: ServiceState, now: number): ServiceRecord {
  const r: ServiceRecord = {
    ...labelOf(s),
    serviceId: s.serviceId,
    startedAt: s.startedAt,
    closedAt: now,
    stockEnd: s.stock.slice(),
    sent: structuredClone(s.sent),
    unsent: structuredClone(s.orders),
  }
  if (s.stockStart) r.stockStart = s.stockStart.slice()
  return r
}

/** Bons fictifs de la V4, pour essayer l'écran. Toujours marqués DÉMO. */
export function demo(now = Date.now()): ServiceState {
  const base = { mods: [], call: false, alert: false, vip: false, note: '', bis: false, createdAt: now }
  const orders: Order[] = [
    {
      ...base,
      uid: uid(),
      mods: [{ i: 6, n: 1, d: [1, -1, 0, 0, 0, 0, 0, 0, 0] }],
      id: 'V2 bis',
      zone: 1,
      num: 2,
      bis: true,
      covers: 3,
      vip: true,
      note: 'Sauce à part pour le bar',
      q: [2, 0, 0, 0, 0, 0, 1, 0, 0, 0, 0],
      alert: true,
    },
    {
      ...base,
      uid: uid(),
      extra: [1, 0, 0, 0, 0, 0, 0, 0, 0],
      id: '3 int',
      zone: 0,
      num: 3,
      covers: 4,
      q: [0, 0, 1, 2, 0, 0, 0, 0, 1, 0, 0],
      call: true,
    },
    { ...base, uid: uid(), id: 'T4', zone: 2, num: 4, covers: 6, q: [1, 1, 0, 0, 1, 2, 0, 0, 0, 1, 0] },
  ]
  return { serviceId: uid(), startedAt: now, demo: true, stockReady: true, sent: [], stock: [5, 2, 3, 4, 3, 1, 1, 1, 8], orders }
}

export type Action =
  | { type: 'saveOrder'; order: Order }
  | { type: 'removeOrder'; uid: string }
  | { type: 'entrees'; uid: string; now?: number }
  | { type: 'oven'; uid: string; now: number }
  | { type: 'claim'; uid: string; now?: number }
  | { type: 'send'; uid: string; now: number }
  | { type: 'customize'; uid: string; rowIndex: number | null; many: number; delta: Delta }
  | { type: 'setStock'; stock: number[] }
  | { type: 'newService'; now: number; label?: ServiceLabel }
  | { type: 'setLabel'; label: ServiceLabel }
  | { type: 'demo'; now: number }
  | { type: 'rush'; now: number }

function patch(s: ServiceState, id: string, fn: (o: Order) => Order | null): ServiceState | null {
  const k = s.orders.findIndex((o) => o.uid === id)
  if (k < 0) return null
  const next = fn(s.orders[k])
  if (!next) return null
  const orders = s.orders.slice()
  orders[k] = next
  return { ...s, orders }
}

function stamp(o: Order, key: 'claimedAt' | 'entreesAt', now: number | undefined): Order {
  return now === undefined ? o : { ...o, [key]: now }
}

/**
 * Applique une action. Rend `null` quand l'action ne change rien (bon déjà envoyé,
 * double appui…) : rien n'est alors enregistré ni empilé pour l'annulation.
 */
export function reduce(s: ServiceState, a: Action): ServiceState | null {
  switch (a.type) {
    case 'saveOrder': {
      const k = s.orders.findIndex((o) => o.uid === a.order.uid)
      if (k < 0) return { ...s, orders: [...s.orders, a.order] }
      const orders = s.orders.slice()
      orders[k] = a.order
      return { ...s, orders }
    }
    case 'removeOrder': {
      if (!s.orders.some((o) => o.uid === a.uid)) return null
      return { ...s, orders: s.orders.filter((o) => o.uid !== a.uid) }
    }
    case 'entrees':
      return patch(s, a.uid, (o) => (o.alert || o.start !== undefined ? null : stamp({ ...o, alert: true }, 'entreesAt', a.now)))
    case 'oven':
      return patch(s, a.uid, (o) => (o.start !== undefined || !o.q[QUENELLE] ? null : { ...o, start: a.now }))
    case 'claim':
      return patch(s, a.uid, (o) => (o.call ? null : stamp({ ...o, call: true, alert: true }, 'claimedAt', a.now)))
    case 'send': {
      // Atomique : retrait du bon, consommation du stock et ajout à l'historique dans le même état.
      const o = s.orders.find((x) => x.uid === a.uid)
      if (!o || !o.call) return null
      return {
        ...s,
        stock: consume(s.stock, o),
        orders: s.orders.filter((x) => x.uid !== a.uid),
        sent: [{ ...structuredClone(o), sentAt: a.now }, ...s.sent],
      }
    }
    case 'customize':
      return patch(s, a.uid, (o) => applyCustom(o, a.rowIndex, a.many, a.delta))
    case 'setStock': {
      const next = { ...s, stock: a.stock.slice(), stockReady: true }
      // Stock de départ : le dernier saisi avant le premier envoi (corrections comprises).
      if (!s.sent.length) next.stockStart = a.stock.slice()
      return next
    }
    case 'newService':
      return blank(a.now, a.label)
    case 'setLabel': {
      const l = labelOf(s)
      if (l.date === a.label.date && l.slot === a.label.slot && s.date) return null
      return { ...s, date: a.label.date, slot: a.label.slot }
    }
    case 'demo':
      return demo(a.now)
    case 'rush':
      return rush(a.now)
  }
}

export interface Prepared {
  order: Order
  /** Message à confirmer quand la modification touche des quenelles déjà au four. */
  warning?: string
}

/**
 * Prépare l'enregistrement d'un bon (règles quenelles de la V4) et signale
 * toute modification qui ferait disparaître des quantités déjà au four.
 */
export function prepareCommit(draft: Order, original: Order | undefined, direct: boolean, now = Date.now()): Prepared {
  const order: Order = { ...structuredClone(draft), call: direct }
  if (direct && order.claimedAt === undefined) order.claimedAt = now
  // Mode de création, pour les statistiques (attente saisie → réclamé).
  if (!original) order.direct = direct
  const qn = order.q[QUENELLE]
  let warning: string | undefined
  if (!qn) {
    delete order.start
    order.alert = false
  } else if (!original || !original.q[QUENELLE]) {
    order.alert = direct
  }
  if (original?.start !== undefined) {
    const before = original.q[QUENELLE]
    const minutes = Math.floor((now - original.start) / 60000)
    const since = before + ' quenelle' + (before > 1 ? 's' : '') + ' au four depuis ' + minutes + ' min'
    if (qn > before) {
      delete order.start
      order.alert = true
      warning = since + '. Avec ' + qn + ' quenelles, le chronomètre repart à la prochaine mise au four.'
    } else if (qn < before) {
      warning = since + '. Le bon n’en comptera plus que ' + qn + '.'
    }
  }
  return { order, warning }
}

/** Message de confirmation de suppression d'un bon. */
export function removeMessage(o: Order): string {
  const oven = o.start !== undefined ? ' ' + o.q[QUENELLE] + ' quenelle(s) sont au four.' : ''
  return 'Supprimer le bon ' + o.id + ' sans déduire de stock ?' + oven
}
