import { useState } from 'react'
import { DISHES, RECIPES, SHORT } from '../domain/catalog'
import { adjustDelta, describe, portions, zeros } from '../domain/calc'
import type { Delta, Order } from '../domain/types'
import { cx } from './common'

/** Modifier une ou plusieurs assiettes d'une ligne (sans, remplacer, supplément) ou le supplément de table. */
export function CustomDialog({
  order,
  rowIndex,
  live,
  onApply,
  onClose,
}: {
  order: Pick<Order, 'id' | 'q' | 'mods' | 'extra'>
  rowIndex: number | null
  /** Bon actif (Enregistrer) ou brouillon (Appliquer). */
  live: boolean
  onApply: (rowIndex: number | null, many: number, delta: Delta) => void
  onClose: () => void
}) {
  const row = rowIndex === null ? null : portions(order)[rowIndex]
  const [delta, setDelta] = useState<Delta>(() => (row ? row.d : (order.extra ?? zeros(9))).slice())
  const [many, setMany] = useState(1)
  const [swap, setSwap] = useState(-1)
  const [steps, setSteps] = useState<Delta[]>([])
  if (rowIndex !== null && !row) return null
  const dish = row ? row.i : null

  /** `fresh` : ignorer le remplacement en cours (boutons « − 1 » et « Rétablir » de la V4). */
  const adjust = (j: number, v: number, fresh = false) => {
    const next = adjustDelta(delta, j, v, fresh ? -1 : swap, dish)
    if (next.every((x, k) => x === delta[k])) return
    setSteps([...steps, delta])
    setDelta(next)
    setSwap(-1)
  }
  const choose = (j: number) => setSwap(swap === j ? -1 : j)
  const changeMany = (v: number) => row && setMany(Math.max(1, Math.min(row.n, many + v)))
  const back = () => {
    if (swap >= 0) return setSwap(-1)
    if (steps.length) {
      setDelta(steps.at(-1)!)
      setSteps(steps.slice(0, -1))
    }
  }
  const clear = () => {
    setSteps([...steps, delta])
    setDelta(zeros(9))
    setSwap(-1)
  }
  const desc = describe(delta)

  return (
    <div data-custom>
      <div className="flex flex-wrap items-center gap-[7px]">
        <h2 className="m-0 text-xl font-bold">
          {order.id} · {row ? DISHES[row.i] : 'Supplément table'}
        </h2>
        <button type="button" className="btn ml-auto" onClick={onClose}>
          Fermer
        </button>
      </div>
      {row && row.n > 1 && (
        <div className="mt-3 flex items-center gap-2.5">
          <button type="button" className="btn min-w-11" onClick={() => changeMany(-1)}>
            −
          </button>
          <b>
            {many} sur {row.n}
          </b>
          <button type="button" className="btn min-w-11" onClick={() => changeMany(1)}>
            +
          </button>
          <button type="button" className="btn" onClick={() => changeMany(row.n)}>
            Tout
          </button>
        </div>
      )}
      <p className="my-2.5 rounded-[9px] bg-[#0e1719] p-[9px] font-[650] text-[#ffda8b]" data-preview>
        {desc || (row ? 'Recette habituelle' : 'Aucun supplément')}
      </p>
      {delta.some((x) => x > 0) && (
        <div className="my-[9px] flex flex-wrap gap-1.5">
          {delta.map((v, j) =>
            v > 0 ? (
              <button key={j} type="button" className="btn btn-mini" onClick={() => adjust(j, -1, true)}>
                − 1 {SHORT[j]}
              </button>
            ) : null,
          )}
        </div>
      )}
      {row && (
        <div>
          {RECIPES[row.i].map((j) => (
            <div key={j} className="my-[5px] flex items-center gap-[7px] border-b border-line pb-[5px]">
              <b className="text-sm">{SHORT[j]}</b>
              {delta[j] < 0 ? (
                <button type="button" className="btn ml-auto text-[13px] max-[520px]:p-1.5" onClick={() => adjust(j, 1, true)}>
                  Rétablir
                </button>
              ) : (
                <>
                  <button type="button" className="btn ml-auto text-[13px] max-[520px]:p-1.5" onClick={() => adjust(j, -1)}>
                    Sans
                  </button>
                  <button
                    type="button"
                    className={cx('btn text-[13px] max-[520px]:p-1.5', swap === j && 'btn-on')}
                    onClick={() => choose(j)}
                  >
                    Remplacer
                  </button>
                </>
              )}
            </div>
          ))}
        </div>
      )}
      <h3 className="mt-3 mb-[7px] text-[15px] font-bold">{swap >= 0 ? 'Remplacer ' + SHORT[swap] + ' par…' : 'Suppléments'}</h3>
      <div className="grid grid-cols-3 gap-1.5">
        {SHORT.map((s, j) =>
          swap === j ? (
            <button key={j} type="button" className="btn btn-on min-h-12 px-[3px] py-[7px] max-[520px]:text-xs" onClick={() => choose(j)}>
              Annuler
            </button>
          ) : (
            <button
              key={j}
              type="button"
              className={cx(
                'btn min-h-12 px-[3px] py-[7px] max-[520px]:text-xs',
                delta[j] > 0 && 'border-[#e5ba69] bg-[#443622] text-[#ffe1a3]',
              )}
              onClick={() => adjust(j, 1)}
            >
              {(swap >= 0 ? '' : delta[j] < 0 ? '↶ ' : '＋ ') + s + (delta[j] > 0 ? ' ×' + delta[j] : '')}
            </button>
          ),
        )}
      </div>
      <footer className="sticky -bottom-[18px] z-[1] mt-2 flex flex-wrap items-center justify-between gap-1.5 bg-panel py-2 max-[620px]:-bottom-3">
        <button type="button" className="btn text-[13px]" onClick={back}>
          ↶ Retour
        </button>
        <button type="button" className="btn text-[13px]" onClick={clear}>
          Réinitialiser
        </button>
        {swap < 0 && (
          <button type="button" className="btn btn-on text-[13px]" onClick={() => onApply(rowIndex, many, delta)}>
            {live ? 'Enregistrer' : 'Appliquer'}
          </button>
        )}
      </footer>
    </div>
  )
}
