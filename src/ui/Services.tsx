// Clôture du service, historique des services et statistiques.
import { useEffect, useMemo, useState, type ReactNode } from 'react'
import { COOKINGS, DISH_COLORS, DISHES, FIRST_TRUFFEE, SIDES, ZONES } from '../domain/catalog'
import { sum } from '../domain/calc'
import { isDate, isoDay, labelOf, labelText, nextLabel } from '../domain/label'
import { worthKeeping } from '../domain/service'
import {
  forecast,
  fromRecord,
  fromState,
  overview,
  shortages,
  summarize,
  type ServiceData,
  type Spread,
  type Summary,
} from '../domain/stats'
import type { ServiceLabel, ServiceRecord, ServiceState, Slot } from '../domain/types'
import { listRecords, removeRecord } from '../store/db'
import { cx, hm, Receipt, SPECIAL_COLOR } from './common'

// ——— Choix de la date et du créneau ———
export function LabelPicker({ value, onChange, idPrefix }: { value: ServiceLabel; onChange: (l: ServiceLabel) => void; idPrefix: string }) {
  return (
    <div className="grid grid-cols-2 gap-2">
      <input
        id={idPrefix + '-date'}
        type="date"
        aria-label="Date du service"
        className="field col-span-2 py-2"
        value={value.date}
        onChange={(e) => isDate(e.target.value) && onChange({ ...value, date: e.target.value })}
      />
      {(['midi', 'soir'] as Slot[]).map((slot) => (
        <button
          key={slot}
          type="button"
          className={cx('btn text-base', value.slot === slot && 'btn-on')}
          aria-pressed={value.slot === slot}
          onClick={() => onChange({ ...value, slot })}
        >
          {slot === 'midi' ? 'Midi' : 'Soir'}
        </button>
      ))}
    </div>
  )
}

// ——— Clôture ———
export function CloseDialog({
  state,
  onClose,
  onConfirm,
}: {
  state: ServiceState
  onClose: () => void
  onConfirm: (next: ServiceLabel) => void
}) {
  const current = labelOf(state)
  const [next, setNext] = useState(() => nextLabel(current, Date.now()))
  const keep = worthKeeping(state)
  const covers = sum(state.sent.map((o) => o.covers))
  return (
    <div data-close>
      <h2 className="m-0 text-xl font-bold">{keep ? 'Clore le service' : 'Nouveau service'}</h2>
      {keep ? (
        <>
          <p className="my-2">
            <b>{labelText(current)}</b> : {state.sent.length} bon{state.sent.length > 1 ? 's' : ''} envoyé{state.sent.length > 1 ? 's' : ''} · {covers} couverts. Il rejoint l’historique et les statistiques.
          </p>
          {state.orders.length > 0 && (
            <p className="my-2 font-semibold text-hot" role="alert">
              {state.orders.length} bon{state.orders.length > 1 ? 's' : ''} pas encore envoyé{state.orders.length > 1 ? 's' : ''} : gardé
              {state.orders.length > 1 ? 's' : ''} dans l’historique comme non envoyé{state.orders.length > 1 ? 's' : ''}, sans déduire de stock.
            </p>
          )}
          <p className="my-2 text-[13px] text-muted">Définitif : la clôture ne peut pas être annulée.</p>
        </>
      ) : (
        <p className="my-2 text-muted">
          {state.demo ? 'Les bons fictifs sont effacés, sans entrer dans l’historique.' : 'Service vide : il n’entre pas dans l’historique.'}
        </p>
      )}
      <h3 className="mt-4 mb-2 text-[17px] font-bold">Service suivant</h3>
      <LabelPicker value={next} onChange={setNext} idPrefix="next" />
      <p className="my-2 text-[13px] text-muted">Bons, stocks et dernier envoi repartent à zéro ; les stocks sont demandés ensuite.</p>
      <footer className="mt-3 flex flex-wrap justify-end gap-1.5">
        <button type="button" className="btn" onClick={onClose}>
          Annuler
        </button>
        <button type="button" className="btn btn-on" onClick={() => onConfirm(next)}>
          {keep ? 'Clore et commencer ' : 'Commencer '}
          {labelText(next, true)}
        </button>
      </footer>
    </div>
  )
}

