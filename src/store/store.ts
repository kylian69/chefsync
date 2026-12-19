import { blank, reduce, toRecord, worthKeeping, type Action } from '../domain/service'
import type { ServiceLabel, ServiceRecord, ServiceState } from '../domain/types'
import { load, save, StaleError } from './db'

const MAX_UNDO = 60
/** Délai avant une nouvelle tentative automatique après un échec d'écriture. */
export const RETRY_MS = 5000
const CHANNEL = 'chefsync'

export interface Snapshot {
  /** null tant que le service enregistré n'a pas été lu. */
  state: ServiceState | null
  canUndo: boolean
  /** Message d'erreur d'enregistrement, s'il y en a un. */
  saveError: string
  /** La lecture initiale a échoué : rien n'est affiché ni écrit, proposer « Réessayer ». */
  loadError: boolean
  /** Une autre fenêtre a modifié le service : cette copie est bloquée jusqu'au rechargement. */
  stale: boolean
  /** Des actions faites ici n'ont pas pu être enregistrées à cause de l'autre fenêtre. */
  lost: boolean
}

type Io = { load: typeof load; save: typeof save }

/**
 * État du service en mémoire (affichage immédiat) et écriture en arrière-plan dans
 * IndexedDB. Les écritures sont sérialisées : si plusieurs actions arrivent pendant
 * une écriture, seul le dernier état complet est écrit ensuite (toujours cohérent).
 *
 * Sécurités :
 * - chaque écriture vérifie, dans sa transaction, que le service enregistré est encore
 *   celui que cette fenêtre a lu (révision). Sinon rien n'est écrit et la fenêtre se
 *   bloque jusqu'au rechargement : une copie périmée n'écrase jamais un service plus récent ;
 * - une lecture ratée ne démarre jamais un service vide : aucune écriture avant une lecture réussie ;
 * - une écriture ratée est retentée seule, puis à la demande.
 *
 * Indépendant de React pour être testé avec plusieurs fenêtres sur la même base.
 */
export class ServiceStore {
  private snap: Snapshot = { state: null, canUndo: false, saveError: '', loadError: false, stale: false, lost: false }
  private listeners = new Set<() => void>()
  private undoStack: string[] = []
  /** Révision du service enregistré sur laquelle repose l'état affiché. */
  private rev = 0
  private pending: ServiceState | null = null
  /** Services clos pas encore écrits : partent avec la prochaine écriture, gardés si elle échoue. */
  private records: ServiceRecord[] = []
  private failed: ServiceState | null = null
  private writing: Promise<void> | null = null
  private timer: ReturnType<typeof setTimeout> | undefined
  private channel: BroadcastChannel | null = null
  private started: Promise<void> | null = null

  constructor(
    private io: Io = { load, save },
    private broadcast = true,
  ) {}

  subscribe = (l: () => void) => {
    this.listeners.add(l)
    return () => this.listeners.delete(l)
  }
  get = () => this.snap

  private set(patch: Partial<Snapshot>) {
    this.snap = { ...this.snap, ...patch }
    this.listeners.forEach((l) => l())
  }

  /** Première lecture ; écoute aussi les écritures des autres fenêtres. */
  async start(): Promise<void> {
    if (this.broadcast && !this.channel && typeof BroadcastChannel !== 'undefined') {
      this.channel = new BroadcastChannel(CHANNEL)
      this.channel.onmessage = (e: MessageEvent<{ rev?: number }>) => {
        if (this.snap.state && typeof e.data?.rev === 'number' && e.data.rev > this.rev) this.set({ stale: true })
      }
    }
    // Une seule lecture initiale, même si start() est rappelé (double montage de React).
    this.started ??= this.read()
    await this.started
  }

  stop(): void {
    clearTimeout(this.timer)
    this.channel?.close()
    this.channel = null
  }

  /** Nouvelle tentative après un échec de lecture. */
  retry = () => this.read()

  /** Recharge le service enregistré (après modification dans une autre fenêtre). */
  reload = () => this.read()

