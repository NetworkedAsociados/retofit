import { addDays, addMonths, diffDays, dow, weekStart, daysInMonth, toMin, toTime } from './dates.js';
export const CLOSED = new Set(['done', 'cancelled']);
export const isOpen = t => !CLOSED.has(t.status);
export const byId = (db, type, id) => id ? (db.idx ? db.idx(type, id) : db[type].find(x => x.id === id)) : undefined;

export function occursOn(t, d) {
  const r = t.repeat; if (!r || !t.date || d < t.date || (r.until && d > r.until)) return false;
  const n = diffDays(t.date, d), every = r.every || 1;
  if (r.f === 'day') return n % every === 0;
  if (r.f === 'week') { const days = r.days?.length ? r.days : [dow(t.date)]; return days.includes(dow(d)) && (diffDays(weekStart(t.date), weekStart(d)) / 7) % every === 0; }
  const day = +t.date.slice(8), last = daysInMonth(d);
  if (+d.slice(8) !== Math.min(day, last)) return false; // día 31 → último día del mes
  const months = (+d.slice(0, 4) - +t.date.slice(0, 4)) * 12 + (+d.slice(5, 7) - +t.date.slice(5, 7));
  return r.f === 'month' ? months % every === 0 : months % (12 * every) === 0;
}
const single = t => ({ key: t.id, task: t, date: t.date, time: t.time, duration: t.duration, status: t.status, done: t.status === 'done', doneDate: t.doneDate, doneAt: t.doneAt });
export function occurrence(db, t, d) {
  const o = byId(db, 'occ', `${t.id}@${d}`);
  const status = o?.status && o.status !== 'pending' ? o.status : t.status === 'paused' ? 'paused' : 'pending';
  return { key: `${t.id}@${d}`, task: t, date: d, time: o?.time ?? t.time, duration: o?.duration ?? t.duration, status, done: status === 'done', doneDate: o?.doneDate || null, doneAt: o?.doneAt, occ: true };
}
export function instance(db, key) {
  const [id, d] = String(key).split('@'), t = byId(db, 'task', id);
  return t ? (d ? occurrence(db, t, d) : single(t)) : null;
}
/** Actividades programadas entre dos fechas; expande repeticiones sin crear copias en la base de datos. */
export function instances(db, a, b) {
  const out = [];
  for (const t of db.task) {
    if (t.status === 'cancelled' || !t.date) continue;
    if (!t.repeat) { if (t.date >= a && t.date <= b) out.push(single(t)); continue; }
    for (let d = t.date > a ? t.date : a; d <= b; d = addDays(d, 1)) if (occursOn(t, d)) { const i = occurrence(db, t, d); if (i.status !== 'skipped') out.push(i); }
  }
  return out.sort((x, y) => x.date < y.date ? -1 : x.date > y.date ? 1 : (x.time || '99') < (y.time || '99') ? -1 : (x.time || '99') > (y.time || '99') ? 1 : y.task.importance - x.task.importance);
}
export const onDay = (db, d) => instances(db, d, d);
/** Lo realmente completado (por fecha en que se hizo, no en que estaba planeado). */
export function completions(db, a, b) {
  const out = [];
  for (const t of db.task) if (!t.repeat && t.status === 'done' && t.doneDate >= a && t.doneDate <= b) out.push(single(t));
  for (const o of db.occ) if (o.status === 'done' && o.doneDate >= a && o.doneDate <= b) { const t = byId(db, 'task', o.taskId); if (t) out.push(occurrence(db, t, o.date)); }
  return out;
}
/** Quedaron atrás y esperan una decisión. No se pasan solas a hoy. */
export const overdue = (db, today) => db.task.filter(t => !t.repeat && t.date && t.date < today && ['pending', 'doing', 'review'].includes(t.status)).sort((a, b) => b.importance - a.importance || (a.date < b.date ? -1 : 1));
export const unscheduled = db => db.task.filter(t => !t.date && ['pending', 'doing', 'review'].includes(t.status));

/** Peso de una actividad: 10 irrelevantes (9) pesan menos que 1 fundamental ligada a un objetivo (≥12). */
export const BASE = { 1: 1, 2: 2.5, 3: 5, 4: 10 };
export const weight = t => (BASE[t.importance] || 2.5) * ({ 1: .9, 2: 1, 3: 1.15 }[t.difficulty] || 1) * (t.goalId ? 1.25 : 1);
export const isImportant = t => t.importance >= 3;
export const isUrgent = (t, today) => t.urgent ?? !!(t.due && diffDays(today, t.due) <= 2);
export const quadrant = (t, today) => isImportant(t) ? (isUrgent(t, today) ? 'do' : 'plan') : (isUrgent(t, today) ? 'delegate' : 'drop');
export const capacityOf = (settings, d) => settings.capacity[dow(d) - 1] ?? 360;
export const load = list => list.filter(i => i.status !== 'paused' && i.status !== 'delegated').reduce((s, i) => s + i.duration, 0);
export function blockers(db, t) { return (t.deps || []).map(id => byId(db, 'task', id)).filter(x => x && isOpen(x)); }

/** Huecos libres del día (minutos) */
export function freeSlots(list, settings, from = 0) {
  const start = Math.max(toMin(settings.dayStart), from), end = toMin(settings.dayEnd) || 1439;
  const busy = list.filter(i => i.time).map(i => [toMin(i.time), toMin(i.time) + i.duration]).sort((a, b) => a[0] - b[0]);
  const out = []; let c = start;
  for (const [a, b] of busy) { if (a > c) out.push([c, Math.min(a, end)]); c = Math.max(c, b); }
  if (c < end) out.push([c, end]);
  return out.filter(([a, b]) => b - a >= 5);
}
/** Próximo día con capacidad para esta duración */
export function nextRoom(db, settings, from, minutes) {
  for (let i = 0; i < 21; i++) { const d = addDays(from, i), cap = capacityOf(settings, d); if (cap > 0 && load(onDay(db, d).filter(x => !x.done)) + minutes <= cap) return d; }
  return addDays(from, 1);
}
/** Coloca bloques que se solapan en columnas */
export function layout(list) {
  const items = list.filter(i => i.time).map(i => ({ i, a: toMin(i.time), b: toMin(i.time) + Math.max(i.duration, 20) })).sort((x, y) => x.a - y.a || y.b - x.b);
  let group = [], end = -1; const out = [];
  const flush = () => { const cols = []; for (const x of group) { let c = cols.findIndex(e => e <= x.a); if (c < 0) c = cols.push(0) - 1; cols[c] = x.b; x.c = c; } for (const x of group) out.push({ ...x, n: cols.length }); group = []; };
  for (const x of items) { if (x.a >= end && group.length) flush(); group.push(x); end = Math.max(group.length === 1 ? 0 : end, x.b); }
  if (group.length) flush();
  return out;
}
export { toTime, addMonths };
