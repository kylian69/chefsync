import { useEffect, useState, useSyncExternalStore } from 'react'
import { askPersistence } from './db'
import { ServiceStore, type Snapshot } from './store'

export type ServiceApi = Snapshot &
  Pick<ServiceStore, 'dispatch' | 'undo' | 'retry' | 'reload' | 'retrySave' | 'closeService'>

/** Branche l'interface sur le service enregistré (voir ServiceStore). */
export function useService(): ServiceApi {
  const [store] = useState(() => new ServiceStore())
  const snap = useSyncExternalStore(store.subscribe, store.get)
  useEffect(() => {
    void store.start()
    void askPersistence()
    return () => store.stop()
  }, [store])
  return {
    ...snap,
    dispatch: store.dispatch,
    undo: store.undo,
    retry: store.retry,
    reload: store.reload,
    retrySave: store.retrySave,
    closeService: store.closeService,
  }
}
