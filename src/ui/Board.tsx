import { DISHES, QUENELLE, SIDES, TILE_SHORT, TILE_SIDES } from '../domain/catalog'
import { byClaim, byGroupTime, ovenText, signed, tone, type Totals } from '../domain/calc'
import type { Order, ServiceState } from '../domain/types'
import { cx, hm, Lines, tap } from './common'

export interface CardActions {
  edit: (o: Order) => void
  custom: (o: Order, rowIndex: number | null) => void
  entrees: (o: Order) => void
  oven: (o: Order) => void
  claim: (o: Order) => void
  send: (o: Order) => void
}

/** Écarts des 6 garnitures principales : bande compacte, toujours visible en haut. */
export function Tiles({ state, t }: { state: ServiceState; t: Totals }) {
  return (
    <div className="grid grid-cols-6 gap-1 max-[420px]:gap-[3px]">
      {TILE_SIDES.map((i, k) => {
        const s = state.stock[i]
        const v = t.total[i]
        return (
          <section
            key={i}
            className="min-w-0 rounded-lg border border-line bg-panel px-1.5 py-0.5 text-center"
            data-tile={i}
            title={SIDES[i] + ' · stock ' + s + ' · dus ' + v}
          >
            <span className="block truncate text-[11px] leading-tight text-muted">{TILE_SHORT[k]}</span>
            <strong className={cx('block text-[17px] leading-tight max-[420px]:text-[15px]', 'tone-' + tone(s - v))}>{signed(s - v)}</strong>
          </section>
        )
      })}
    </div>
  )
}

/** Dernier bon envoyé, dans la barre du bas : un appui ouvre l'historique. */
export function LastSent({ state, onHistory }: { state: ServiceState; onHistory: () => void }) {
  const o = state.sent[0]
  return (
    <button type="button" id="last" className="btn min-h-12 [@media(max-height:500px)]:min-h-11 max-w-[42%] min-w-0 px-2.5 py-1 text-left leading-tight"
      aria-label={'Historique · ' + state.sent.length + ' · ' + (o ? 'dernier envoi ' + o.id + ' à ' + hm(o.sentAt) : 'Aucun bon envoyé')}
      onClick={onHistory}
    >
      <span className="block text-[11px] font-semibold whitespace-nowrap text-muted uppercase">
        Hist<span className="min-[480px]:hidden">.</span>
        <span className="max-[479px]:hidden">orique</span> · {state.sent.length}
      </span>
      <span className="block truncate text-[15px]">{o ? o.id + ' · ' + hm(o.sentAt) : 'Aucun bon envoyé'}</span>
    </button>
  )
}

function Oven({ o, now, act }: { o: Order; now: number; act: CardActions }) {
  const n = o.q[QUENELLE]
  if (!n) return null
  const box = 'mt-1 flex items-center gap-2 rounded-[9px] bg-deep px-2 py-0.5 text-sm text-[#d4e6e9] @max-[290px]:flex-wrap'
  const button = 'btn btn-on min-h-9 shrink-0 px-3 py-1 @max-[290px]:w-full'
  if (o.start !== undefined) {
    const { text, done } = ovenText(o.start, now)
    return (
      <div className={box}>
        <p className={cx('m-0 min-h-8 flex-1 py-1 leading-tight', done ? 'text-ok' : 'text-hot')} role="timer">
          {text}
        </p>
        <small className="text-[12px] text-muted">four {hm(o.start)}</small>
      </div>
    )
  }
  if (o.alert)
    return (
      <div className={box}>
        <p className="warn m-0 flex-1 px-2 py-1 leading-tight">
          Enfourner maintenant · {n} quenelle(s)
          {o.entreesAt !== undefined && <small className="block text-[12px] font-normal opacity-80">entrées {hm(o.entreesAt)}</small>}
        </p>
        <button type="button" className={button} onClick={() => tap('o:' + o.uid, () => act.oven(o))}>
          Mis au four
        </button>
      </div>
    )
  return (
    <div className={box}>
      <span className="flex-1 leading-tight">Quenelles · Surveiller les entrées</span>
      <button type="button" className={button} onClick={() => tap('o:' + o.uid, () => act.entrees(o))}>
        Entrées envoyées
      </button>
    </div>
  )
}