// ——— Éléments de statistiques ———
function Tile({ label, value, sub }: { label: string; value: ReactNode; sub?: ReactNode }) {
  return (
    <div className="rounded-[11px] border border-line bg-deep px-2.5 py-2" data-stat={label}>
      <div className="text-[12px] font-semibold text-muted">{label}</div>
      <strong className="block text-[22px] leading-tight">{value}</strong>
      {sub && <div className="text-[12px] text-muted">{sub}</div>}
    </div>
  )
}

interface BarRow {
  key: string
  label: ReactNode
  value: number
  text: string
  swatch?: string
}

/** Barres horizontales, une seule couleur ; la valeur est écrite en clair (lisible sans couleur). */
function Bars({ rows, label }: { rows: BarRow[]; label: string }) {
  const max = Math.max(1, ...rows.map((r) => r.value))
  return (
    <div role="table" aria-label={label} className="grid grid-cols-[minmax(84px,auto)_1fr_auto] items-center gap-x-2 gap-y-1.5">
      {rows.map((r) => (
        <div role="row" key={r.key} className="contents">
          <span role="cell" className="flex items-center gap-1.5 text-sm">
            {r.swatch && <i aria-hidden className="inline-block size-2.5 shrink-0 rounded-[3px]" style={{ background: r.swatch }} />}
            {r.label}
          </span>
          <span aria-hidden className="h-3 rounded-r-[4px] bg-line/40">
            <span className="block h-full rounded-r-[4px] bg-accent/80" style={{ width: (r.value / max) * 100 + '%' }} />
          </span>
          <span role="cell" className="text-right text-sm font-semibold">
            {r.text}
          </span>
        </div>
      ))}
    </div>
  )
}

function Section({ title, children, hint }: { title: string; children: ReactNode; hint?: string }) {
  return (
    <section className="my-3 rounded-[13px] border border-line p-3" aria-label={title}>
      <h3 className="m-0 mb-2 text-[16px] font-bold">{title}</h3>
      {children}
      {hint && <p className="mt-2 mb-0 text-[12px] text-muted">{hint}</p>}
    </section>
  )
}

/** « 1 bon », « 3 bons ». */
const count = (n: number, word: string) => n + ' ' + word + (n > 1 ? 's' : '')
const pct = (n: number, total: number) => (total ? Math.round((n * 100) / total) + ' %' : '–')
const one = (n: number | null) => (n === null ? '–' : String(Math.round(n)))

function spreadText(s: Spread | null): string {
  if (!s) return 'Pas encore de donnée'
  return 'médiane ' + s.median + ' min · 9 bons sur 10 en ' + s.p90 + ' min ou moins · max ' + s.max + ' min'
}

function dishRows(dishes: number[], specials: { name: string; n: number }[] = []): BarRow[] {
  const total = sum(dishes) + sum(specials.map((x) => x.n))
  return dishes
    .map((n, i) => ({ n, i }))
    .filter((d) => d.n > 0)
    .map(({ n, i }) => ({
      key: String(i),
      label: i >= FIRST_TRUFFEE ? 'Truffée ' + COOKINGS[i - FIRST_TRUFFEE].toLowerCase() : DISHES[i],
      value: n,
      text: n + ' · ' + pct(n, total),
      swatch: DISH_COLORS[i] as string,
    }))
    .concat(specials.map((x) => ({ key: 's:' + x.name, label: x.name, value: x.n, text: x.n + ' · ' + pct(x.n, total), swatch: SPECIAL_COLOR })))
    .sort((a, b) => b.value - a.value)
}

function Mods({ list, modified, plates }: { list: { text: string; n: number }[]; modified?: number; plates: number }) {
  return (
    <Section title="Modifications d’assiette">
      {modified !== undefined && (
        <p className="my-1 text-sm">
          {modified} assiette{modified > 1 ? 's' : ''} modifiée{modified > 1 ? 's' : ''} sur {plates} ({pct(modified, plates)})
        </p>
      )}
      {list.length ? (
        <ol className="my-1 pl-5 text-sm">
          {list.slice(0, 5).map((m) => (
            <li key={m.text}>
              {m.text} · <b>{m.n}</b>
            </li>
          ))}
        </ol>
      ) : (
        <p className="my-1 text-sm text-muted">Aucune modification.</p>
      )}
    </Section>
  )
}

