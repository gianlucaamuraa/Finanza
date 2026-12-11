// Periodo di bilancio = da uno stipendio al successivo.
// Il periodo prende il nome del mese che "finanzia":
//  - giorno stipendio >= 15 (es. 27): lo stipendio del 27 ottobre apre il periodo "Novembre" (27 ott – 26 nov)
//  - giorno stipendio < 15 (es. 5): lo stipendio del 5 novembre apre il periodo "Novembre" (5 nov – 4 dic)
//
// Date scelte dal calendario ("ancore"): { period, date } vuol dire che il periodo `period` inizia
// esattamente il giorno `date` e i periodi successivi iniziano lo stesso giorno dei mesi seguenti.
// I periodi precedenti alla prima ancora seguono la regola del giorno fisso.

import { addMonths, daysInMonth, isDay, isMonth, monthIndex, monthOf, addDays, type Day, type Month } from "./dates";

const pad = (n: number) => String(n).padStart(2, "0");

export type PayAnchor = { period: Month; date: Day };
export type PaySchedule = { day: number; anchors: PayAnchor[] };
/** Giorno fisso del mese oppure calendario completo degli stipendi. */
export type Payday = number | PaySchedule;

const schedule = (p: Payday): PaySchedule => (typeof p === "number" ? { day: p, anchors: [] } : p);
const dayOfMonth = (d: Day) => Number(d.slice(8, 10));

/** Ancore valide e ordinate per periodo (una per periodo). */
export function cleanAnchors(raw: unknown): PayAnchor[] {
  if (!Array.isArray(raw)) return [];
  const byPeriod = new Map<Month, Day>();
  for (const a of raw) if (a && isMonth(a.period) && isDay(a.date)) byPeriod.set(a.period, a.date);
  return [...byPeriod].map(([period, date]) => ({ period, date })).sort((a, b) => monthIndex(a.period) - monthIndex(b.period));
}

/** Data dello stipendio in un mese di calendario (limitata all'ultimo giorno del mese). */
export function paydayIn(m: Month, payday: number): Day {
  return `${m}-${pad(Math.min(payday, daysInMonth(m)))}`;
}

export function periodStart(period: Month, payday: Payday): Day {
  const s = schedule(payday);
  let anchor: PayAnchor | undefined;
  for (const a of s.anchors) if (monthIndex(a.period) <= monthIndex(period)) anchor = a;
  if (anchor) {
    const k = monthIndex(period) - monthIndex(anchor.period);
    return k === 0 ? anchor.date : paydayIn(addMonths(monthOf(anchor.date), k), dayOfMonth(anchor.date));
  }
  return paydayIn(s.day >= 15 ? addMonths(period, -1) : period, s.day);
}

/** Giorno del mese in cui è previsto lo stipendio da `period` in poi. */
export function paydayDay(payday: Payday, period?: Month): number {
  const s = schedule(payday);
  const valid = period ? s.anchors.filter((a) => monthIndex(a.period) <= monthIndex(period)) : s.anchors;
  const last = valid[valid.length - 1];
  return last ? dayOfMonth(last.date) : s.day;
}

export type PeriodRange = { period: Month; start: Day; end: Day; nextPayday: Day };

export function periodRange(period: Month, payday: Payday): PeriodRange {
  const start = periodStart(period, payday);
  const nextPayday = periodStart(addMonths(period, 1), payday);
  return { period, start, end: addDays(nextPayday, -1), nextPayday };
}

/** Periodo a cui appartiene una data. */
export function periodOf(d: Day, payday: Payday): Month {
  const m = monthOf(d);
  for (let k = -3; k <= 3; k++) {
    const candidate = addMonths(m, k);
    const r = periodRange(candidate, payday);
    if (d >= r.start && d <= r.end) return candidate;
  }
  return m;
}

/** Limiti per le date scelte dal calendario nel periodo `current`. */
export const MAX_PERIOD_DAYS = 75;

/**
 * Nuovo calendario dopo aver scelto la data dell'ultimo stipendio (inizio di `current`)
 * e del prossimo (inizio del periodo successivo). Le ancore future vengono sostituite.
 */
export function withPaydays(payday: Payday, current: Month, last: Day, next: Day): PaySchedule {
  const s = schedule(payday);
  const nextPeriod = addMonths(current, 1);
  const anchors = s.anchors.filter((a) => monthIndex(a.period) < monthIndex(current));
  const base: PaySchedule = { day: s.day, anchors };
  if (periodStart(current, base) !== last) anchors.push({ period: current, date: last });
  const withLast: PaySchedule = { day: s.day, anchors: [...anchors] };
  if (periodStart(nextPeriod, withLast) !== next) anchors.push({ period: nextPeriod, date: next });
  return { day: s.day, anchors };
}

/** Errore (in italiano) se le due date non vanno bene, altrimenti null. */
export function checkPaydays(payday: Payday, current: Month, today: Day, last: Day, next: Day): string | null {
  const prevStart = periodStart(addMonths(current, -1), payday);
  if (last > today) return "L'ultimo stipendio non può essere nel futuro";
  if (last <= prevStart) return "L'ultimo stipendio deve essere dopo quello del mese precedente";
  if (next <= today) return "Il prossimo stipendio deve essere dopo oggi";
  if (next > addDays(last, MAX_PERIOD_DAYS)) return `Tra uno stipendio e l'altro possono passare al massimo ${MAX_PERIOD_DAYS} giorni`;
  return null;
}