/** Minutes écoulées, pour « réclamé depuis ». */
const since = (t: number, now: number) => Math.max(0, Math.floor((now - t) / 60000))

export function OrderCard({ o, now, act }: { o: Order; now: number; act: CardActions }) {
  const waited = o.call && o.claimedAt !== undefined ? since(o.claimedAt, now) : null
  return (
    <article
      className={cx('@container mb-1.5 rounded-[11px] border border-line bg-panel px-2 py-1.5', o.call && 'border-l-4 border-l-hot')}
      data-order={o.id}
    >
      <div className="flex flex-wrap items-center gap-x-[7px] gap-y-0.5">
        <strong className="text-xl leading-tight">{o.id}</strong>
        {o.group && <span className="group-tag">Groupe{o.group.at ? ' · prévu ' + o.group.at : ''}</span>}
        {o.vip && <span className="vip">★ VIP</span>}
        {waited !== null && (
          <span
            className={cx('rounded-md px-1.5 py-0.5 text-[12px] font-bold', waited >= 10 ? 'bg-[#743324] text-[#ffe8d9]' : 'bg-[#3a2a24] text-claimed')}
            title={'Réclamé à ' + hm(o.claimedAt!)}
          >
            récl. {hm(o.claimedAt!)} · {waited} min
          </span>
        )}
        <small className="ml-auto text-[13px] font-semibold text-muted">
          {o.covers} couv. · {hm(o.createdAt)}
        </small>
      </div>
      <Lines order={o} mode="live" onRow={(r) => tap('o:' + o.uid, () => act.custom(o, r), 0)} />
      {o.note && <div className="memo py-1 text-sm">{o.note}</div>}
      <Oven o={o} now={now} act={act} />
      <div className="mt-1 flex items-center justify-between gap-[5px] @max-[290px]:flex-wrap">
        <button type="button" className="btn btn-mini @max-[290px]:flex-1" onClick={() => tap('o:' + o.uid, () => act.edit(o), 0)}>
          Modifier
        </button>
        <button type="button" className="btn btn-mini whitespace-nowrap @max-[290px]:flex-1" onClick={() => tap('o:' + o.uid, () => act.custom(o, null), 0)}>
          ＋ Suppl.
        </button>
        {o.call ? (
          <button type="button" className="btn btn-green min-h-10 py-1.5 min-w-[45%] @max-[290px]:min-h-11 @max-[290px]:min-w-0 @max-[290px]:basis-full" onClick={() => tap('o:' + o.uid, () => act.send(o))}>
            Envoyé
          </button>
        ) : (
          <button type="button" className="btn min-h-10 py-1.5 min-w-[45%] @max-[290px]:min-h-11 @max-[290px]:min-w-0 @max-[290px]:basis-full" onClick={() => tap('o:' + o.uid, () => act.claim(o))}>
            Réclamer
          </button>
        )}
      </div>
    </article>
  )
}

/** Groupes saisis avant le service, à part tant qu'ils ne sont pas réclamés (par heure prévue). */
export function Groups({ orders, now, act, onNew }: { orders: Order[]; now: number; act: CardActions; onNew: () => void }) {
  const groups = byGroupTime(orders.filter((o) => o.group && !o.call))
  if (!groups.length) return null
  return (
    <section className="mt-1 mb-2" data-lane="groupes" aria-label="Groupes">
      <h2 className="mt-0 mb-1 flex items-center gap-2 border-b-2 border-current py-0.5 text-[15px] font-bold text-[#cfe0ff]">
        Groupes
        <button type="button" className="btn btn-mini ml-auto py-0 text-[13px]" onClick={onNew}>
          ＋ Groupe
        </button>
        <span className="rounded-md border border-line px-2 py-px text-sm leading-tight">{groups.length}</span>
      </h2>
      <div className="grid grid-cols-2 gap-x-3 max-[559px]:block">
        {groups.map((o) => (
          <OrderCard key={o.uid} o={o} now={now} act={act} />
        ))}
      </div>
    </section>
  )
}

