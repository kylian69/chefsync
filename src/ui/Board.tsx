import { DISHES, QUENELLE, SIDES, TILE_SIDES } from '../domain/catalog'
import { ovenText, signed, tone, type Totals } from '../domain/calc'
import type { Order, ServiceState } from '../domain/types'
import { cx, Lines, Receipt, tap } from './common'

export interface CardActions {
  edit: (o: Order) => void
  custom: (o: Order, rowIndex: number | null) => void
  entrees: (o: Order) => void
  oven: (o: Order) => void
  claim: (o: Order) => void
  send: (o: Order) => void
}

export function Tiles({ state, t }: { state: ServiceState; t: Totals }) {
  return (
    <div className="mb-3 grid grid-cols-6 gap-[7px] max-[870px]:grid-cols-3">
      {TILE_SIDES.map((i) => {
        const s = state.stock[i]
        const v = t.total[i]
        return (
          <section key={i} className="panel p-2.5 max-[870px]:p-[7px]" data-tile={i}>
            <b className="text-sm max-[870px]:text-[13px]">{SIDES[i]}</b>
            <strong
              className={cx(
                'block text-[26px] tracking-[-1px] max-[870px]:text-[21px]',
                'tone-' + tone(s - v),
              )}
            >
              {signed(s - v)}
            </strong>
            <small className="block text-xs text-muted max-[500px]:text-[11px]">
              Stock {s} · Dus {v}
            </small>
          </section>
        )
      })}
    </div>
  )
}

export function LastSent({ state, onHistory }: { state: ServiceState; onHistory: () => void }) {
  const o = state.sent[0]
  return (
    <div className="my-2.5 rounded-xl border border-[#3c5559] bg-[#162024] px-3 py-2" id="last">
      <div className="flex flex-wrap items-center gap-[7px]">
        <b className="text-[13px] tracking-[1px] text-[#a6c1c6] uppercase">Dernier envoi</b>
        <button type="button" className="btn ml-auto" onClick={onHistory}>
          Historique · {state.sent.length}
        </button>
      </div>
      {o ? <Receipt o={o} /> : <small className="text-[13px] text-muted">Aucun bon envoyé pour ce service</small>}
    </div>
  )
}

function Oven({ o, now, act }: { o: Order; now: number; act: CardActions }) {
  const n = o.q[QUENELLE]
  if (!n) return null
  let body
  if (o.start !== undefined) {
    const { text, done } = ovenText(o.start, now)
    body = (
      <p className={cx('m-0', done ? 'text-ok' : 'text-hot')} role="timer">
        {text}
      </p>
    )
  } else if (o.alert) {
    body = (
      <>
        <p className="warn m-0">Enfourner maintenant · {n} quenelle(s)</p>
        <button type="button" className="btn btn-on mt-[7px] max-[620px]:w-full" onClick={() => tap('o:' + o.uid, () => act.oven(o))}>
          Mis au four
        </button>
      </>
    )
  } else {
    body = (
      <>
        Quenelles · Surveiller les entrées
        <br />
        <button type="button" className="btn btn-on mt-[7px] max-[620px]:w-full" onClick={() => tap('o:' + o.uid, () => act.entrees(o))}>
          Entrées envoyées
        </button>
      </>
    )
  }
  return <div className="my-2.5 rounded-[9px] bg-deep p-2.5 text-[#d4e6e9] max-[620px]:p-1.5 max-[620px]:text-sm">{body}</div>
}

export function OrderCard({ o, now, act }: { o: Order; now: number; act: CardActions }) {
  return (
    <article
      className={cx(
        'mb-2 rounded-[11px] border border-line bg-panel p-3.5 max-[620px]:p-2',
        o.call && 'border-l-4 border-l-hot',
      )}
      data-order={o.id}
    >
      <div className="flex flex-wrap items-center gap-[7px]">
        <strong className="text-[25px] max-[620px]:text-xl">{o.id}</strong>
        {o.vip && <span className="vip">★ VIP</span>}
        <small className="ml-auto text-[13px] font-semibold text-muted">{o.covers} couv.</small>
      </div>
      <Lines order={o} mode="live" onRow={(r) => tap('o:' + o.uid, () => act.custom(o, r), 0)} />
      {o.note && <div className="memo">{o.note}</div>}
      <Oven o={o} now={now} act={act} />
      <div className="mt-2 flex items-center justify-between gap-[5px] max-[620px]:flex-wrap">
        <button type="button" className="btn btn-mini max-[620px]:flex-1" onClick={() => tap('o:' + o.uid, () => act.edit(o), 0)}>
          Modifier
        </button>
        <button type="button" className="btn btn-mini whitespace-nowrap max-[620px]:flex-1" onClick={() => tap('o:' + o.uid, () => act.custom(o, null), 0)}>
          ＋ Suppl.
        </button>
        {o.call ? (
          <button type="button" className="btn btn-green min-w-[45%] max-[620px]:min-w-0 max-[620px]:basis-full max-[620px]:min-h-12" onClick={() => tap('o:' + o.uid, () => act.send(o))}>
            Envoyé
          </button>
        ) : (
          <button type="button" className="btn min-w-[45%] max-[620px]:min-w-0 max-[620px]:basis-full max-[620px]:min-h-12" onClick={() => tap('o:' + o.uid, () => act.claim(o))}>
            Réclamer
          </button>
        )}
      </div>
    </article>
  )
}

export function Lanes({ orders, now, act }: { orders: Order[]; now: number; act: CardActions }) {
  const lanes = [orders.filter((o) => o.call), orders.filter((o) => !o.call)]
  return (
    <div className="mt-1.5 mb-4 grid grid-cols-2 gap-4 max-[620px]:gap-[7px] max-[359px]:block">
      {lanes.map((g, k) => (
        <div key={k} className="min-w-0" data-lane={k ? 'attente' : 'reclames'}>
          <h2
            className={cx(
              'mt-0 mb-2.5 border-b-2 border-current py-2 text-[17px] font-bold max-[620px]:text-[15px]',
              k ? 'text-waiting' : 'text-claimed',
            )}
          >
            {k ? 'En attente' : 'Réclamés'}
            <span className="float-right rounded-md border border-line px-2 py-[3px] text-sm leading-tight">{g.length}</span>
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
      </div>
      <div>
        <Table title="Plats à envoyer" labels={DISHES} a={t.all} r={t.called} />
      </div>
    </div>
  )
}
