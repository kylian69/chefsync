// Enregistrement local du service dans IndexedDB.
// Chaque état est écrit en UNE transaction sur tous les magasins : un envoi (retrait du
// bon, consommation du stock, ajout à l'historique) est donc enregistré entièrement ou pas du tout.
import { openDB, type DBSchema, type IDBPDatabase } from 'idb'
import type { Order, SentOrder, ServiceState } from '../domain/types'

export const DB_NAME = 'chefsync'
const VERSION = 1
/** Nombre d'étapes d'annulation conservées après fermeture de l'application. */
export const SAVED_UNDO = 20

interface Meta {
  serviceId: string
  startedAt: number
  demo: boolean
  stockReady: boolean
  savedAt: number
}

interface Schema extends DBSchema {
  orders: { key: string; value: Order & { seq: number } }
  sent: { key: string; value: SentOrder & { seq: number } }
  stock: { key: string; value: number[] }
  meta: { key: string; value: Meta | string[] }
}

export interface Saved {
  state: ServiceState
  undo: string[]
}

let dbPromise: Promise<IDBPDatabase<Schema>> | null = null

function db(): Promise<IDBPDatabase<Schema>> {
  dbPromise ??= openDB<Schema>(DB_NAME, VERSION, {
    upgrade(d) {
      d.createObjectStore('orders', { keyPath: 'uid' })
      d.createObjectStore('sent', { keyPath: 'uid' })
      d.createObjectStore('stock')
      d.createObjectStore('meta')
    },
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
      orders: orders.sort((a, b) => a.seq - b.seq).map(strip),
      sent: sent.sort((a, b) => a.seq - b.seq).map(strip),
      stock: stock ?? Array(9).fill(0),
    },
    undo: undo ?? [],
  }
}

export async function save(state: ServiceState, undo: string[]): Promise<void> {
  const d = await db()
  const tx = d.transaction(['orders', 'sent', 'stock', 'meta'], 'readwrite')
  const orders = tx.objectStore('orders')
  const sent = tx.objectStore('sent')
  const meta: Meta = {
    serviceId: state.serviceId,
    startedAt: state.startedAt,
    demo: state.demo,
    stockReady: state.stockReady,
    savedAt: Date.now(),
  }
  await Promise.all([
    orders.clear(),
    sent.clear(),
    ...state.orders.map((o, seq) => orders.put({ ...o, seq })),
    ...state.sent.map((o, seq) => sent.put({ ...o, seq })),
    tx.objectStore('stock').put(state.stock, 'current'),
    tx.objectStore('meta').put(meta, 'service'),
    tx.objectStore('meta').put(undo.slice(-SAVED_UNDO), 'undo'),
    tx.done,
  ])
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
