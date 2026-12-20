/** Écart de garnitures par rapport à la recette (9 valeurs, une par garniture). */
export type Delta = number[]

/** Variante : `n` assiettes du plat `i` dont la garniture diffère de `d`. */
export interface Mod {
  i: number
  n: number
  d: Delta
}

export type Zone = 0 | 1 | 2

/** Plat spécial (menu de groupe) : nom libre et garnitures par assiette (9 valeurs, comptées
 * dans les écarts), plus des garnitures propres aux plats spéciaux, hors stock (une portion par assiette). */
export interface SpecialDish {
  sid: string
  name: string
  sides: number[]
  own?: string[]
}

/** Ligne de plat spécial sur un bon : `n` assiettes. */
export interface Special extends SpecialDish {
  n: number
}

/** Groupe saisi avant le service : nom (aussi identifiant du bon) et heure prévue « HH:MM ». */
export interface GroupInfo {
  name: string
  at?: string
}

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
  /** Saisi en direct (réclamé dès la création) ; absent sur les bons d'avant l'historique. */
  direct?: boolean
  /** Groupe : section à part tant qu'il n'est pas réclamé. */
  group?: GroupInfo
  /** Plats spéciaux (menus de groupe), en plus des plats de la carte. */
  specials?: Special[]
}

export interface SentOrder extends Order {
  sentAt: number
}

export type Slot = 'midi' | 'soir'

/** Service du jour : date locale « AAAA-MM-JJ » et créneau. */
export interface ServiceLabel {
  date: string
  slot: Slot
}

export interface ServiceState {
  serviceId: string
  startedAt: number
  /** Date et créneau choisis à l'ouverture (absents avant l'historique : déduits de startedAt). */
  date?: string
  slot?: Slot
  /** Premier stock saisi avant tout envoi : base des consommations. */
  stockStart?: number[]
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

/** Service clos, gardé dans l'historique. */
export interface ServiceRecord extends ServiceLabel {
  serviceId: string
  startedAt: number
  closedAt: number
  stockStart?: number[]
  /** Stock restant à la clôture. */
  stockEnd: number[]
  /** Bons envoyés, le plus récent en premier. */
  sent: SentOrder[]
  /** Bons encore ouverts à la clôture (jamais envoyés). */
  unsent: Order[]
}
