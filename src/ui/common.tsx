import { useEffect, useRef, type ReactNode } from 'react'
import { DISHES } from '../domain/catalog'
import { describe, portions } from '../domain/calc'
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

// ——— Fenêtre modale native ———
export function Dialog({
  open,
  onClose,
  children,
  label,
  className,
}: {
  open: boolean
  onClose: () => void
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
    }
    if (!open && d.open) d.close()
  }, [open])
  return (
    <dialog
      ref={ref}
      aria-label={label}
      onCancel={(e) => {
        e.preventDefault()
        onClose()
      }}
      className={cx(
        'm-auto max-h-[96dvh] w-[min(540px,97vw)] [@media(max-height:500px)]:w-[min(720px,97vw)] [@media(max-height:500px)]:py-2.5 overscroll-contain rounded-[19px] border border-line bg-panel p-[18px] text-ink max-[620px]:p-3',
        className,
      )}
    >
      {open && children}
    </dialog>
  )
}

// ——— Lignes d'un bon ———
export function Lines({
  order,
  mode,
  onRow,
}: {
  order: Pick<Order, 'q' | 'mods' | 'extra'>
  mode: 'read' | 'live' | 'draft'
  onRow?: (rowIndex: number | null) => void
}) {
  const rows = portions(order)
  const extra = describe(order.extra ?? [])
  return (
    <div className="my-[9px] flex flex-wrap gap-1.5">
      {rows.map((m, r) => {
        const desc = describe(m.d)
        const label = (
          <>
            {m.n} × {DISHES[m.i]}
            {desc && <b className="block text-[#ffda8b]"> {desc}</b>}
          </>
        )
        return mode === 'read' ? (
          <div key={r} className={cx('line', desc && 'line-changed')}>
            {label}
          </div>
        ) : (
          <button key={r} type="button" className={cx('line', desc && 'line-changed')} onClick={() => onRow?.(r)}>
            {label} <span className="text-[#8faaa9]">✎</span>
          </button>
        )
      })}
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

export function clock(ms: number): string {
  return new Date(ms).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit', second: '2-digit' })
}

/** Bon envoyé, tel qu'il apparaît dans « Dernier envoi » et l'historique. */
export function Receipt({ o }: { o: SentOrder }) {
  return (
    <div className="mt-1">
      <div className="flex flex-wrap items-center gap-[7px]">
        <strong className="text-[17px]">{o.id}</strong>
        {o.vip && <span className="vip">★ VIP</span>}
        <small className="text-[13px] text-muted">{o.covers} couv.</small>
        <small className="ml-auto text-[13px] text-muted">{clock(o.sentAt)}</small>
      </div>
      <Lines order={o} mode="read" />
      {o.note && <div className="memo mb-1.5 max-h-[70px] overflow-auto">{o.note}</div>}
    </div>
  )
}
