import { registerSW } from 'virtual:pwa-register'

// Le service worker met l'application en cache pour la rouvrir hors ligne.
// Une nouvelle version n'est JAMAIS appliquée d'elle-même : l'écran ne se recharge
// qu'après un appui volontaire sur « Mettre à jour », hors service.
type Listener = (ready: boolean) => void
let ready = false
const listeners = new Set<Listener>()
let update: ((reload?: boolean) => Promise<void>) | null = null

export function startPwa(): void {
  if (!('serviceWorker' in navigator)) return
  update = registerSW({
    immediate: true,
    onNeedRefresh() {
      ready = true
      listeners.forEach((l) => l(true))
    },
  })
}

export function onUpdateReady(l: Listener): () => void {
  listeners.add(l)
  l(ready)
  return () => listeners.delete(l)
}

export function applyUpdate(): void {
  void update?.(true)
}
