// Enregistrement local du service dans IndexedDB.
// Chaque état est écrit en UNE transaction sur tous les magasins : un envoi (retrait du
// bon, consommation du stock, ajout à l'historique) est donc enregistré entièrement ou pas du tout.
import { openDB, type DBSchema, type IDBPDatabase } from 'idb'
import type { Order, SentOrder, ServiceRecord, ServiceState, Slot } from '../domain/types'

export const DB_NAME = 'chefsync'
const VERSION = 1
/** Nombre d'étapes d'annulation conservées après fermeture de l'application. */
export const SAVED_UNDO = 20

interface Meta {
  serviceId: string
  startedAt: number
  demo: boolean
  stockReady: boolean
  date?: string
  slot?: Slot
  stockStart?: number[]
  savedAt: number
  /** Révision du service enregistré : +1 à chaque écriture. */
  rev?: number
}

/** Le service a été modifié ailleurs (autre fenêtre) depuis la lecture de cette copie. */
export class StaleError extends Error {
  constructor() {
    super('Service modifié dans une autre fenêtre')
  }
}

interface Schema extends DBSchema {
  orders: { key: string; value: Order & { seq: number } }
  sent: { key: string; value: SentOrder & { seq: number } }
  stock: { key: string; value: number[] }
  // Service en cours ('service'), annulations ('undo') et services clos ('archive:<id>') :
  // tout dans le même magasin, sans changer la version de la base (aucune migration).
  meta: { key: string; value: Meta | string[] | ServiceRecord }
}

export interface Saved {
  state: ServiceState
  undo: string[]
  rev: number
}

let dbPromise: Promise<IDBPDatabase<Schema>> | null = null

function db(): Promise<IDBPDatabase<Schema>> {
  if (dbPromise) return dbPromise
  dbPromise = openDB<Schema>(DB_NAME, VERSION, {
    upgrade(d) {
      d.createObjectStore('orders', { keyPath: 'uid' })
      d.createObjectStore('sent', { keyPath: 'uid' })
      d.createObjectStore('stock')
      d.createObjectStore('meta')
    },
  })
  // Une ouverture ratée n'est pas gardée : « Réessayer » rouvre vraiment la base.
  dbPromise.catch(() => {
    dbPromise = null
  })
  return dbPromise
}

export async function load(): Promise<Saved | null> {
  const d = await db()
  const tx = d.transaction(['orders', 'sent', 'stock', 'meta'], 'readonly')
  const [meta, undo, orders, sent, stock] = await Promise.all([
    tx.objectStore('meta').get('service') as Promise<Meta | undefined>,
    tx.objectStore('meta').get('undo') as Promise<string[] | undefined>,
    tx.objectStore('orders').getAll(),
    tx.objectStore('sent').getAll(),
    tx.objectStore('stock').get('current'),
  ])
  await tx.done
  if (!meta) return null
  const strip = <T extends { seq: number }>({ seq: _seq, ...rest }: T) => rest
  return {
    state: {
      serviceId: meta.serviceId,
      startedAt: meta.startedAt,
      demo: meta.demo,
      stockReady: meta.stockReady,
      ...(meta.date && meta.slot ? { date: meta.date, slot: meta.slot } : {}),
      ...(meta.stockStart ? { stockStart: meta.stockStart } : {}),
      orders: orders.sort((a, b) => a.seq - b.seq).map(strip),
      sent: sent.sort((a, b) => a.seq - b.seq).map(strip),
      stock: stock ?? Array(9).fill(0),
    },
    undo: undo ?? [],
    rev: meta.rev ?? 0,
  }
}

/**
 * Remplace le service enregistré, seulement s'il est encore à la révision `base` lue par
 * cette fenêtre : sinon rien n'est écrit et StaleError est levée. La vérification et
 * l'écriture se font dans la même transaction. Rend la nouvelle révision.
 * `records` : services clos à ranger dans l'historique, dans la même transaction
 * (la clôture range l'ancien service et ouvre le suivant d'un seul coup).
 */
export async function save(state: ServiceState, undo: string[], base: number, records: ServiceRecord[] = []): Promise<number> {
  const d = await db()
  const tx = d.transaction(['orders', 'sent', 'stock', 'meta'], 'readwrite')
  const done = tx.done.catch(() => undefined)
  const current = (await tx.objectStore('meta').get('service')) as Meta | undefined
  if ((current?.rev ?? 0) !== base) {
    tx.abort()
    await done
    throw new StaleError()
  }
  const orders = tx.objectStore('orders')
  const sent = tx.objectStore('sent')
  const meta: Meta = {
    rev: base + 1,
    serviceId: state.serviceId,
    startedAt: state.startedAt,
    demo: state.demo,
    stockReady: state.stockReady,
    savedAt: Date.now(),
  }
  if (state.date && state.slot) Object.assign(meta, { date: state.date, slot: state.slot })
  if (state.stockStart) meta.stockStart = state.stockStart
  await Promise.all([
    orders.clear(),
    sent.clear(),
    ...state.orders.map((o, seq) => orders.put({ ...o, seq })),
    ...state.sent.map((o, seq) => sent.put({ ...o, seq })),
    tx.objectStore('stock').put(state.stock, 'current'),
    tx.objectStore('meta').put(meta, 'service'),
    tx.objectStore('meta').put(undo.slice(-SAVED_UNDO), 'undo'),
    ...records.map((r) => tx.objectStore('meta').put(r, ARCHIVE + r.serviceId)),
    tx.done,
  ])
  return base + 1
}

const ARCHIVE = 'archive:'
const archiveKeys = () => IDBKeyRange.bound(ARCHIVE, ARCHIVE + '\uffff')

/** Services clos, du plus récent au plus ancien. */
export async function listRecords(): Promise<ServiceRecord[]> {
  const d = await db()
  const all = (await d.getAll('meta', archiveKeys())) as ServiceRecord[]
  return all.sort((a, b) => b.closedAt - a.closedAt)
}

/** Retire un service de l'historique (clos par erreur, essai). */
export async function removeRecord(serviceId: string): Promise<void> {
  const d = await db()
  await d.delete('meta', ARCHIVE + serviceId)
}

/** Pour les tests : referme et oublie la connexion. */
export async function closeForTests(): Promise<void> {
  if (dbPromise) (await dbPromise).close()
  dbPromise = null
}

/** Demande au navigateur de ne pas effacer les données locales en cas de manque d'espace. */
export async function askPersistence(): Promise<boolean> {
  try {
    return (await navigator.storage?.persist?.()) ?? false
  } catch {
    return false
  }
}
