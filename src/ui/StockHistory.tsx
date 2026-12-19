import { useState } from 'react'
import { LEMON, MAIN_STOCK, OTHER_STOCK, SIDES } from '../domain/catalog'
import { lemonQuarters, matches } from '../domain/calc'
import type { SentOrder } from '../domain/types'
import { Receipt } from './common'

export function StockDialog({
  stock,
  onSave,
  onClose,
}: {
  stock: number[]
  onSave: (stock: number[]) => void
  onClose: () => void
}) {
  const [values, setValues] = useState(() => stock.map(String))
  const [whole, setWhole] = useState(String(Math.floor(stock[LEMON] / 4)))
  const [extra, setExtra] = useState(stock[LEMON] % 4)
  const [msg, setMsg] = useState('')
  const quarters = lemonQuarters(Number(whole === '' ? NaN : whole), extra)
  const setAt = (i: number, v: string) => setValues(values.map((x, k) => (k === i ? v : x)))
  const bump = (i: number, n: number) => setAt(i, String(Math.max(0, (Number(values[i]) || 0) + n)))

  const line = (i: number) => (
    <div key={i} className="my-2.5 flex items-center gap-[5px] max-[690px]:flex-wrap">
      <label htmlFor={'s' + i} className="flex-1 text-sm font-semibold text-[#c4d2d6]">
        {SIDES[i]}
      </label>
      <button type="button" className="btn" onClick={() => bump(i, -1)} aria-label={'Retirer 1 ' + SIDES[i]}>
        −
      </button>
      <input
        id={'s' + i}
        className="field w-[75px] max-[690px]:w-[60px]"
        type="number"
        inputMode="numeric"
        min={0}
        value={values[i]}
        onChange={(e) => setAt(i, e.target.value)}
      />
      <button type="button" className="btn" onClick={() => bump(i, 1)}>
        +1
      </button>
      <button type="button" className="btn" onClick={() => bump(i, 5)}>
        +5
      </button>
    </div>
  )

  function save() {
    const a = values.map((v, i) => (i === LEMON ? quarters : v.trim() === '' ? NaN : Number(v)))
    if (a.some((n) => n < 0 || !Number.isSafeInteger(n))) return setMsg('Quantité entière attendue')
    onSave(a)
  }

  return (
    <div data-stock>
      <h2 className="m-0 text-xl font-bold">Stock disponible</h2>
      <aside className="my-2 text-[13px] text-muted">Portions restantes avant déduction des bons en cours.</aside>
      {MAIN_STOCK.map(line)}
      <section className="panel my-2 p-2.5">
        <strong className="text-[17px]">Citrons</strong>
        <div className="my-2.5 flex items-center gap-[5px] max-[690px]:flex-wrap">
          <label htmlFor="whole" className="flex-1 text-sm font-semibold text-[#c4d2d6]">
            Citrons coupés
          </label>
          <input
            id="whole"
            className="field w-[75px] max-[690px]:w-[60px]"
            type="number"
            inputMode="numeric"
            min={0}
            value={whole}
            onChange={(e) => setWhole(e.target.value)}
          />
          <button type="button" className="btn" onClick={() => setWhole(String((Number(whole) || 0) + 1))}>
            +1
          </button>
          <button type="button" className="btn" onClick={() => setWhole(String((Number(whole) || 0) + 5))}>
            +5
          </button>
        </div>
        <div className="my-2.5 flex items-center gap-[5px]">
          <label htmlFor="extra" className="flex-1 text-sm font-semibold text-[#c4d2d6]">
            Quarts en plus
          </label>
          <select
            id="extra"
            className="rounded-lg bg-[#253339] p-2.5 text-white"
            value={extra}
            onChange={(e) => setExtra(Number(e.target.value))}
          >
            {[0, 1, 2, 3].map((n) => (
              <option key={n} value={n}>
                {n}
              </option>
            ))}
          </select>
          <b className="text-[#ffda8a]" id="lr">
            {Number.isSafeInteger(quarters) ? quarters + ' quarts' : 'À corriger'}
          </b>
        </div>
      </section>
      <details className="mt-2.5">
        <summary className="cursor-pointer py-[9px]">Autres garnitures · légumes, grenailles, ratatouille</summary>
        {OTHER_STOCK.map(line)}
      </details>
      <div role="alert" className="my-2 text-sm font-semibold text-[#ffba97]">
        {msg}
      </div>
      <footer className="sticky -bottom-[18px] z-[1] mt-2 flex flex-wrap items-center justify-end gap-1.5 bg-panel py-2 max-[620px]:-bottom-3">
        <button type="button" className="btn" onClick={onClose}>
          Fermer
        </button>
        <button type="button" className="btn btn-on" onClick={save}>
          Enregistrer
        </button>
      </footer>
    </div>
  )
}

export function HistoryDialog({ sent, onClose }: { sent: SentOrder[]; onClose: () => void }) {
  const [term, setTerm] = useState('')
  const found = sent.filter((o) => matches(o, term))
  return (
    <div data-history>
      <div className="sticky -top-[18px] z-[1] mb-2 flex flex-wrap items-center gap-[7px] bg-panel py-2 max-[620px]:-top-3">
        <h2 className="m-0 text-xl font-bold">Bons envoyés · {sent.length}</h2>
        <button type="button" className="btn ml-auto" onClick={onClose}>
          Fermer
        </button>
        <input
          id="search"
          className="field w-full cursor-text"
          placeholder="Table, plat ou note…"
          aria-label="Rechercher dans les envois"
          value={term}
          onChange={(e) => setTerm(e.target.value)}
        />
      </div>
      <div id="results">
        {found.length ? (
          found.map((o) => (
            <article key={o.uid + o.sentAt} className="mb-2 rounded-[11px] border border-line bg-panel p-3">
              <Receipt o={o} />
            </article>
          ))
        ) : (
          <aside className="text-[13px] text-muted">Aucun envoi trouvé</aside>
        )}
      </div>
    </div>
  )
}