export function Lanes({ orders, now, act }: { orders: Order[]; now: number; act: CardActions }) {
  // Réclamés : du plus ancien au plus récent. En attente : ordre de saisie, sans les groupes (section à part).
  const lanes = [byClaim(orders.filter((o) => o.call)), orders.filter((o) => !o.call && !o.group)]
  return (
    // Écran étroit (téléphone fermé en portrait) : colonnes l'une sous l'autre, réclamés d'abord.
    <div className="mt-1 mb-4 grid grid-cols-2 gap-3 max-[620px]:gap-[7px] max-[559px]:block">
      {lanes.map((g, k) => (
        <div key={k} className="min-w-0" data-lane={k ? 'attente' : 'reclames'}>
          <h2
            className={cx(
              'mt-0 mb-1 border-b-2 border-current py-0.5 text-[15px] font-bold',
              k ? 'text-waiting' : 'text-claimed',
            )}
          >
            {k ? 'En attente' : 'Réclamés'}
            <span className="float-right rounded-md border border-line px-2 py-px text-sm leading-tight">{g.length}</span>
          </h2>
          {g.length ? g.map((o) => <OrderCard key={o.uid} o={o} now={now} act={act} />) : <aside className="text-[13px] text-muted">Aucun bon</aside>}
        </div>
      ))}
    </div>
  )
}

function Table({
  title,
  labels,
  a,
  r,
  stock,
}: {
  title: string
  labels: readonly string[]
  a: number[]
  r: number[]
  stock?: number[]
}) {
  const th = 'px-[3px] py-[7px] text-[13px] font-normal text-muted max-[500px]:text-[11px]'
  const td = 'border-t border-line px-[3px] py-[7px] font-[550] max-[500px]:text-sm'
  return (
    <section className="panel mb-3 overflow-auto max-[500px]:p-[7px]" data-table={title}>
      <h2 className="mt-1.5 mb-3 text-base font-bold">{title}</h2>
      <table className="w-full border-collapse text-right">
        <thead>
          <tr>
            <th className={cx(th, 'text-left')}>Élément</th>
            <th className={th}>Att.</th>
            <th className={th}>Récl.</th>
            <th className={th}>Total</th>
            {stock && (
              <>
                <th className={th}>Stock</th>
                <th className={th}>Écart</th>
              </>
            )}
          </tr>
        </thead>
        <tbody>
          {labels.map((n, i) => {
            const v = a[i]
            if (!v && !stock) return null
            const s = stock?.[i] ?? 0
            return (
              <tr key={n}>
                <td className={cx(td, 'max-w-[115px] text-left max-[500px]:max-w-[83px]')}>{n}</td>
                <td className={td}>{v - r[i]}</td>
                <td className={cx(td, 'text-hot')}>{r[i]}</td>
                <td className={cx(td, !stock && 'text-lg font-bold')}>
                  <b>{v}</b>
                </td>
                {stock && (
                  <>
                    <td className={td}>{s}</td>
                    <td className={cx(td, 'text-lg font-extrabold', 'tone-' + tone(s - v))}>{signed(s - v)}</td>
                  </>
                )}
              </tr>
            )
          })}
        </tbody>
      </table>
    </section>
  )
}

export function Tables({ state, t }: { state: ServiceState; t: Totals }) {
  return (
    <div className="grid grid-cols-[1.28fr_1fr] gap-2.5 max-[870px]:block">
      <div>
        <Table title="Garnitures" labels={SIDES} a={t.total} r={t.req} stock={state.stock} />
        {t.own.some((x) => x.n > 0) && (
          <Table
            title="Garnitures des plats spéciaux"
            labels={t.own.map((x) => x.name)}
            a={t.own.map((x) => x.n)}
            r={t.own.map((x) => x.called)}
          />
        )}
      </div>
      <div>
        <Table
          title="Plats à envoyer"
          labels={[...DISHES, ...t.specials.map((x) => x.name)]}
          a={[...t.all, ...t.specials.map((x) => x.n)]}
          r={[...t.called, ...t.specials.map((x) => x.called)]}
        />
      </div>
    </div>
  )
}