  private async read(): Promise<void> {
    if (this.writing) await this.flushed()
    try {
      const saved = await this.io.load()
      clearTimeout(this.timer)
      this.pending = this.failed = null
      this.records = []
      this.undoStack = saved?.undo ?? []
      this.rev = saved?.rev ?? 0
      const s = saved?.state ?? blank()
      this.set({ state: s, canUndo: this.undoStack.length > 0, loadError: false, stale: false, lost: false, saveError: '' })
      // Démarrage à vide seulement quand la lecture a RÉUSSI et ne trouve aucun service.
      if (!saved) this.queue(s)
    } catch {
      // Ne rien afficher ni écrire : le service enregistré est peut-être intact.
      if (!this.snap.state) this.set({ loadError: true })
      else this.set({ stale: true })
    }
  }

  /** Attend la fin des écritures en cours (tests). */
  async flushed(): Promise<void> {
    while (this.writing) await this.writing
  }

  private queue(next: ServiceState) {
    this.pending = next
    this.writing ??= this.flush()
  }

  private async flush(): Promise<void> {
    try {
      while (this.pending) {
        const s = this.pending
        const records = this.records
        this.pending = null
        this.records = []
        // L'état écrit maintenant est plus récent que tout état raté : celui-ci ne doit plus être rejoué.
        this.failed = null
        try {
          this.rev = await this.io.save(s, this.undoStack, this.rev, records)
          this.failed = null
          this.set({ saveError: '' })
          this.channel?.postMessage({ rev: this.rev })
        } catch (e) {
          if (e instanceof StaleError) {
            // Rien n'a été écrit : le service clos est encore ouvert dans la base.
            this.pending = this.failed = null
            this.records = []
            clearTimeout(this.timer)
            this.set({ stale: true, lost: true, saveError: '' })
            return
          }
          this.failed = s
          this.records = [...records, ...this.records]
          this.set({ saveError: 'Dernières actions non enregistrées sur cet appareil. Garder les bons papier.' })
          clearTimeout(this.timer)
          this.timer = setTimeout(() => void this.retrySave(), RETRY_MS)
        }
      }
    } finally {
      this.writing = null
    }
  }

  /** Retente la dernière écriture ratée (automatiquement après RETRY_MS, ou à la demande). */
  retrySave = async (): Promise<void> => {
    clearTimeout(this.timer)
    // Jamais pendant une écriture : elle porte un état plus récent, et programme sa propre
    // nouvelle tentative si elle échoue. Rejouer l'ancien état annulerait un envoi.
    if (this.failed && !this.pending && !this.writing && !this.snap.stale) {
      this.queue(this.failed)
      this.failed = null
    }
    await this.flushed()
  }

  private commit(next: ServiceState) {
    this.set({ state: next, canUndo: this.undoStack.length > 0 })
    this.queue(next)
  }

  /** Applique une action ; rend false si elle ne changeait rien ou si cette fenêtre est bloquée. */
  dispatch = (a: Action): boolean => {
    const s = this.snap.state
    if (!s || this.snap.stale) return false
    const next = reduce(s, a)
    if (!next) return false
    this.undoStack.push(JSON.stringify(s))
    if (this.undoStack.length > MAX_UNDO) this.undoStack.shift()
    this.commit(next)
    return true
  }

  /**
   * Clôt le service : il rejoint l'historique (sauf démo ou service vide) et le service
   * `next` s'ouvre, dans la même écriture. Définitif : vide la pile d'annulation.
   */
  closeService = (next: ServiceLabel, now = Date.now()): boolean => {
    const s = this.snap.state
    if (!s || this.snap.stale) return false
    if (worthKeeping(s)) this.records.push(toRecord(s, now))
    this.undoStack = []
    this.commit(blank(now, next))
    return true
  }

  undo = () => {
    if (this.snap.stale) return
    const prev = this.undoStack.pop()
    if (prev) this.commit(JSON.parse(prev) as ServiceState)
  }
}
