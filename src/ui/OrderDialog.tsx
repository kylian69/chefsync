import { useState } from 'react'
import { COOKINGS, DISH_COLORS, DISHES, FIRST_TRUFFEE, ZONES } from '../domain/catalog'
import { removePortion, sum, tableId } from '../domain/calc'
import type { Order, Zone } from '../domain/types'
import { cx, hm, Lines } from './common'

export interface Draft extends Omit<Order, 'zone' | 'num' | 'covers'> {
  zone: Zone | -1
  num: number | ''
  covers: number | ''
}

export interface OrderEditing {
  draft: Draft
  /** Bon d'origine (modification) ; absent pour un nouveau bon. */
  original?: Order
  step: 1 | 2
}

export function OrderDialog({
  editing,
  setEditing,
  orders,
  onClose,
  onCommit,
  onRemove,
  onCustom,
  onOpen,
}: {
  editing: OrderEditing
  setEditing: (e: OrderEditing) => void
  orders: Order[]
  onClose: () => void
  onCommit: (draft: Order, direct: boolean) => string | void
  onRemove: (o: Order) => void
  onCustom: (rowIndex: number | null) => void
  /** Ouvre le bon déjà en cours pour cette table (doublon). */
  onOpen: (o: Order) => void
}) {
  const { draft, original, step } = editing
  const [num, setNum] = useState(String(draft.num))
  const [covers, setCovers] = useState(String(draft.covers))
  const [msg, setMsg] = useState('')
  const [minus, setMinus] = useState(false)
  const [dup, setDup] = useState<Order | null>(null)
  /** Numéro, zone ou bis changé : le doublon détecté et son message ne valent plus. */
  const clearDup = () => {
    setDup(null)
    setMsg('')
  }
  const set = (patch: Partial<Draft>) => setEditing({ ...editing, draft: { ...draft, ...patch } })

  const top = (title: string) => (
    <div className="flex flex-wrap items-center gap-[7px]">
      <h2 className="m-0 text-xl font-bold">{title}</h2>
      <small className="ml-auto text-[13px] text-muted">{step} / 2</small>
      <button type="button" className="btn" onClick={onClose}>
        Fermer
      </button>
    </div>
  )

  /** Boutons −1 / +2 : plus rapide que le clavier ; jamais moins d'un couvert. */
  function bump(by: number) {
    const c = /^\d+$/.test(covers.trim()) ? +covers.trim() : 0
    setCovers(String(Math.max(1, c + by)))
    setMsg('')
  }

  function next() {
    const n = num.trim()
    const c = covers.trim()
    if (!/^\d{1,5}$/.test(n) || +n < 1) return setMsg('Indique un numéro de table valide.')
    if (draft.zone < 0) return setMsg('Choisis une zone.')
    if (!/^\d{1,4}$/.test(c) || +c < 1) return setMsg('Indique le nombre de couverts.')
    const id = tableId(+n, draft.zone as Zone, draft.bis)
    // Une seule table par bon en cours : jamais deux bons pour la même table.
    const other = orders.find((o) => o.id === id && o.uid !== draft.uid)
    if (other) {
      setDup(other)
      return setMsg('Un bon est déjà en cours pour ' + id + ' (saisi à ' + hm(other.createdAt) + ', ' + other.covers + ' couv.).')
    }
    setDup(null)
    setMsg('')
    setMinus(false)
    setEditing({ ...editing, step: 2, draft: { ...draft, id, num: +n, covers: +c } })
  }

  if (step === 1) {
    return (
      <div data-step="1">
        {top(original ? 'Modifier le bon' : 'Nouveau bon')}
        <fieldset className="my-4">
          <label htmlFor="num" className="mb-1.5 block text-sm font-semibold text-[#c4d2d6]">
            Numéro de table
          </label>
          <div className="flex gap-2 max-[359px]:flex-wrap">
            <input
              id="num"
              className="field w-full min-w-0 flex-1 text-xl"
              inputMode="numeric"
              autoComplete="off"
              enterKeyHint="next"
              placeholder="N°"
              maxLength={5}
              data-autofocus={original ? undefined : true}
              value={num}
              onChange={(e) => {
                setNum(e.target.value)
                clearDup()
              }}
              onKeyDown={(e) => e.key === 'Enter' && document.getElementById('covers')?.focus()}
            />
            <button type="button" className="btn min-h-12 flex-1" aria-pressed={draft.bis} onClick={() => {
                set({ bis: !draft.bis })
                clearDup()
              }}>
              Bis
            </button>
          </div>
        </fieldset>
        <fieldset className="my-4">
          <legend className="mb-1.5 block text-sm font-semibold text-[#c4d2d6]">Zone</legend>
          <div className="flex gap-2 max-[359px]:flex-wrap">
            {ZONES.map((z, i) => (
              <button
                key={z}
                type="button"
                className="btn min-h-12 min-w-0 flex-1 max-[620px]:px-1.5"
                aria-pressed={draft.zone === i}
                onClick={() => {
                  set({ zone: i as Zone })
                  clearDup()
                }}
              >
                {z}
              </button>
            ))}
          </div>
        </fieldset>
        <fieldset className="my-4">
          <label htmlFor="covers" className="mb-1.5 block text-sm font-semibold text-[#c4d2d6]">
            Nombre de couverts
          </label>
          <div className="flex gap-2">
            <button type="button" className="btn min-h-12 w-16 text-lg" aria-label="1 couvert de moins" onClick={() => bump(-1)}>
              −1
            </button>
            <input
              id="covers"
              className="field w-full min-w-0 flex-1 text-center text-xl"
              inputMode="numeric"
              autoComplete="off"
              enterKeyHint="go"
              placeholder="Couverts"
              maxLength={4}
              value={covers}
              onChange={(e) => setCovers(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && next()}
            />
            <button type="button" className="btn btn-on min-h-12 w-16 text-lg" aria-label="2 couverts de plus" onClick={() => bump(2)}>
              +2
            </button>
          </div>
        </fieldset>
        <div role="alert" className="my-2 text-sm font-semibold text-[#ffba97]">
          {msg}
        </div>
        {dup && (
          <div className="my-2 flex flex-wrap gap-1.5" data-dup>
            <button type="button" className="btn btn-on" onClick={() => onOpen(dup)}>
              Ouvrir le bon {dup.id}
            </button>
            {!draft.bis && (
              <button
                type="button"
                className="btn"
                onClick={() => {
                  set({ bis: true })
                  clearDup()
                }}
              >
                En faire un bis
              </button>
            )}
          </div>
        )}
        <footer className="mt-2 flex flex-wrap items-center justify-end gap-1.5">
          {original && (
            <button type="button" className="btn text-hot" onClick={() => onRemove(original)}>
              Supprimer le bon
            </button>
          )}
          <button type="button" className="btn btn-on" onClick={next}>
            Choisir les plats →
          </button>
        </footer>
      </div>
    )
  }

  const count = sum(draft.q)
  const cov = Number(draft.covers)
  const commit = (direct: boolean) => {
    if (!count) return setMsg('Ajoute au moins un plat.')
    const err = onCommit({ ...(draft as Order), note: draft.note.trim() }, direct)
    if (err) setMsg(err)
  }
  const add = (i: number) => {
    if (minus) {
      const d = removePortion(draft, i, (m) => window.confirm(m))
      setEditing({ ...editing, draft: d })
    } else {
      const q = draft.q.slice()
      q[i]++
      set({ q })
    }
    setMinus(false)
    setMsg('')
  }

  return (
    <div data-step="2">
      {top(draft.id + ' · ' + draft.covers + ' couv.')}
      <div className="mt-2 flex items-center justify-between gap-1.5">
        <button type="button" className="btn" onClick={() => setEditing({ ...editing, step: 1 })}>
          ← Table
        </button>
        <button type="button" className="btn" aria-pressed={draft.vip} onClick={() => set({ vip: !draft.vip })}>
          ★ VIP
        </button>
        <button type="button" className="btn" aria-pressed={minus} onClick={() => setMinus(!minus)}>
          − Corriger
        </button>
      </div>
      <div className="my-2.5 grid grid-cols-4 gap-[7px] max-[620px]:gap-1 max-[359px]:grid-cols-2" id="grid">
        {DISHES.map((n, i) => (
          <DishButton key={n} i={i} qty={draft.q[i]} onAdd={add} />
        )).flatMap((b, i) =>
          i === FIRST_TRUFFEE
            ? [
                <small key="t" className="self-center text-center text-[13px] text-muted">
                  Truffée ↓
                </small>,
                b,
              ]
            : [b],
        )}
      </div>
      <div
        id="tot"
        className={cx('my-2 rounded-lg bg-[#0f191d] px-2.5 py-[9px] text-[15px] font-[650]', count === cov ? 'text-ok' : 'text-[#ffcd83]')}
      >
        {count} / {draft.covers} plats saisis
        {count === cov ? ' ✓' : count > cov ? ' · +' + (count - cov) + ' au-delà des couverts' : ''}
      </div>
      <div className="text-sm text-[#bed3d9]">
        {/* Même contenu en mode « Corriger » : seule la consigne change, rien ne bouge. */}
        <small className={cx(minus && 'font-bold text-[#ffcd83]')}>
          {minus ? 'Touche le plat à retirer une fois.' : count ? 'Touche une ligne pour adapter la garniture.' : 'Un appui par portion.'}
        </small>
        {count > 0 && <Lines order={draft} mode="draft" onRow={minus ? undefined : onCustom} />}
      </div>
      <details className="mt-2.5" open={!!draft.note}>
        <summary className="cursor-pointer py-[9px]">Note spéciale</summary>
        <textarea
          id="note"
          rows={2}
          className="w-full resize-y rounded-[10px] border border-[#45595f] bg-[#10181a] p-2.5 text-white"
          placeholder="Ex. Sauce à part pour le filet"
          value={draft.note}
          onChange={(e) => set({ note: e.target.value })}
        />
      </details>
      <div role="alert" className="my-2 text-sm font-semibold text-[#ffba97]">
        {msg}
      </div>
      <footer className="mt-2 flex flex-wrap items-center justify-end gap-1.5">
        {original ? (
          <button type="button" className="btn btn-on" onClick={() => commit(draft.call)}>
            Enregistrer
          </button>
        ) : (
          <>
            <button type="button" className="btn" onClick={() => commit(true)}>
              Direct
            </button>
            <button type="button" className="btn btn-on" onClick={() => commit(false)}>
              En attente
            </button>
          </>
        )}
      </footer>
    </div>
  )
}

function DishButton({ i, qty, onAdd }: { i: number; qty: number; onAdd: (i: number) => void }) {
  const truffee = i >= FIRST_TRUFFEE
  return (
    <button
      type="button"
      data-dish={i}
      className={cx(
        'btn min-h-16 border-t-[5px] px-0.5 py-2 text-[15px] max-[620px]:text-xs [@media(max-height:500px)]:min-h-11 [@media(max-height:500px)]:py-1',
        qty ? 'border-[#6bc9a3] bg-[#1a3b32] text-[#adf1d8]' : 'bg-[#233337]',
      )}
      style={{ borderTopColor: DISH_COLORS[i] }}
      onClick={() => onAdd(i)}
    >
      {truffee ? DISHES[i].slice(8) : DISHES[i]}
      {truffee && <span className="block text-xs text-[#b1c8cc]">{COOKINGS[i - FIRST_TRUFFEE]}</span>}
      <b className="block text-xl text-ok">{qty || '·'}</b>
    </button>
  )
}
