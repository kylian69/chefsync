import { useEffect, useRef, useState } from 'react'
import { applyCustom, findOrder, sum, totals, zeros } from './domain/calc'
import { labelOf, labelText } from './domain/label'
import { prepareCommit, removeMessage, uid, worthKeeping } from './domain/service'
import type { Order, SpecialDish } from './domain/types'
import { applyUpdate, onAccessExpired, onUpdateReady, reconnect } from './pwa'
import { useService } from './store/useService'
import { useWakeLock } from './store/useWakeLock'
import { Groups, LastSent, Lanes, Tables, Tiles, type CardActions } from './ui/Board'
import { Dialog, shield } from './ui/common'
import { CustomDialog } from './ui/CustomDialog'
import { GroupDialog } from './ui/GroupDialog'
import { listSpecialSides, listSpecials, saveSpecialSides, saveSpecials } from './store/db'
import { OrderDialog, type Draft, type OrderEditing } from './ui/OrderDialog'
import { CloseDialog, StatsDialog } from './ui/Services'
import { HistoryDialog, StockDialog } from './ui/StockHistory'

type Panel = null | 'order' | 'stock' | 'history' | 'close' | 'stats' | 'group'
interface CustomTarget {
  /** uid du bon actif, ou null pour le brouillon de la fenêtre « bon ». */
  uid: string | null
  rowIndex: number | null
}

