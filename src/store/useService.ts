import { useCallback, useEffect, useRef, useState } from 'react'
import { blank, reduce, type Action } from '../domain/service'
import type { ServiceState } from '../domain/types'
import { askPersistence, load, save } from './db'

const MAX_UNDO = 60

export interface ServiceStore {
  state: ServiceState | null
  canUndo: boolean
  /** Message d'erreur d'enregistrement, s'il y en a un. */
  saveError: string
  /** Applique une action ; rend false si elle ne changeait rien. */
  dispatch: (a: Action) => boolean
  undo: () => void
}

/**
 * État du service en mémoire (affichage immédiat) et écriture en arrière-plan dans
 * IndexedDB. Les écritures sont sérialisées : si plusieurs actions arrivent pendant
 * une écriture, seul le dernier état complet est écrit ensuite (toujours cohérent).
 */
export function useService(): ServiceStore {
  const [state, setState] = useState<ServiceState | null>(null)
  const [canUndo, setCanUndo] = useState(false)
  const [saveError, setSaveError] = useState('')
  const current = useRef<ServiceState | null>(null)
  const undoStack = useRef<string[]>([])
  const pending = useRef<ServiceState | null>(null)
  const writing = useRef(false)

  const flush = useCallback(async () => {
    if (writing.current) return
    writing.current = true
    try {
      while (pending.current) {
        const s = pending.current
        pending.current = null
        try {
          await save(s, undoStack.current)
          setSaveError('')
        } catch {
          setSaveError('Sauvegarde indisponible sur cet appareil. Garder les bons papier.')
        }
      }
    } finally {
      writing.current = false
    }
  }, [])

  const commit = useCallback(
    (next: ServiceState) => {
      current.current = next
      setState(next)
      setCanUndo(undoStack.current.length > 0)
      pending.current = next
      void flush()
    },
    [flush],
  )

  useEffect(() => {
    let alive = true
    load()
      .then((saved) => {
        if (!alive) return
        undoStack.current = saved?.undo ?? []
        const s = saved?.state ?? blank()
        current.current = s
        setState(s)
        setCanUndo(undoStack.current.length > 0)
        if (!saved) {
          pending.current = s
          void flush()
        }
      })
      .catch(() => {
        if (!alive) return
        setSaveError('Données locales illisibles : service démarré à vide, sans sauvegarde. Garder les bons papier.')
        const s = blank()
        current.current = s
        setState(s)
      })
    void askPersistence()
    return () => {
      alive = false
    }
  }, [flush])

  const dispatch = useCallback(
    (a: Action) => {
      const s = current.current
      if (!s) return false
      const next = reduce(s, a)
      if (!next) return false
      undoStack.current.push(JSON.stringify(s))
      if (undoStack.current.length > MAX_UNDO) undoStack.current.shift()
      commit(next)
      return true
    },
    [commit],
  )

  const undo = useCallback(() => {
    const prev = undoStack.current.pop()
    if (prev) commit(JSON.parse(prev) as ServiceState)
  }, [commit])

  return { state, canUndo, saveError, dispatch, undo }
}
