import { useEffect, useRef, type ReactNode } from 'react'
import { DISH_COLORS, DISHES } from '../domain/catalog'
import { describe, portions, sidesText } from '../domain/calc'
import type { Order, SentOrder } from '../domain/types'

export const cx = (...c: (string | false | null | undefined)[]) => c.filter(Boolean).join(' ')

// ——— Protection contre les doubles appuis ———
// Après une action sur un bon, son bouton change (Réclamer → Envoyé, Entrées envoyées →
// Mis au four) ou le bon change de colonne : un second appui trop rapide déclencherait
// l'étape suivante, ou viserait le bon qui a pris sa place. On l'ignore.
const lastTap = new Map<string, number>()
let shieldUntil = 0
export const TAP_MS = 700
export const SHIELD_MS = 400

/**
 * Exécute `fn` sauf si la même clé a servi il y a moins de `ms`, ou si l'écran est protégé.
 * Une action (ms > 0) protège ensuite tout l'écran pendant SHIELD_MS.
 */
export function tap(key: string, fn: () => void, ms = TAP_MS): void {
  const now = performance.now()
  if (now < shieldUntil) return
  if ((lastTap.get(key) ?? -Infinity) + ms > now) return
  if (ms > 0) {
    lastTap.set(key, now)
    shieldUntil = now + SHIELD_MS
  }
  fn()
}

/** Ignore tout appui pendant `ms` (après fermeture d'une fenêtre, l'appui suivant tomberait sur le tableau). */
export function shield(ms = SHIELD_MS): void {
  shieldUntil = performance.now() + ms
}

/**
 * À la fermeture d'une fenêtre, le navigateur rend le focus au champ actif avant elle
 * (le champ relais du clavier de « Nouveau bon ») : iOS rouvrirait le clavier. On le relâche.
 */
export function releaseKeyboard(): void {
  const a = document.activeElement
  if (a instanceof HTMLInputElement || a instanceof HTMLTextAreaElement || a instanceof HTMLSelectElement) {
    if (!a.closest('dialog[open]')) a.blur()
  }
}

// ——— Fenêtre modale native ———
export function Dialog({
  open,
  onClose,
  children,
  label,
  className,
  onBackdrop,
}: {
  open: boolean
  onClose: () => void
  /** Appui à côté de la fenêtre (par défaut : fermer). */
  onBackdrop?: () => void
  children: ReactNode
  label: string
  className?: string
}) {
  const ref = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    const d = ref.current
    if (!d) return
    if (open && !d.open) {
      d.showModal()
      d.scrollTop = 0
      // Champ à remplir en premier (numéro de table), sinon rien : pas de clavier inutile.
      const first = d.querySelector<HTMLElement>('[data-autofocus]')
      if (first) first.focus()
      else (document.activeElement as HTMLElement | null)?.blur()
    }
    if (!open && d.open) {
      d.close()
      releaseKeyboard()
    }
  }, [open])
  return (
    <dialog
      ref={ref}
      aria-label={label}
      onCancel={(e) => {
        e.preventDefault()
        onClose()
      }}
      // Appui sur le fond assombri : la cible est la fenêtre elle-même, pas son contenu.
      onClick={(e) => {
        if (e.target === e.currentTarget) (onBackdrop ?? onClose)()
      }}
      className={cx(
        // Ancrée en haut : quand le contenu change de hauteur, les boutons ne bougent pas.
        'mx-auto mt-[max(10px,env(safe-area-inset-top))] mb-auto max-h-[calc(100dvh-20px)] w-[min(540px,97vw)] [@media(max-height:500px)]:w-[min(720px,97vw)] overscroll-contain rounded-[19px] border border-line bg-panel p-0 text-ink',
        className,
      )}
    >
      {open && <div className="p-[18px] max-[620px]:p-3 [@media(max-height:500px)]:py-2.5">{children}</div>}
    </dialog>
  )
}

/** Repère des plats spéciaux : neutre, distinct des couleurs de la carte. */
export const SPECIAL_COLOR = '#c9c2b1'

// ——— Lignes d'un bon ———
export function Lines({
  order,
  mode,
  onRow,
}: {
  order: Pick<Order, 'q' | 'mods' | 'extra' | 'specials'>
  mode: 'read' | 'live' | 'draft'
  onRow?: (rowIndex: number | null) => void
}) {
  const rows = portions(order)
  const extra = describe(order.extra ?? [])
  return (
    <div className="my-1 flex flex-wrap gap-1">
      {rows.map((m, r) => {
        const desc = describe(m.d)
        const label = (
          <>
            {m.n} × {DISHES[m.i]}
            {desc && <b className="block text-[#ffda8b]"> {desc}</b>}
          </>
        )
        return mode === 'read' ? (
          <div key={r} className={cx('line', desc && 'line-changed')} style={{ borderLeftColor: DISH_COLORS[m.i] }}>
            {label}
          </div>
        ) : (
          <button
            key={r}
            type="button"
            className={cx('line', desc && 'line-changed')}
            style={{ borderLeftColor: DISH_COLORS[m.i] }}
            onClick={() => onRow?.(r)}
          >
            {label} <span className="text-[#8faaa9]">✎</span>
          </button>
        )
      })}
      {/* Plats spéciaux (groupes) : garnitures fixées par le plat, modifiées dans la fenêtre du groupe. */}
      {(order.specials ?? []).map((sp) => (
        <div key={sp.sid} className="line line-special" style={{ borderLeftColor: SPECIAL_COLOR }} data-special={sp.name}>
          {sp.n} × {sp.name}
          {sidesText(sp.sides) && <small className="block text-[12px] text-muted">{sidesText(sp.sides)}</small>}
        </div>
      ))}
      {(extra || mode === 'draft') &&
        (mode === 'read' ? (
          <div className="line line-changed">Table · {extra}</div>
        ) : (
          <button type="button" className={cx('line', extra ? 'line-changed' : 'line-more')} onClick={() => onRow?.(null)}>
            {extra ? 'Table · ' + extra : '＋ Supplément table'}
          </button>
        ))}
    </div>
  )
}

/** Heure et minutes : « 21:04 ». */
export function hm(ms: number): string {
  return new Date(ms).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' })
}

export function clock(ms: number): string {
  return new Date(ms).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit', second: '2-digit' })
}

/** Bon envoyé, tel qu'il apparaît dans « Dernier envoi » et l'historique. */
export function Receipt({ o }: { o: SentOrder }) {
  return (
    <div className="mt-1">
      <div className="flex flex-wrap items-center gap-[7px]">
        <strong className="text-[17px]">{o.id}</strong>
        {o.group && <span className="group-tag">Groupe</span>}
        {o.vip && <span className="vip">★ VIP</span>}
        <small className="text-[13px] text-muted">{o.covers} couv.</small>
        <small className="ml-auto text-[13px] text-muted">envoyé {clock(o.sentAt)}</small>
      </div>
      <small className="block text-[12px] text-muted">
        saisi {hm(o.createdAt)}
        {o.claimedAt !== undefined && ' · réclamé ' + hm(o.claimedAt)}
        {o.start !== undefined && ' · four ' + hm(o.start)}
        {o.claimedAt !== undefined && ' · attente ' + Math.max(0, Math.round((o.sentAt - o.claimedAt) / 60000)) + ' min'}
      </small>
      <Lines order={o} mode="read" />
      {o.note && <div className="memo mb-1.5 max-h-[70px] overflow-auto">{o.note}</div>}
    </div>
  )
}
