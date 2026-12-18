import { useEffect, useState } from 'react'

export type WakeState = 'on' | 'off' | 'unsupported'

/**
 * Garde l'écran allumé tant que ChefSync est affichée : les rappels des quenelles ne
 * s'affichent qu'écran ouvert. Le navigateur relâche le verrou quand l'application passe
 * en arrière-plan ; il est repris au retour, et au premier appui si le navigateur l'exige.
 */
export function useWakeLock(): WakeState {
  const supported = typeof navigator !== 'undefined' && 'wakeLock' in navigator
  const [state, setState] = useState<WakeState>(supported ? 'off' : 'unsupported')

  useEffect(() => {
    if (!supported) return
    let lock: WakeLockSentinel | null = null
    let alive = true

    async function acquire() {
      if (!alive || document.visibilityState !== 'visible' || (lock && !lock.released)) return
      try {
        lock = await navigator.wakeLock.request('screen')
        if (!alive) return void lock.release()
        setState('on')
        lock.addEventListener('release', () => alive && setState('off'))
      } catch {
        setState('off')
      }
    }
    const onVisible = () => void acquire()
    document.addEventListener('visibilitychange', onVisible)
    document.addEventListener('pointerdown', onVisible, { passive: true })
    void acquire()
    return () => {
      alive = false
      document.removeEventListener('visibilitychange', onVisible)
      document.removeEventListener('pointerdown', onVisible)
      void lock?.release()
    }
  }, [supported])

  return state
}
