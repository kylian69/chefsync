// Groupe saisi avant le service : nom, heure prévue, couverts, plats de la carte en quantité
// et plats spéciaux (menus de groupe) dont on choisit les garnitures.
import { useState } from 'react'
import { COOKINGS, DISH_COLORS, DISHES, FIRST_TRUFFEE, SHORT, SIDES, ZONES } from '../domain/catalog'
import { cost, plates, specialText, sum, zeros } from '../domain/calc'
import { uid } from '../domain/service'
import type { Order, Special, SpecialDish, Zone } from '../domain/types'
import { cx, SPECIAL_COLOR } from './common'

const toInt = (s: string) => (/^\d{1,4}$/.test(s.trim()) ? +s.trim() : NaN)

function Stepper({
  value,
  onChange,
  label,
  id,
  min = 0,
}: {
  value: number
  onChange: (n: number) => void
  label: string
  id: string
  min?: number
}) {
  const [text, setText] = useState(String(value))
  // Champ vidé pour retaper : on le laisse vide ; sinon il suit la valeur (boutons − / +).
  const shown = text.trim() === '' || toInt(text) === value ? text : String(value)
  return (
    <span className="flex shrink-0 items-center gap-1">
      <button type="button" className="btn min-h-10 w-10 px-0" aria-label={label + ' : 1 de moins'} onClick={() => onChange(Math.max(min, value - 1))}>
        −
      </button>
      <input
        id={id}
        className="field w-14 px-1 py-1.5 text-center text-base"
        inputMode="numeric"
        autoComplete="off"
        aria-label={label}
        value={shown}
        onChange={(e) => {
          setText(e.target.value)
          const n = toInt(e.target.value)
          if (Number.isFinite(n)) onChange(Math.max(min, n))
        }}
      />
      <button type="button" className="btn min-h-10 w-10 px-0" aria-label={label + ' : 1 de plus'} onClick={() => onChange(value + 1)}>
        +
      </button>
    </span>
  )
}

export function newGroup(): Order {
  return {
    uid: uid(),
    id: '',
    zone: 0,
    num: 0,
    bis: false,
    covers: 0,
    vip: false,
    note: '',
    q: zeros(11),
    mods: [],
    call: false,
    alert: false,
    createdAt: Date.now(),
    group: { name: '' },
    specials: [],
  }
}