// ——— Un service ———
function ServiceStats({ s, data }: { s: Summary; data: ServiceData }) {
  const short = shortages(s)
  return (
    <div data-service-stats>
      <div className="grid grid-cols-2 gap-2 min-[480px]:grid-cols-4">
        <Tile label="Couverts" value={s.covers} sub={count(s.orders, 'bon') + ' · ' + count(s.plates, 'plat')} />
        <Tile
          label="Envois"
          value={s.first !== undefined ? hm(s.first) + '–' + hm(s.last!) : '–'}
          sub={s.first !== undefined ? Math.round((s.last! - s.first) / 60000) + ' min' : 'Aucun envoi'}
        />
        <Tile label="Coup de feu" value={s.peak ? s.peak.covers + ' couv.' : '–'} sub={s.peak ? 'en 15 min dès ' + hm(s.peak.at) : undefined} />
        <Tile label="Au passe" value={s.passe ? s.passe.median + ' min' : '–'} sub="réclamé → envoyé, médiane" />
      </div>
      {s.unsent > 0 && (
        <p className="my-2 text-sm font-semibold text-hot">
          {s.unsent} bon{s.unsent > 1 ? 's' : ''} non envoyé{s.unsent > 1 ? 's' : ''}
          {data.closedAt ? ' à la clôture' : ' en cours'}.
        </p>
      )}
      <Section title="Temps" hint="Réclamé → envoyé : temps entre la réclamation (ou la saisie en direct) et l’envoi.">
        <dl className="m-0 grid gap-1 text-sm">
          <div>
            <dt className="inline font-semibold">Réclamé → envoyé : </dt>
            <dd className="inline">{spreadText(s.passe)}</dd>
          </div>
          {s.slowest.length > 0 && (
            <div>
              <dt className="inline font-semibold">Plus longs : </dt>
              <dd className="inline">{s.slowest.map((x) => x.id + ' ' + x.minutes + ' min').join(' · ')}</dd>
            </div>
          )}
          <div>
            <dt className="inline font-semibold">Saisie → réclamé : </dt>
            <dd className="inline">{spreadText(s.wait)}</dd>
          </div>
          <div>
            <dt className="inline font-semibold">Quenelles, four → envoi : </dt>
            <dd className="inline">{spreadText(s.oven)}</dd>
          </div>
        </dl>
      </Section>
      {s.slices.length > 0 && (
        <Section title="Rythme des envois" hint="Couverts envoyés par tranche de 15 minutes.">
          <Bars
            label="Rythme des envois"
            rows={s.slices.map((x) => ({ key: String(x.at), label: hm(x.at), value: x.covers, text: x.covers + ' couv. · ' + count(x.orders, 'bon') }))}
          />
        </Section>
      )}
      <Section title="Plats envoyés">
        {s.plates ? <Bars label="Plats envoyés" rows={dishRows(s.dishes, s.specials)} /> : <p className="my-1 text-sm text-muted">Aucun plat envoyé.</p>}
      </Section>
      <Section title="Salles">
        <Bars
          label="Salles"
          rows={s.zones.map((z, i) => ({ key: String(i), label: ZONES[i], value: z.covers, text: z.covers + ' couv. · ' + count(z.orders, 'bon') }))}
        />
        {s.vip > 0 && <p className="mt-2 mb-0 text-sm">★ {s.vip} table{s.vip > 1 ? 's' : ''} VIP</p>}
        {s.groups > 0 && <p className="mt-1 mb-0 text-sm">{count(s.groups, 'groupe')} envoyé{s.groups > 1 ? 's' : ''}</p>}
      </Section>
      <Section
        title="Garnitures"
        hint={s.stockStart ? 'Départ : dernier stock saisi avant le premier envoi.' : 'Stock de départ inconnu (saisi après le premier envoi, ou service ouvert avant l’historique).'}
      >
        <table className="w-full border-collapse text-sm" data-table="Consommation" aria-label="Consommation">
          <thead>
            <tr className="text-left text-[12px] text-muted">
              <th className="py-1 font-semibold">Garniture</th>
              <th className="py-1 text-right font-semibold">Départ</th>
              <th className="py-1 text-right font-semibold">Envoyé</th>
              <th className="py-1 text-right font-semibold">Reste</th>
            </tr>
          </thead>
          <tbody>
            {SIDES.map((name, j) => (
              <tr key={j} className="border-t border-line/60">
                <td className="py-1">
                  {name}
                  {short.includes(j) && <b className="ml-1 text-hot">manque</b>}
                </td>
                <td className="py-1 text-right">{s.stockStart ? s.stockStart[j] : '–'}</td>
                <td className="py-1 text-right font-semibold">{s.used[j]}</td>
                <td className="py-1 text-right">{s.stockEnd[j]}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </Section>
      <Mods list={s.mods} modified={s.modified} plates={s.plates} />
    </div>
  )
}

// ——— Plusieurs services ———
const WEEKDAYS = ['Lun.', 'Mar.', 'Mer.', 'Jeu.', 'Ven.', 'Sam.', 'Dim.']

function Overview({ list, data, onOpen }: { list: Summary[]; data: ServiceData[]; onOpen: (id: string) => void }) {
  const o = useMemo(() => overview(list, data), [list, data])
  const [expected, setExpected] = useState(() => String(Math.round(o.avg) || ''))
  const n = Number(expected)
  const plan = Number.isFinite(n) && n > 0 ? forecast(o.used, o.covers, n) : null
  return (
    <div data-overview>
      <div className="grid grid-cols-2 gap-2 min-[480px]:grid-cols-4">
        <Tile label="Services" value={o.services} sub={count(o.orders, 'bon') + ' · ' + count(o.plates, 'plat')} />
        <Tile label="Couverts" value={o.covers} sub={'moyenne ' + one(o.avg) + ' par service'} />
        <Tile label="Midi · Soir" value={one(o.avgMidi) + ' · ' + one(o.avgSoir)} sub="couverts moyens" />
        <Tile label="Au passe" value={o.passe ? o.passe.median + ' min' : '–'} sub="réclamé → envoyé, médiane" />
      </div>
      <Section title="Services" hint="Toucher un service pour son détail.">
        <ul className="m-0 grid list-none gap-1 p-0">
          {list.map((s) => (
            <li key={s.serviceId}>
              <button
                type="button"
                className="grid w-full grid-cols-[minmax(120px,auto)_1fr_auto] items-center gap-2 rounded-lg px-1 py-1.5 text-left text-sm hover:bg-deep"
                onClick={() => onOpen(s.serviceId)}
                data-record={s.serviceId}
              >
                <span className="font-semibold">{labelText(s.label)}</span>
                <span aria-hidden className="h-3 rounded-r-[4px] bg-line/40">
                  <span className="block h-full rounded-r-[4px] bg-accent/80" style={{ width: (s.covers / Math.max(1, o.best?.covers ?? 1)) * 100 + '%' }} />
                </span>
                <span className="text-right">
                  <b>{s.covers}</b> couv. · {count(s.orders, 'bon')}{s.passe ? ' · ' + s.passe.median + ' min' : ''}
                </span>
              </button>
            </li>
          ))}
        </ul>
      </Section>
      {o.services > 1 && (
        <Section title="Couverts moyens par jour" hint="Moyenne des services de chaque jour de la semaine (midi et soir séparés si filtrés).">
          <Bars
            label="Couverts moyens par jour"
            rows={o.byWeekday
              .map((v, i) => ({ v, i }))
              .filter((d) => d.v !== null)
              .map(({ v, i }) => ({ key: String(i), label: WEEKDAYS[i], value: v!, text: one(v) + ' couv.' }))}
          />
        </Section>
      )}
      <Section title="Mise en place conseillée" hint="Garnitures consommées par les bons envoyés, ramenées aux couverts prévus, arrondies au-dessus. Sans marge de sécurité.">
        <label className="flex flex-wrap items-center gap-2 text-sm font-semibold" htmlFor="expected">
          Couverts prévus
          <input
            id="expected"
            type="number"
            inputMode="numeric"
            min={1}
            className="field w-[90px] py-2"
            value={expected}
            onChange={(e) => setExpected(e.target.value)}
          />
        </label>
        <table className="mt-2 w-full border-collapse text-sm" data-table="Prévision" aria-label="Prévision">
          <thead>
            <tr className="text-left text-[12px] text-muted">
              <th className="py-1 font-semibold">Garniture</th>
              <th className="py-1 text-right font-semibold">Pour 10 couv.</th>
              <th className="py-1 text-right font-semibold">À prévoir</th>
            </tr>
          </thead>
          <tbody>
            {SIDES.map((name, j) => (
              <tr key={j} className="border-t border-line/60">
                <td className="py-1">{name}</td>
                <td className="py-1 text-right">{o.per10[j].toFixed(1).replace('.', ',')}</td>
                <td className="py-1 text-right font-semibold">{plan ? plan[j] : '–'}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </Section>
      <Section title="Plats envoyés">
        {o.plates ? <Bars label="Plats envoyés" rows={dishRows(o.dishes, o.specials)} /> : <p className="my-1 text-sm text-muted">Aucun plat envoyé.</p>}
      </Section>
      <Mods list={o.mods} plates={o.plates} />
    </div>
  )
}

// ——— Fenêtre « Services et statistiques » ———
type Scope = { kind: 'current' } | { kind: 'history' } | { kind: 'record'; id: string }
type SlotFilter = 'all' | Slot
type Period = 30 | 0

/** Télécharge TOUT l'historique, relu dans la base au moment du clic (pas la liste affichée ni filtrée). */
async function download(): Promise<number> {
  const records = await listRecords()
  const blob = new Blob([JSON.stringify({ app: 'chefsync', exportedAt: new Date().toISOString(), services: records }, null, 1)], {
    type: 'application/json',
  })
  const a = document.createElement('a')
  a.href = URL.createObjectURL(blob)
  a.download = 'chefsync-historique-' + isoDay(Date.now()) + '.json'
  document.body.append(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(a.href), 60_000)
  return records.length
}

export function StatsDialog({
  state,
  onClose,
  onSetLabel,
}: {
  state: ServiceState
  onClose: () => void
  onSetLabel: (l: ServiceLabel) => void
}) {
  const [scope, setScope] = useState<Scope>({ kind: 'current' })
  const [records, setRecords] = useState<ServiceRecord[] | null>(null)
  const [error, setError] = useState(false)
  const [slot, setSlot] = useState<SlotFilter>('all')
  const [period, setPeriod] = useState<Period>(0)
  const [editLabel, setEditLabel] = useState(false)
  const [exported, setExported] = useState('')

  useEffect(() => {
    let live = true
    listRecords().then(
      (r) => live && setRecords(r),
      () => live && setError(true),
    )
    return () => {
      live = false
    }
  }, [])

  const filtered = useMemo(() => {
    const since = period ? Date.now() - period * 86_400_000 : 0
    return (records ?? []).filter((r) => (slot === 'all' || r.slot === slot) && r.closedAt >= since)
  }, [records, slot, period])
  const summaries = useMemo(() => filtered.map((r) => summarize(fromRecord(r))), [filtered])
  const current = fromState(state)
  const record = scope.kind === 'record' ? records?.find((r) => r.serviceId === scope.id) : undefined

  async function remove(r: ServiceRecord) {
    if (!window.confirm('Retirer ' + labelText(r) + ' de l’historique et des statistiques ? Définitif.')) return
    try {
      await removeRecord(r.serviceId)
      setRecords((list) => (list ?? []).filter((x) => x.serviceId !== r.serviceId))
      setScope({ kind: 'history' })
    } catch {
      window.alert('Suppression impossible. Réessayer plus tard.')
    }
  }

  const tab = (s: Scope, text: string) => (
    <button
      type="button"
      className={cx('btn', scope.kind === s.kind && 'btn-on')}
      aria-pressed={scope.kind === s.kind}
      onClick={() => setScope(s)}
    >
      {text}
    </button>
  )

  return (
    <div data-stats>
      <div className="sticky -top-[18px] z-[1] mb-1 flex flex-wrap items-center gap-[7px] bg-panel py-2 max-[620px]:-top-3">
        <h2 className="m-0 text-xl font-bold">Services et stats</h2>
        <button type="button" className="btn ml-auto" onClick={onClose}>
          Fermer
        </button>
        <div className="flex basis-full flex-wrap gap-1.5">
          {tab({ kind: 'current' }, 'Ce service')}
          {tab({ kind: 'history' }, 'Historique' + (records ? ' · ' + records.length : ''))}
        </div>
      </div>

      {scope.kind === 'current' && (
        <>
          <div className="my-2 flex flex-wrap items-center gap-2">
            <strong className="text-[17px]" data-current-label>
              {labelText(labelOf(state))}
            </strong>
            {state.demo && <span className="rounded-md bg-[#743324] px-2 py-0.5 text-[12px] font-bold text-[#ffe8d9]">DÉMO · non gardé</span>}
            <button type="button" className="btn ml-auto" onClick={() => setEditLabel(!editLabel)} aria-expanded={editLabel}>
              {editLabel ? 'Fermer' : 'Changer la date'}
            </button>
          </div>
          {editLabel && (
            <div className="mb-2 rounded-[11px] border border-line p-2.5">
              <LabelPicker value={labelOf(state)} onChange={onSetLabel} idPrefix="current" />
            </div>
          )}
          <ServiceStats s={summarize(current)} data={current} />
        </>
      )}

      {scope.kind === 'history' && (
        <>
          <div className="my-2 flex flex-wrap gap-1.5" role="group" aria-label="Filtres">
            {(['all', 'midi', 'soir'] as SlotFilter[]).map((v) => (
              <button key={v} type="button" className={cx('btn btn-mini', slot === v && 'btn-on')} aria-pressed={slot === v} onClick={() => setSlot(v)}>
                {v === 'all' ? 'Midi et soir' : v === 'midi' ? 'Midi' : 'Soir'}
              </button>
            ))}
            {([0, 30] as Period[]).map((v) => (
              <button key={v} type="button" className={cx('btn btn-mini', period === v && 'btn-on')} aria-pressed={period === v} onClick={() => setPeriod(v)}>
                {v ? '30 derniers jours' : 'Tout'}
              </button>
            ))}
          </div>
          {error ? (
            <p className="text-hot" role="alert">
              Lecture de l’historique impossible. Fermer et rouvrir cette fenêtre.
            </p>
          ) : !records ? (
            <p className="text-muted">Chargement…</p>
          ) : !summaries.length ? (
            <p className="text-muted" data-empty>
              {records.length ? 'Aucun service pour ce filtre.' : 'Aucun service clos pour l’instant. « Clore le service » en bas de page range le service dans l’historique.'}
            </p>
          ) : (
            <Overview list={summaries} data={filtered} onOpen={(id) => setScope({ kind: 'record', id })} />
          )}
          {records && records.length > 0 && (
            <button
              type="button"
              className="btn my-2"
              onClick={() =>
                void download().then(
                  (n) => setExported(n + ' service' + (n > 1 ? 's' : '') + ' exporté' + (n > 1 ? 's' : '') + ', midi et soir, sans filtre.'),
                  () => setExported('Export impossible : réessayer.'),
                )
              }
            >
              Exporter tout l’historique (fichier)
            </button>
          )}
          {exported && (
            <p className="my-1 text-sm text-muted" role="status" data-exported>
              {exported}
            </p>
          )}
        </>
      )}

      {scope.kind === 'record' && record && (
        <>
          <div className="my-2 flex flex-wrap items-center gap-2">
            <button type="button" className="btn" onClick={() => setScope({ kind: 'history' })}>
              ← Historique
            </button>
            <strong className="text-[17px]">{labelText(record)}</strong>
            <small className="text-muted">
              clos à {hm(record.closedAt)}
              {record.date !== isoDay(record.closedAt) && ' le ' + new Date(record.closedAt).toLocaleDateString('fr-FR')}
            </small>
          </div>
          <ServiceStats s={summarize(fromRecord(record))} data={record} />
          <details className="my-2">
            <summary className="cursor-pointer py-2 font-semibold">Bons envoyés · {record.sent.length}</summary>
            {record.sent.map((o) => (
              <article key={o.uid + o.sentAt} className="mb-2 rounded-[11px] border border-line bg-panel p-3">
                <Receipt o={o} />
              </article>
            ))}
          </details>
          <button type="button" className="btn my-2 border-hot text-hot" onClick={() => void remove(record)}>
            Retirer de l’historique
          </button>
        </>
      )}
    </div>
  )
}