export function App() {
  const { state, canUndo, saveError, loadError, stale, lost, dispatch, undo, retry, reload, retrySave, closeService } = useService()
  const [panel, setPanel] = useState<Panel>(null)
  const [searching, setSearching] = useState(false)
  const [query, setQuery] = useState('')
  const searchRef = useRef<HTMLInputElement>(null)
  const [editing, setEditing] = useState<OrderEditing | null>(null)
  const [editKey, setEditKey] = useState(0)
  const [group, setGroup] = useState<{ original?: Order; key: number } | null>(null)
  const [catalog, setCatalog] = useState<SpecialDish[]>([])
  const [ownSides, setOwnSides] = useState<string[]>([])
  const [custom, setCustom] = useState<CustomTarget | null>(null)
  const [customKey, setCustomKey] = useState(0)
  const [now, setNow] = useState(() => Date.now())
  const [updateReady, setUpdateReady] = useState(false)
  const [accessExpired, setAccessExpired] = useState(false)
  const askedStock = useRef(false)
  const kbd = useRef<HTMLInputElement>(null)
  const wake = useWakeLock()

  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 1000)
    return () => clearInterval(t)
  }, [])
  useEffect(() => onUpdateReady(setUpdateReady), [])
  useEffect(() => onAccessExpired(setAccessExpired), [])
  // Plats spéciaux enregistrés (menus de groupe), hors du service.
  useEffect(() => {
    listSpecials().then(setCatalog, () => undefined)
    listSpecialSides().then(setOwnSides, () => undefined)
  }, [])
  // Champ de recherche affiché : il prend le focus (clavier déjà ouvert par le champ relais).
  useEffect(() => {
    if (searching) searchRef.current?.focus()
  }, [searching])

  // Premier service réel : on commence par la saisie des stocks.
  useEffect(() => {
    if (!state || askedStock.current) return
    askedStock.current = true
    if (!state.demo && !state.stockReady && !state.orders.length) setPanel('stock')
  }, [state])

  if (loadError)
    return (
      <div className="mx-auto max-w-[640px] p-6 [padding-top:calc(24px+env(safe-area-inset-top))]" role="alert">
        <h1 className="mb-2 text-xl font-bold text-hot">Lecture des données impossible</h1>
        <p className="mb-4">
          ChefSync n’a pas pu lire le service enregistré sur cet appareil. Rien n’a été effacé ni modifié. Garder les bons papier.
        </p>
        <div className="flex flex-wrap gap-2">
          <button type="button" className="btn btn-on min-h-14 px-6 text-lg" onClick={() => void retry()}>
            Réessayer
          </button>
          <a className="btn min-h-14 px-5" href="/v4/">
            Ouvrir la maquette V4 de secours
          </a>
        </div>
        <p className="mt-4 text-[13px] text-muted">Si l’erreur persiste : fermer complètement l’application et la rouvrir.</p>
      </div>
    )
  if (!state) return <p className="p-6 text-muted">Chargement…</p>

  const t = totals(state.orders)
  const close = () => {
    setPanel(null)
    shield()
  }

  function openOrder(draft: Draft, original?: Order) {
    setEditing({ draft, original, step: 1 })
    setEditKey((k) => k + 1)
    setPanel('order')
  }
  // iOS n'ouvre le clavier que pendant l'appui : on donne le focus à un champ relais tout de
  // suite, puis la fenêtre le passe au numéro de table, clavier déjà ouvert.
  const newOrder = () => {
    kbd.current?.focus()
    openOrder({
      uid: uid(),
      id: '',
      num: '',
      zone: -1,
      bis: false,
      covers: '',
      q: zeros(11),
      mods: [],
      vip: false,
      note: '',
      call: false,
      alert: false,
      createdAt: Date.now(),
    })
  }

  const openGroup = (original?: Order) => {
    setGroup((g) => ({ original, key: (g?.key ?? 0) + 1 }))
    setPanel('group')
  }
  function commitGroup(order: Order) {
    const original = group?.original && state!.orders.find((o) => o.uid === order.uid)
    // Un groupe déjà réclamé le reste ; sinon il attend dans sa section.
    const p = prepareCommit(order, original || undefined, original ? original.call : false)
    if (p.warning && !window.confirm(p.warning + ' Continuer ?')) return
    dispatch({ type: 'saveOrder', order: p.order })
    close()
  }
  function saveCatalog(list: SpecialDish[]) {
    setCatalog(list)
    saveSpecials(list).catch(() => window.alert('Plat spécial non enregistré pour les prochains services. Il reste sur ce groupe.'))
  }

  function saveOwnSides(list: string[]) {
    setOwnSides(list)
    saveSpecialSides(list).catch(() => window.alert('Garniture non enregistrée pour les prochains services. Elle reste sur ce plat.'))
  }

  const act: CardActions = {
    edit: (o) => (o.group ? openGroup(o) : openOrder(structuredClone(o), o)),
    custom: (o, rowIndex) => {
      setCustom({ uid: o.uid, rowIndex })
      setCustomKey((k) => k + 1)
    },
    entrees: (o) => dispatch({ type: 'entrees', uid: o.uid, now: Date.now() }),
    oven: (o) => dispatch({ type: 'oven', uid: o.uid, now: Date.now() }),
    claim: (o) => dispatch({ type: 'claim', uid: o.uid, now: Date.now() }),
    send: (o) => dispatch({ type: 'send', uid: o.uid, now: Date.now() }),
  }

  function commitOrder(order: Order, direct: boolean) {
    const original = editing?.original && state!.orders.find((o) => o.uid === order.uid)
    const p = prepareCommit(order, original || undefined, direct)
    if (p.warning && !window.confirm(p.warning + ' Continuer ?')) return
    dispatch({ type: 'saveOrder', order: p.order })
    close()
  }

  function removeOrder(o: Order) {
    const current = state!.orders.find((x) => x.uid === o.uid)
    if (!current || !window.confirm(removeMessage(current))) return
    dispatch({ type: 'removeOrder', uid: o.uid })
    close()
  }

  function reset(kind: 'demo' | 'rush') {
    const msg = {
      demo: 'Charger les bons fictifs à la place du service en cours ?',
      rush: 'Coup de feu fictif : 25 bons, 100 couverts, à la place du service en cours. Touchez « Nouveau service » ensuite pour repartir à zéro.',
    }[kind]
    // Un vrai service en cours serait perdu : le dire, et proposer de le clore d'abord.
    const real = worthKeeping(state!)
      ? ' Le service en cours (' + labelText(labelOf(state!)) + ') n’est pas clos : il sera perdu, sans entrer dans l’historique.'
      : ''
    if (!window.confirm(msg + real)) return
    // Autre service : une recherche en cours masquerait ses bons.
    setQuery('')
    setSearching(false)
    dispatch({ type: kind, now: Date.now() })
  }

  const customOrder =
    custom && (custom.uid === null ? editing?.draft : state.orders.find((o) => o.uid === custom.uid))

  const covers = sum(state.orders.map((o) => o.covers))
  const shown = query.trim() ? state.orders.filter((o) => findOrder(o, query)) : state.orders
  // Sur petit écran, l'essentiel seulement (tables, couverts) pour tenir sur une ligne.
  const meta = (
    <>
      {state.demo ? 'DÉMO · ' : ''}
      {state.orders.length} tables · {covers} couverts
      <span className="max-[559px]:hidden">
        {' · '}
        {sum(t.all) + sum(t.specials.map((x) => x.n))} plats · {sum(t.called) + sum(t.specials.map((x) => x.called))} réclamés
      </span>
    </>
  )

  return (
    <div className="mx-auto max-w-[1180px] [padding-top:env(safe-area-inset-top)] [padding-right:max(clamp(10px,2vw,26px),env(safe-area-inset-right))] [padding-bottom:calc(76px+env(safe-area-inset-bottom))] [@media(max-height:500px)]:[padding-bottom:calc(64px+env(safe-area-inset-bottom))] [padding-left:max(clamp(10px,2vw,26px),env(safe-area-inset-left))]">
      <input
        ref={kbd}
        aria-hidden
        tabIndex={-1}
        inputMode="numeric"
        className="pointer-events-none fixed top-0 left-0 h-px w-px text-base opacity-0"
      />
      {/* Bande opaque sous la barre d'état d'iOS (heure, réseau) : rien ne défile dessous. */}
      <div aria-hidden className="fixed inset-x-0 top-0 z-[3] h-[env(safe-area-inset-top)] bg-bg" />
      <header className="sticky [@media(max-height:500px)]:static top-[env(safe-area-inset-top)] z-[2] flex flex-wrap items-center gap-x-[7px] gap-y-1.5 bg-bg pt-1.5 pb-2 max-[690px]:gap-x-[5px]">
        <strong className="text-lg leading-tight tracking-[-.5px] max-[620px]:text-base">
          <span
            className={'mr-1.5 inline-block size-[9px] rounded-full ' + (wake === 'on' ? 'bg-ok' : 'bg-hot')}
            title={wake === 'on' ? 'Écran maintenu allumé' : 'Mise en veille de l’écran non bloquée'}
            data-wake={wake}
          />
          ChefSync
        </strong>
        <small id="slot" className={(state.demo ? 'max-[559px]:hidden ' : '') + 'rounded-md border border-line px-1.5 py-0.5 text-[13px] font-bold text-accent'}>
          {labelText(labelOf(state), true)}
        </small>
        <small id="meta" className="text-[13px] font-semibold text-muted">
          {meta}
        </small>
        {state.demo && (
          <span className="ml-auto rounded-md bg-[#743324] px-2 py-0.5 text-[12px] font-bold text-[#ffe8d9]" role="status" title="Touchez « Nouveau service » avant le vrai service">
            Mode démo<span className="max-[559px]:hidden"> · bons fictifs</span>
          </span>
        )}
        <div className="basis-full">
          <Tiles state={state} t={t} />
        </div>
      </header>

      {/* Actions principales en bas, sous le pouce, hors de la barre d'état (portrait et paysage). */}
      <nav
        aria-label="Actions"
        className="fixed inset-x-0 bottom-0 z-[3] border-t border-line bg-bg/95 pt-2 backdrop-blur [padding-right:max(12px,env(safe-area-inset-right))] [padding-bottom:max(10px,env(safe-area-inset-bottom))] [padding-left:max(12px,env(safe-area-inset-left))]"
      >
        {/* Toujours visible : une fenêtre bloquée doit le dire là où l'on touche. */}
        {stale && (
          <p className="mx-auto mb-2 flex max-w-[1180px] flex-wrap items-center gap-2 rounded-[9px] border border-hot bg-bg p-2.5 font-semibold text-hot" role="alert" data-stale>
            {lost
              ? 'ChefSync a été modifié dans une autre fenêtre : les dernières actions faites ici n’ont pas été enregistrées. Rechargez puis vérifiez les bons.'
              : 'ChefSync a été modifié dans une autre fenêtre. Cette fenêtre est bloquée pour ne rien écraser.'}
            <button type="button" className="btn btn-on" onClick={() => void reload()}>
              Recharger le service
            </button>
          </p>
        )}
        {searching && (
          <div className="mx-auto mb-2 flex max-w-[1180px] gap-2">
            <input
              ref={searchRef}
              id="find"
              type="text"
              className="field min-w-0 flex-1 py-2 text-base"
              placeholder="Table (12), plat, note…"
              autoComplete="off"
              enterKeyHint="search"
              value={query}
              onChange={(e) => {
                setQuery(e.target.value)
                window.scrollTo(0, 0) // résultats en haut, sous les écarts
              }}
              onKeyDown={(e) => e.key === 'Enter' && e.currentTarget.blur()}
            />
            <button
              type="button"
              className="btn shrink-0"
              onClick={() => {
                setQuery('')
                setSearching(false)
              }}
            >
              ✕ Effacer
            </button>
          </div>
        )}
        <div className="mx-auto flex max-w-[1180px] gap-2">
          <button type="button" className="btn min-h-12 px-4 [@media(max-height:500px)]:min-h-11" onClick={() => setPanel('stock')}>
            Stocks
          </button>
          <LastSent state={state} onHistory={() => setPanel('history')} />
          <button
            type="button"
            className="btn min-h-12 w-12 shrink-0 px-0 text-lg [@media(max-height:500px)]:min-h-11"
            aria-label="Rechercher un bon"
            aria-pressed={searching}
            onClick={() => {
              if (searching) {
                setSearching(false)
                setQuery('')
                searchRef.current?.blur()
              } else {
                kbd.current?.focus()
                setSearching(true)
              }
            }}
          >
            🔍
          </button>
          <button type="button" className="btn btn-on min-h-12 flex-1 text-lg whitespace-nowrap [@media(max-height:500px)]:min-h-11" onClick={newOrder}>
            ＋ Nouveau bon
          </button>
        </div>
      </nav>

      {!state.demo && !state.stockReady && (
        <p className="my-2 flex flex-wrap items-center gap-2 rounded-[9px] border border-accent p-2.5 text-accent" role="status">
          Stocks non saisis pour ce service.
          <button type="button" className="btn btn-on" onClick={() => setPanel('stock')}>
            Saisir les stocks
          </button>
        </p>
      )}
      {saveError && (
        <p className="my-2 flex flex-wrap items-center gap-2 font-semibold text-hot" role="alert">
          {saveError}
          <button type="button" className="btn" onClick={() => void retrySave()}>
            Réessayer l’enregistrement
          </button>
        </p>
      )}

      <main>
        {query.trim() && (
          <p className="my-1 text-sm font-semibold text-accent" role="status" data-found>
            {shown.length} bon{shown.length > 1 ? 's' : ''} sur {state.orders.length} pour « {query.trim()} »
          </p>
        )}
        <Groups orders={shown} now={now} act={act} onNew={() => openGroup()} />
        <Lanes orders={shown} now={now} act={act} />
        <Tables state={state} t={t} />
      </main>

      <aside className="my-2 text-[13px] text-muted">
        Att. = en attente · Récl. = réclamé · Écart = stock − total des bons en cours · Citron en quarts
      </aside>
      <footer className="mt-2 flex flex-wrap gap-1.5">
        <button type="button" className="btn" disabled={!canUndo} onClick={undo}>
          ↶ Annuler l’action
        </button>
        <button type="button" className="btn" onClick={() => reset('demo')}>
          Exemple
        </button>
        <button type="button" className="btn" onClick={() => reset('rush')}>
          Coup de feu
        </button>
        <button type="button" className="btn" onClick={() => openGroup()}>
          ＋ Groupe
        </button>
        <button type="button" className="btn" onClick={() => setPanel('stats')}>
          Services et stats
        </button>
        <button type="button" className="btn" onClick={() => setPanel('close')}>
          {worthKeeping(state) ? 'Clore le service' : 'Nouveau service'}
        </button>
        {accessExpired && !updateReady && (
          <button
            type="button"
            className="btn ml-auto border-accent text-accent"
            data-reconnect
            onClick={() =>
              window.confirm(
                'Session expirée : les mises à jour ne peuvent plus arriver. Se reconnecter maintenant (réseau nécessaire, hors service) ? Les bons et l’historique restent sur cet appareil.',
              ) && reconnect()
            }
          >
            Se reconnecter
          </button>
        )}
        {updateReady && (
          <button
            type="button"
            className="btn ml-auto border-accent text-accent"
            onClick={() => window.confirm('Installer la nouvelle version ? L’écran va se recharger. Les bons sont conservés.') && applyUpdate()}
          >
            Mise à jour disponible
          </button>
        )}
      </footer>
      <aside className="my-2 text-[13px] text-muted">
        {wake === 'on'
          ? 'Écran maintenu allumé tant que ChefSync est affichée. '
          : 'Mise en veille non bloquée sur cet appareil : régler le verrouillage automatique sur « Jamais » pendant le service. '}
        Les rappels sont visibles sur cet écran ouvert. Pas d’alarme en arrière-plan. Données enregistrées sur cet appareil.
      </aside>

      <Dialog
        open={panel === 'order' && !!editing}
        onClose={close}
        onBackdrop={() => {
          // Appui à côté : on ne perd pas sans le dire un bon déjà commencé.
          const d = editing?.draft
          const started = d && !editing.original && (sum(d.q) > 0 || d.note.trim())
          if (!started || window.confirm('Abandonner ce bon ?')) close()
        }}
        label="Bon"
      >
        {editing && (
          <OrderDialog
            key={editKey}
            editing={editing}
            setEditing={setEditing}
            orders={state.orders}
            onClose={close}
            onCommit={commitOrder}
            onRemove={removeOrder}
            onCustom={(rowIndex) => {
              setCustom({ uid: null, rowIndex })
              setCustomKey((k) => k + 1)
            }}
            onOpen={(o) => openOrder(structuredClone(o), o)}
          />
        )}
      </Dialog>
      <Dialog open={panel === 'stock'} onClose={close} label="Stocks">
        <StockDialog
          stock={state.stock}
          onClose={close}
          onSave={(stock) => {
            dispatch({ type: 'setStock', stock })
            close()
          }}
        />
      </Dialog>
      <Dialog open={panel === 'history'} onClose={close} label="Historique">
        <HistoryDialog sent={state.sent} onClose={close} />
      </Dialog>
      <Dialog open={panel === 'group' && !!group} onClose={close} onBackdrop={() => window.confirm('Fermer sans enregistrer le groupe ?') && close()} label="Groupe">
        {group && (
          <GroupDialog
            key={group.key}
            original={group.original}
            orders={state.orders}
            catalog={catalog}
            onCatalog={saveCatalog}
            ownSides={ownSides}
            onOwnSides={saveOwnSides}
            onCommit={commitGroup}
            onRemove={removeOrder}
            onClose={close}
          />
        )}
      </Dialog>
      <Dialog open={panel === 'close'} onClose={close} label="Clôture du service">
        <CloseDialog
          state={state}
          onClose={close}
          onConfirm={(next) => {
            closeService(next)
            askedStock.current = true
            setQuery('')
            setSearching(false)
            setPanel('stock')
          }}
        />
      </Dialog>
      <Dialog open={panel === 'stats'} onClose={close} label="Services et stats">
        <StatsDialog state={state} onClose={close} onSetLabel={(label) => dispatch({ type: 'setLabel', label })} />
      </Dialog>
      <Dialog open={!!custom && !!customOrder} onClose={() => setCustom(null)} label="Garniture">
        {custom && customOrder && (
          <CustomDialog
            key={customKey}
            order={customOrder}
            rowIndex={custom.rowIndex}
            live={custom.uid !== null}
            onClose={() => setCustom(null)}
            onApply={(rowIndex, many, delta) => {
              if (custom.uid !== null) {
                dispatch({ type: 'customize', uid: custom.uid, rowIndex, many, delta })
                shield()
              } else if (editing) {
                setEditing({ ...editing, draft: applyCustom(editing.draft, rowIndex, many, delta) })
              }
              setCustom(null)
            }}
          />
        )}
      </Dialog>
    </div>
  )
}
