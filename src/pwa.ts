import { registerSW } from 'virtual:pwa-register'

// Le service worker met l'application en cache pour la rouvrir hors ligne.
// Une nouvelle version n'est JAMAIS appliquée d'elle-même : l'écran ne se recharge
// qu'après un appui volontaire sur « Mettre à jour », hors service, DANS CETTE FENÊTRE.
// Si la mise à jour est acceptée dans une autre fenêtre, celle-ci ne se recharge pas en
// pleine saisie : elle garde le bouton, qui rechargera seulement quand on le touchera.
//
// Cloudflare Access protège aussi le service worker : quand sa session expire, la recherche
// de mise à jour reçoit la page de connexion à la place et échoue sans rien dire, et
// l'application (servie par le cache) n'affiche jamais cette page. On le détecte, et
// « Se reconnecter » ouvre /connexion, qui passe par le réseau.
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

/** Session Access expirée : les mises à jour ne peuvent plus arriver. */
let expired = false
const expiredListeners = new Set<(e: boolean) => void>()
function setExpired(e: boolean) {
  if (e === expired) return
  expired = e
  expiredListeners.forEach((l) => l(e))
}

/** Vérifie que le service worker est joignable ; hors ligne, rien ne change. */
export async function checkAccess(url = '/sw.js'): Promise<void> {
  try {
    const r = await fetch(url, { cache: 'no-store', credentials: 'include', redirect: 'manual' })
    // Redirection (vers la connexion Access) ou page HTML à la place du script : session expirée.
    const html = (r.headers.get('content-type') ?? '').includes('text/html')
    setExpired(r.type === 'opaqueredirect' || (r.status >= 300 && r.status < 400) || r.status === 401 || r.status === 403 || (r.ok && html))
  } catch {
    /* hors ligne : on ne sait pas */
  }
}

export function onAccessExpired(l: (e: boolean) => void): () => void {
  expiredListeners.add(l)
  l(expired)
  return () => expiredListeners.delete(l)
}

/** Ouvre la connexion Access (réseau nécessaire), puis revient sur l'application. */
export function reconnect(): void {
  window.location.href = '/connexion'
}

const CHECK_MS = 30 * 60 * 1000

export function startPwa(): void {
  if (!('serviceWorker' in navigator)) return
  update = registerSW({
    immediate: true,
    onRegisteredSW(url, reg) {
      const check = () => {
        if (!navigator.onLine) return
        void checkAccess(url).then(() => (expired ? undefined : reg?.update().catch(() => undefined)))
      }
      check()
      setInterval(check, CHECK_MS)
      document.addEventListener('visibilitychange', () => document.visibilityState === 'visible' && check())
    },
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
