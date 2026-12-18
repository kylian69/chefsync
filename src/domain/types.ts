/** Écart de garnitures par rapport à la recette (9 valeurs, une par garniture). */
export type Delta = number[]

/** Variante : `n` assiettes du plat `i` dont la garniture diffère de `d`. */
export interface Mod {
  i: number
  n: number
  d: Delta
}

export type Zone = 0 | 1 | 2

export interface Order {
  /** Identifiant interne stable (les actions visent toujours un uid, jamais une position). */
  uid: string
  /** Libellé de table : « 3 int », « V2 bis », « T4 ». */
  id: string
  zone: Zone
  num: number
  bis: boolean
  covers: number
  vip: boolean
  note: string
  /** Quantités par plat (11 valeurs). */
  q: number[]
  mods: Mod[]
  /** Supplément de table, indépendant des assiettes. */
  extra?: Delta
  /** Réclamé par le serveur (ou saisi en direct). */
  call: boolean
  /** Quenelles à enfourner maintenant. */
  alert: boolean
  /** Mise au four des quenelles (horodatage ms). */
  start?: number
  createdAt: number
  /** Réclamé par le serveur, ou saisi en direct (horodatage ms). */
  claimedAt?: number
  /** Départ des entrées signalé (quenelles à enfourner, horodatage ms). */
  entreesAt?: number
}

export interface SentOrder extends Order {
  sentAt: number
}

export interface ServiceState {
  serviceId: string
  startedAt: number
  /** Données fictives : jamais pour un vrai service. */
  demo: boolean
  /** Stocks saisis au moins une fois pour ce service. */
  stockReady: boolean
  orders: Order[]
  /** Bons envoyés, le plus récent en premier. */
  sent: SentOrder[]
  /** Stock restant par garniture (citron en quarts). */
  stock: number[]
}
