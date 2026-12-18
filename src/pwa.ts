import { registerSW } from 'virtual:pwa-register'

// Le service worker met l'application en cache pour la rouvrir hors ligne.
// Une nouvelle version n'est JAMAIS appliquée d'elle-même : l'écran ne se recharge
// qu'après un appui volontaire sur « Mettre à jour », hors service, DANS CETTE FENÊTRE.
// Si la mise à jour est acceptée dans une autre fenêtre, celle-ci ne se recharge pas en
// pleine saisie : elle garde le bouton, qui rechargera seulement quand on le touchera.
type Listener = (ready: boolean) => void
let ready = false
/** L'appui « Mettre à jour » a eu lieu dans cette fenêtre. */
let wanted = false
/** La nouvelle version a déjà pris la main (acceptée ailleurs) : il ne reste qu'à recharger. */
let active = false
const listeners = new Set<Listener>()
let update: ((reload?: boolean) => Promise<void>) | null = null

function setReady() {
  ready = true
  listeners.forEach((l) => l(true))
}

export function startPwa(): void {
  if (!('serviceWorker' in navigator)) return
  update = registerSW({
    immediate: true,
    onNeedRefresh: setReady,
    onNeedReload() {
      if (wanted) window.location.reload()
      else {
        active = true
        setReady()
      }
    },
  })
}

export function onUpdateReady(l: Listener): () => void {
  listeners.add(l)
  l(ready)
  return () => listeners.delete(l)
}

export function applyUpdate(): void {
  wanted = true
  if (active) window.location.reload()
  else void update?.(true)
}
