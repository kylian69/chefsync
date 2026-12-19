// Date et créneau d'un service (midi / soir), en heure locale de l'appareil.
import type { ServiceLabel, ServiceState, Slot } from './types'

/** Avant 16 h : service du midi. */
export const EVENING_HOUR = 16

const pad = (n: number) => String(n).padStart(2, '0')

/** « AAAA-MM-JJ » local. */
export function isoDay(ms: number): string {
  const d = new Date(ms)
  return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate())
}

/** Service en cours à cette heure-là. */
export function labelAt(ms: number): ServiceLabel {
  return { date: isoDay(ms), slot: new Date(ms).getHours() < EVENING_HOUR ? 'midi' : 'soir' }
}

/** Date et créneau d'un service ; déduits de son ouverture s'ils n'ont pas été choisis. */
export function labelOf(s: Pick<ServiceState, 'date' | 'slot' | 'startedAt'>): ServiceLabel {
  return s.date && s.slot ? { date: s.date, slot: s.slot } : labelAt(s.startedAt)
}

/** Ordre chronologique : négatif si a est avant b. */
export function compareLabels(a: ServiceLabel, b: ServiceLabel): number {
  return a.date < b.date ? -1 : a.date > b.date ? 1 : (a.slot === 'midi' ? 0 : 1) - (b.slot === 'midi' ? 0 : 1)
}

function dayAfter(date: string): string {
  const [y, m, d] = date.split('-').map(Number)
  return isoDay(new Date(y, m - 1, d + 1, 12).getTime())
}

/**
 * Service proposé après `current` : le créneau suivant (midi → soir, soir → lendemain midi),
 * ou le créneau de maintenant s'il est plus tard (service clos le lendemain).
 */
export function nextLabel(current: ServiceLabel, now: number): ServiceLabel {
  const after: ServiceLabel = current.slot === 'midi' ? { date: current.date, slot: 'soir' } : { date: dayAfter(current.date), slot: 'midi' }
  const here = labelAt(now)
  return compareLabels(here, after) > 0 ? here : after
}

const SLOT_TEXT: Record<Slot, string> = { midi: 'Midi', soir: 'Soir' }

/** « Sam. 19 déc. · Soir » ; `short` : « 19/12 Soir ». */
export function labelText(l: ServiceLabel, short = false): string {
  const [y, m, d] = l.date.split('-').map(Number)
  const day = new Date(y, m - 1, d, 12)
  if (short) return pad(d) + '/' + pad(m) + ' ' + SLOT_TEXT[l.slot]
  const txt = day.toLocaleDateString('fr-FR', { weekday: 'short', day: 'numeric', month: 'short' })
  return txt.charAt(0).toUpperCase() + txt.slice(1) + ' · ' + SLOT_TEXT[l.slot]
}

/** Jour de la semaine (0 = lundi). */
export function weekday(date: string): number {
  const [y, m, d] = date.split('-').map(Number)
  return (new Date(y, m - 1, d, 12).getDay() + 6) % 7
}

export const isDate = (s: string) => /^\d{4}-\d{2}-\d{2}$/.test(s)
