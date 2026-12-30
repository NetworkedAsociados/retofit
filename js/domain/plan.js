// Planificación asistida: propone, nunca aplica. Respeta capacidad, horario y energía.
import { toMin, toTime } from './dates.js';
import { onDay, freeSlots, capacityOf, load, overdue, unscheduled, blockers } from './tasks.js';
import { priority, suggestTop } from './priority.js';
const PEAK = { morning: [0, 720], afternoon: [720, 1080], evening: [1080, 1440] };
export function suggestPlan(db, date, today, settings, nowMin = 0) {
  const day = onDay(db, date).filter(i => !['paused', 'delegated'].includes(i.status)), open = day.filter(i => !i.done);
  const cap = capacityOf(settings, date), rec = db.day.find(d => d.date === date), top = new Set(rec?.top?.length ? rec.top : suggestTop(db, date, settings).map(x => x.key));
  let used = load(day);
  const cand = open.filter(i => !i.time).map(i => ({ key: i.key, task: i.task, duration: i.duration, here: true }));
  for (const t of [...overdue(db, date), ...unscheduled(db)]) if (!blockers(db, t).length) cand.push({ key: t.id, task: t, duration: t.duration, here: false });
  for (const c of cand) c.p = priority(db, c.task, date, settings).score + (top.has(c.key) ? 100 : 0) + (c.here ? 20 : 0);
  cand.sort((a, b) => b.p - a.p);
  const slots = freeSlots(day, settings, date === today ? Math.ceil((nowMin + 5) / 15) * 15 : 0).map(s => [...s]);
  const [pa, pb] = PEAK[settings.peak] || PEAK.morning, items = [], left = [];
  for (const c of cand) {
    const over = !c.here && used + c.duration > cap; if (over || (!c.here && c.p < 25 && !top.has(c.key))) { if (c.here || top.has(c.key)) left.push({ ...c, why: 'supera tu capacidad del día' }); continue; }
    const hard = c.task.energy === 3 || top.has(c.key);
    const fits = slots.map((s, i) => ({ i, s, a: hard && s[0] < pb && s[1] > pa ? Math.max(s[0], pa) : s[0] })).filter(x => x.s[1] - x.a >= c.duration || x.s[1] - x.s[0] >= c.duration).map(x => x.s[1] - x.a >= c.duration ? x : { ...x, a: x.s[0] });
    if (!fits.length) { left.push({ ...c, why: 'no hay un espacio libre suficiente' }); continue; }
    const inPeak = x => x.a >= pa && x.a < pb;
    fits.sort((x, y) => (hard ? inPeak(y) - inPeak(x) : inPeak(x) - inPeak(y)) || x.a - y.a);
    const f = fits[0], [s0, s1] = f.s, end = f.a + c.duration;
    items.push({ key: c.key, task: c.task, duration: c.duration, time: toTime(f.a), date, moved: !c.here, why: hard && inPeak(f) ? 'en tu mejor horario de energía' : c.here ? 'primer espacio libre' : 'cabe en tu capacidad' });
    if (!c.here) used += c.duration;
    const rest = [[s0, f.a], [Math.min(end + (c.duration >= 50 ? 10 : 5), s1), s1]].filter(([a, b]) => b - a >= 10); slots.splice(f.i, 1, ...rest);
  }
  return { items: items.sort((a, b) => a.time < b.time ? -1 : 1), left, cap, used };
}
/** Qué mover cuando el día no cabe: lo de menor prioridad y sin hora fija primero. */
export function relief(db, date, settings) {
  const day = onDay(db, date).filter(i => !i.done && !['paused', 'delegated'].includes(i.status)), top = new Set(db.day.find(d => d.date === date)?.top || []);
  let extra = load(onDay(db, date)) - capacityOf(settings, date); const out = [];
  for (const i of day.filter(i => !top.has(i.key) && i.task.due !== date && !i.occ).sort((a, b) => (!!a.time - !!b.time) || priority(db, a.task, date, settings).score - priority(db, b.task, date, settings).score)) { if (extra <= 0) break; out.push(i); extra -= i.duration; }
  return out;
}
/** División sugerida en bloques manejables */
export function splitParts(t) {
  const open = (t.subtasks || []).filter(s => !s.done);
  if (open.length > 1) return open.map(s => ({ title: s.text, duration: Math.max(10, Math.round(t.duration / open.length / 5) * 5) }));
  const n = Math.min(5, Math.max(2, Math.ceil(t.duration / 45))), d = Math.max(10, Math.round(t.duration / n / 5) * 5);
  return Array.from({ length: n }, (_, i) => ({ title: i === 0 ? `Empezar: ${t.title}` : i === n - 1 ? `Terminar: ${t.title}` : `${t.title} (parte ${i + 1})`, duration: d }));
}
export { toMin };