export function GroupDialog({
  original,
  orders,
  catalog,
  onCatalog,
  ownSides = [],
  onOwnSides = () => undefined,
  onCommit,
  onRemove,
  onClose,
}: {
  original?: Order
  orders: Order[]
  catalog: SpecialDish[]
  onCatalog: (list: SpecialDish[]) => void
  /** Garnitures propres aux plats spéciaux enregistrées (hors stock). */
  ownSides?: string[]
  onOwnSides?: (list: string[]) => void
  onCommit: (o: Order) => void
  onRemove: (o: Order) => void
  onClose: () => void
}) {
  const [d, setD] = useState<Order>(() => (original ? structuredClone(original) : newGroup()))
  const [name, setName] = useState(original?.group?.name ?? '')
  const [at, setAt] = useState(original?.group?.at ?? '')
  const [msg, setMsg] = useState('')
  const [picking, setPicking] = useState(false)
  const [creating, setCreating] = useState(false)
  const [sname, setSname] = useState('')
  const [sides, setSides] = useState(() => zeros(9))
  const [own, setOwn] = useState<string[]>([])
  const [ownName, setOwnName] = useState('')

  const set = (patch: Partial<Order>) => {
    setD({ ...d, ...patch })
    setMsg('')
  }
  const specials = d.specials ?? []
  const count = plates(d)
  const need = cost(d)

  function setDish(i: number, n: number) {
    const variants = sum(d.mods.filter((m) => m.i === i).map((m) => m.n))
    if (n < variants) return setMsg(DISHES[i] + ' : ' + variants + ' assiette(s) modifiée(s), retirer d’abord la modification sur le bon.')
    const q = d.q.slice()
    q[i] = n
    set({ q })
  }
  const setSpecial = (sid: string, n: number) => set({ specials: specials.map((s) => (s.sid === sid ? { ...s, n } : s)) })
  const removeSpecial = (sid: string) => set({ specials: specials.filter((s) => s.sid !== sid) })

  /** Ajoute un plat spécial : par défaut, les couverts encore sans assiette. */
  function addSpecial(dish: SpecialDish) {
    const n = Math.max(1, d.covers - count)
    const same = specials.find((s) => s.sid === dish.sid)
    const copy: Special = { ...dish, sides: dish.sides.slice(), n }
    if (dish.own?.length) copy.own = dish.own.slice()
    else delete copy.own
    const next: Special[] = same ? specials.map((s) => (s.sid === dish.sid ? { ...s, n: s.n + n } : s)) : [...specials, copy]
    set({ specials: next })
    setPicking(false)
  }

  function createSpecial() {
    const n = sname.trim()
    if (!n) return setMsg('Donne un nom au plat spécial.')
    if (DISHES.some((x) => x.toLowerCase() === n.toLowerCase())) return setMsg('« ' + n + ' » est déjà un plat de la carte : l’ajouter dans les plats de la carte.')
    const existing = catalog.find((c) => c.name.toLowerCase() === n.toLowerCase())
    const dish: SpecialDish = existing ?? { sid: uid(), name: n, sides: sides.slice(), ...(own.length ? { own: own.slice() } : {}) }
    if (!existing) onCatalog([...catalog, dish])
    addSpecial(dish)
    setCreating(false)
    setSname('')
    setSides(zeros(9))
    setOwn([])
    setOwnName('')
  }

  const toggleOwn = (g: string) => setOwn(own.includes(g) ? own.filter((x) => x !== g) : [...own, g])

  /** Nouvelle garniture propre aux plats spéciaux : enregistrée et cochée. */
  function addOwn() {
    const n = ownName.trim()
    if (!n) return setMsg('Donne un nom à la garniture.')
    const usual = SIDES.find((x) => x.toLowerCase() === n.toLowerCase())
    if (usual) return setMsg('« ' + usual + ' » est une garniture du poste : la compter avec ses boutons − / +, elle entre dans les écarts.')
    const saved = ownSides.find((x) => x.toLowerCase() === n.toLowerCase())
    if (!saved) onOwnSides([...ownSides, n])
    const g = saved ?? n
    if (!own.includes(g)) setOwn([...own, g])
    setOwnName('')
    setMsg('')
  }

  function forgetOwn(g: string) {
    if (!window.confirm('Retirer « ' + g + ' » des garnitures enregistrées ? Les plats spéciaux qui l’ont la gardent.')) return
    onOwnSides(ownSides.filter((x) => x !== g))
    setOwn(own.filter((x) => x !== g))
  }

  function forget(dish: SpecialDish) {
    if (!window.confirm('Retirer « ' + dish.name + ' » des plats spéciaux enregistrés ? Les groupes déjà saisis le gardent.')) return
    onCatalog(catalog.filter((c) => c.sid !== dish.sid))
  }

  function save() {
    const n = name.trim()
    if (!n) return setMsg('Donne un nom au groupe.')
    if (orders.some((o) => o.uid !== d.uid && o.id.toLowerCase() === n.toLowerCase())) return setMsg('Un bon est déjà en cours sous le nom « ' + n + ' ».')
    if (!(d.covers >= 1)) return setMsg('Indique le nombre de couverts.')
    if (at && !/^\d{2}:\d{2}$/.test(at)) return setMsg('Heure prévue à corriger.')
    if (!count) return setMsg('Ajoute au moins un plat.')
    const order: Order = {
      ...d,
      id: n,
      note: d.note.trim(),
      group: at ? { name: n, at } : { name: n },
      specials: specials.filter((s) => s.n > 0),
    }
    onCommit(order)
  }

  const needText = need
    .map((v, j) => (v ? v + ' ' + SHORT[j] : ''))
    .filter(Boolean)
    .join(' · ')
  const ownNeed = new Map<string, number>()
  for (const s of specials) for (const g of s.own ?? []) ownNeed.set(g, (ownNeed.get(g) ?? 0) + s.n)
  const ownText = [...ownNeed]
    .filter(([, v]) => v > 0)
    .map(([g, v]) => v + ' ' + g)
    .join(' · ')

  return (
    <div data-group-dialog>
      <div className="flex flex-wrap items-center gap-[7px]">
        <h2 className="m-0 text-xl font-bold">{original ? 'Modifier le groupe' : 'Nouveau groupe'}</h2>
        <button type="button" className="btn ml-auto" onClick={onClose}>
          Fermer
        </button>
      </div>
      <div className="mt-3 grid grid-cols-[1fr_auto] gap-2">
        <label className="text-sm font-semibold text-[#c4d2d6]" htmlFor="gname">
          Nom du groupe
          <input
            id="gname"
            className="field mt-1 w-full text-lg"
            autoComplete="off"
            placeholder="Ex. Anniversaire Durand"
            maxLength={40}
            data-autofocus={original ? undefined : true}
            value={name}
            onChange={(e) => {
              setName(e.target.value)
              setMsg('')
            }}
          />
        </label>
        <label className="text-sm font-semibold text-[#c4d2d6]" htmlFor="gat">
          Heure prévue
          <input id="gat" type="time" className="field mt-1 w-[7.5rem] text-lg" value={at} onChange={(e) => setAt(e.target.value)} />
        </label>
      </div>
      <div className="mt-3 flex flex-wrap items-center gap-2">
        <div className="flex flex-1 gap-1.5" role="group" aria-label="Zone">
          {ZONES.map((z, i) => (
            <button key={z} type="button" className="btn min-w-0 flex-1 px-1" aria-pressed={d.zone === i} onClick={() => set({ zone: i as Zone })}>
              {z}
            </button>
          ))}
        </div>
        <span className="flex items-center gap-2 text-sm font-semibold text-[#c4d2d6]">
          Couverts
          <Stepper id="gcovers" label="Couverts" value={d.covers} min={0} onChange={(covers) => set({ covers })} />
          <button type="button" className="btn min-h-10 px-2" onClick={() => set({ covers: d.covers + 10 })}>
            +10
          </button>
        </span>
      </div>

      <h3 className="mt-4 mb-1 text-[16px] font-bold">Plats de la carte</h3>
      <div className="grid grid-cols-2 gap-x-3 gap-y-1 max-[520px]:grid-cols-1">
        {DISHES.map((n, i) => (
          <div key={n} className="flex items-center gap-2 border-l-[5px] pl-2" style={{ borderLeftColor: DISH_COLORS[i] }}>
            <span className="flex-1 text-sm">{i >= FIRST_TRUFFEE ? 'Truffée ' + COOKINGS[i - FIRST_TRUFFEE].toLowerCase() : n}</span>
            <Stepper id={'gq' + i} label={n} value={d.q[i]} onChange={(v) => setDish(i, v)} />
          </div>
        ))}
      </div>

      <h3 className="mt-4 mb-1 text-[16px] font-bold">Plats spéciaux</h3>
      {specials.map((s) => (
        <div key={s.sid} className="my-1 flex items-center gap-2 border-l-[5px] pl-2" style={{ borderLeftColor: SPECIAL_COLOR }} data-special-row={s.name}>
          <span className="min-w-0 flex-1 text-sm">
            <b>{s.name}</b>
            <small className="block text-[12px] text-muted">{specialText(s) || 'Sans garniture'}</small>
          </span>
          <Stepper id={'gs-' + s.sid} label={s.name} value={s.n} onChange={(v) => setSpecial(s.sid, v)} />
          <button type="button" className="btn min-h-10 w-10 px-0 text-hot" aria-label={'Retirer ' + s.name} onClick={() => removeSpecial(s.sid)}>
            ✕
          </button>
        </div>
      ))}
      {!picking ? (
        <button type="button" className="btn my-1" onClick={() => setPicking(true)}>
          ＋ Plat spécial
        </button>
      ) : (
        <div className="my-2 rounded-[11px] border border-line p-2.5" data-special-picker>
          {catalog.length > 0 && (
            <>
              <p className="mt-0 mb-1.5 text-[13px] text-muted">Plats spéciaux enregistrés :</p>
              <div className="flex flex-wrap gap-1.5">
                {catalog.map((c) => (
                  <span key={c.sid} className="flex items-stretch">
                    <button type="button" className="btn rounded-r-none" onClick={() => addSpecial(c)} title={specialText(c)}>
                      {c.name}
                    </button>
                    <button type="button" className="btn rounded-l-none border-l-0 px-2 text-muted" aria-label={'Oublier ' + c.name} onClick={() => forget(c)}>
                      ✕
                    </button>
                  </span>
                ))}
              </div>
            </>
          )}
          {!creating ? (
            <div className="mt-2 flex gap-1.5">
              <button type="button" className="btn btn-on" onClick={() => setCreating(true)}>
                Nouveau plat spécial…
              </button>
              <button type="button" className="btn" onClick={() => setPicking(false)}>
                Annuler
              </button>
            </div>
          ) : (
            <div className="mt-2" data-special-form>
              <label className="text-sm font-semibold text-[#c4d2d6]" htmlFor="sname">
                Nom du plat
                <input
                  id="sname"
                  className="field mt-1 w-full"
                  autoComplete="off"
                  placeholder="Ex. Suprême de pintade"
                  maxLength={40}
                  value={sname}
                  onChange={(e) => setSname(e.target.value)}
                />
              </label>
              <p className="mt-2 mb-1 text-[13px] text-muted">Garnitures par assiette (comptées dans les écarts) :</p>
              <div className="grid grid-cols-2 gap-x-3 gap-y-1 max-[520px]:grid-cols-1">
                {SIDES.map((n, j) => (
                  <div key={n} className="flex items-center gap-2">
                    <span className="flex-1 text-sm">{n}</span>
                    <Stepper id={'ss' + j} label={n} value={sides[j]} onChange={(v) => setSides(sides.map((x, k) => (k === j ? v : x)))} />
                  </div>
                ))}
              </div>
              <p className="mt-3 mb-1 text-[13px] text-muted">Garnitures propres aux plats spéciaux (une par assiette, sans stock) :</p>
              {ownSides.length > 0 && (
                <div className="mb-1.5 flex flex-wrap gap-1.5" role="group" aria-label="Garnitures des plats spéciaux">
                  {ownSides.map((g) => (
                    <span key={g} className="flex items-stretch">
                      <button type="button" className="btn rounded-r-none" aria-pressed={own.includes(g)} onClick={() => toggleOwn(g)}>
                        {g}
                      </button>
                      <button type="button" className="btn rounded-l-none border-l-0 px-2 text-muted" aria-label={'Oublier la garniture ' + g} onClick={() => forgetOwn(g)}>
                        ✕
                      </button>
                    </span>
                  ))}
                </div>
              )}
              <div className="flex gap-1.5">
                <input
                  id="sgname"
                  className="field min-w-0 flex-1"
                  autoComplete="off"
                  aria-label="Nouvelle garniture"
                  placeholder="Ex. Purée de céleri"
                  maxLength={40}
                  value={ownName}
                  onChange={(e) => setOwnName(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault()
                      addOwn()
                    }
                  }}
                />
                <button type="button" className="btn" onClick={addOwn}>
                  ＋ Garniture
                </button>
              </div>
              <div className="mt-2 flex gap-1.5">
                <button type="button" className="btn btn-on" onClick={createSpecial}>
                  Enregistrer et ajouter
                </button>
                <button
                  type="button"
                  className="btn"
                  onClick={() => {
                    setCreating(false)
                    setPicking(false)
                  }}
                >
                  Annuler
                </button>
              </div>
            </div>
          )}
        </div>
      )}

      <div
        id="gtot"
        className={cx('my-2 rounded-lg bg-[#0f191d] px-2.5 py-[9px] text-[15px] font-[650]', count === d.covers && count ? 'text-ok' : 'text-[#ffcd83]')}
      >
        {count} assiettes / {d.covers} couverts
        {needText && <small className="block text-[13px] font-normal text-muted">Garnitures : {needText}</small>}
        {ownText && <small className="block text-[13px] font-normal text-muted">Garnitures des plats spéciaux : {ownText}</small>}
      </div>
      <details className="mt-2" open={!!d.note}>
        <summary className="cursor-pointer py-[9px]">Note</summary>
        <textarea
          id="gnote"
          rows={2}
          className="w-full resize-y rounded-[10px] border border-[#45595f] bg-[#10181a] p-2.5 text-white"
          placeholder="Ex. Envoi en une fois, gâteau à 22 h"
          value={d.note}
          onChange={(e) => set({ note: e.target.value })}
        />
      </details>
      <div role="alert" className="my-2 text-sm font-semibold text-[#ffba97]">
        {msg}
      </div>
      <footer className="sticky -bottom-[18px] z-[1] mt-2 flex flex-wrap items-center justify-end gap-1.5 bg-panel py-2 max-[620px]:-bottom-3">
        {original && (
          <button type="button" className="btn mr-auto text-hot" onClick={() => onRemove(original)}>
            Supprimer le groupe
          </button>
        )}
        <button type="button" className="btn" onClick={onClose}>
          Annuler
        </button>
        <button type="button" className="btn btn-on" onClick={save}>
          Enregistrer
        </button>
      </footer>
    </div>
  )
}
