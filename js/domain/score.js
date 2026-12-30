// Puntuaciones 0–100 sobre COMPORTAMIENTOS registrados en una ventana de días.
// null = todavía no hay datos suficientes (nunca se inventa un número).
import { addDays, range, diffDays } from './dates.js';
import { instances, completions, weight, load, capacityOf, isImportant, onDay } from './tasks.js';
import { active, consistency } from './habits.js';
import { goalState } from './goals.js';
const avg = l => l.length ? l.reduce((a, b) => a + b, 0) / l.length : null;
const mix = parts => { const p = parts.filter(x => x[0] !== null && x[0] !== undefined); const w = p.reduce((s, x) => s + x[1], 0); return w ? p.reduce((s, x) => s + x[0] * x[1], 0) / w : null; };
const pct = v => v === null ? null : Math.max(0, Math.min(100, Math.round(v * 100)));

export const DIMENSIONS = {
  discipline: ['Disciplina', '70 % compromisos cumplidos en su día (ponderados por importancia) + 30 % días con cierre. Reprogramar con anticipación no resta; mover lo ya vencido o una prioridad del mismo día, sí.'],
  productivity: ['Productividad', '60 % del peso planificado que completaste + 40 % de tus prioridades del día terminadas. Una tarea clave pesa como diez triviales.'],
  constancy: ['Constancia', 'Días con al menos un avance. Cinco de cada siete días ya son 100: descansar no resta.'],
  time: ['Gestión del tiempo', '50 % días planificados dentro de tu capacidad + 50 % precisión entre tiempo estimado y real en sesiones de concentración.'],
  goals: ['Cumplimiento de objetivos', 'Avance real comparado con el que correspondería a la fecha, promediado entre objetivos activos.'],
  habits: ['Desarrollo de hábitos', 'Cumplido sobre esperado en tus hábitos. Los descansos no cuentan y los avances parciales valen la mitad.'],
  balance: ['Equilibrio personal', '60 % áreas prioritarias que recibieron atención + 40 % días sin sobrecarga. Trabajar de más baja este puntaje.']
};
/** Áreas con actividad en el periodo */
export function touchedAreas(db, a, b) {
  const n = {}; const add = id => { if (id) n[id] = (n[id] || 0) + 1; };
  const G = id => db.goal.find(g => g.id === id)?.areaId, P = id => db.project.find(p => p.id === id)?.areaId;
  for (const i of completions(db, a, b)) add(i.task.areaId || P(i.task.projectId) || G(i.task.goalId));
  const H = Object.fromEntries(db.habit.map(h => [h.id, h.areaId])); for (const l of db.hlog) if (l.value && l.date >= a && l.date <= b) add(H[l.habitId]);
  for (const s of db.session) if (!s.taskId && s.date >= a && s.date <= b) add(s.areaId);
  return n;
}
export function activeDays(db, a, b) {
  const s = new Set(completions(db, a, b).map(i => i.doneDate));
  for (const l of db.hlog) if (l.value && l.date >= a && l.date <= b) s.add(l.date);
  for (const x of db.session) if (x.minutes >= 5 && x.date >= a && x.date <= b) s.add(x.date);
  for (const d of db.day) if (d.endedAt && d.date >= a && d.date <= b) s.add(d.date);
  return s;
}
export const minutesByTask = db => { const m = {}; for (const s of db.session) if (s.taskId) m[s.taskId] = (m[s.taskId] || 0) + s.minutes; return m; };
/** Tiempo trabajado ese día: sesiones medidas o, si no hubo, la duración estimada de lo completado */
export function workedOn(db, list, ses) { const has = {}; let t = 0; for (const s of ses) { t += s.minutes; if (s.taskId) has[s.taskId] = 1; } for (const i of list) if (!has[i.key] && !has[i.task.id]) t += i.duration; return t; }

export function scores(db, settings, a, b, today) {
  if (b > today) b = today;
  const first = firstDay(db); if (first && a < first) a = first; // no se penaliza el tiempo anterior a empezar
  const days = a <= b ? range(a, b) : [], n = days.length;
  const planned = instances(db, a, b).filter(i => i.date < today || i.done).filter(i => !['paused', 'delegated'].includes(i.status));
  // Compromisos que no se cumplieron en su día y luego se movieron: reprogramar lo vencido (o una prioridad del mismo día) no borra el incumplimiento.
  const topOf = Object.fromEntries(db.day.map(d => [d.date, d.top || []])); let missed = 0;
  for (const t of db.task) { if (t.repeat || !t.history?.length) continue; const seen = new Set(); for (const x of t.history) if (x.from >= a && x.from <= b && x.from !== t.date && !seen.has(x.from) && (x.late || (topOf[x.from] || []).includes(t.id)) && !(t.status === 'done' && t.doneDate <= x.from)) { seen.add(x.from); missed += weight(t); } }
  const W = planned.reduce((s, i) => s + weight(i.task), 0) + missed;
  const onTime = planned.filter(i => i.done && i.doneDate <= i.date).reduce((s, i) => s + weight(i.task), 0);
  const done = planned.filter(i => i.done).reduce((s, i) => s + weight(i.task), 0);
  const dayRec = db.day.filter(d => d.date >= a && d.date <= b), act = activeDays(db, a, b);
  const past = days.filter(d => d < today);
  const closed = act.size ? Math.min(1, dayRec.filter(d => d.endedAt).length / Math.max(1, act.size * .7)) : null;
  const tops = dayRec.filter(d => d.date < today || d.endedAt).flatMap(d => (d.top || []).map(k => { const [id, od] = k.split('@'), t = db.task.find(x => x.id === id); return !t ? null : od ? (db.occ.some(o => o.id === k && o.status === 'done') ? 1 : 0) : t.status === 'done' && t.doneDate <= addDays(d.date, 0) ? 1 : 0; })).filter(x => x !== null);
  const real = minutesByTask(db);
  const est = completions(db, a, b).filter(i => real[i.key] || real[i.task.id]).map(i => { const r = real[i.key] || real[i.task.id]; return Math.max(0, 1 - Math.abs(r - i.duration) / Math.max(r, i.duration)); });
  const perDay = {}; for (const i of instances(db, a, b)) (perDay[i.date] ||= []).push(i);
  const ses = {}; for (const s of db.session) if (s.date >= a && s.date <= b) (ses[s.date] ||= []).push(s);
  const comp = {}; for (const i of completions(db, a, b)) (comp[i.doneDate] ||= []).push(i);
  const withPlan = Object.entries(perDay).filter(([d]) => d <= today);
  const inCap = withPlan.length ? avg(withPlan.map(([d, l]) => load(l) <= capacityOf(settings, d) * 1.05 ? 1 : 0)) : null;
  const worked = days.filter(d => comp[d] || ses[d]);
  const calm = worked.length ? avg(worked.map(d => workedOn(db, comp[d] || [], ses[d] || []) <= Math.max(60, capacityOf(settings, d)) * 1.15 ? 1 : 0)) : null;
  const goals = db.goal.filter(g => g.status === 'active').map(g => goalState(db, g, today)).filter(s => s.expected !== null && s.expected >= 5).map(s => Math.min(1, s.pct / s.expected));
  const reached = db.goal.filter(g => g.status === 'done' && g.doneDate >= a && g.doneDate <= b).map(() => 1);
  const hs = active(db).map(h => consistency(db, h, a, b, today).pct).filter(x => x !== null).map(x => x / 100);
  const areas = db.area.filter(x => x.active !== false), t = touchedAreas(db, a, b), wA = areas.reduce((s, x) => s + (x.weight || 3), 0);
  const cover = areas.length && Object.keys(t).length ? Math.min(1, areas.filter(x => t[x.id]).reduce((s, x) => s + (x.weight || 3), 0) / (wA * Math.min(1, .35 + n * .05))) : null;
  const dims = {
    discipline: pct(mix([[W ? onTime / W : null, .7], [past.length ? closed : null, .3]])),
    productivity: pct(mix([[W ? done / W : null, .6], [avg(tops), .4]])),
    constancy: n >= 3 && act.size ? pct(Math.min(1, act.size / Math.max(1, n * 5 / 7))) : null,
    time: pct(mix([[inCap, .5], [avg(est), .5]])),
    goals: pct(avg([...goals, ...reached])), habits: pct(avg(hs)),
    balance: n >= 3 && cover !== null ? pct(mix([[cover, .6], [calm, .4]])) : null
  };
  const sw = settings.scoreWeights || {};
  const g = mix(Object.entries(dims).map(([k, v]) => [v, sw[k] ?? 1]));
  return { dims, total: g === null ? null : Math.round(g), from: a, to: b, n };
}
let fCache = [null, null];
export function firstDay(db) {
  if (fCache[0] === db.v && db.v !== undefined) return fCache[1];
  let m = null; const see = d => { if (d && (!m || d < m)) m = d; };
  for (const i of completions(db, '0000', '9999')) see(i.doneDate);
  for (const x of db.hlog) if (x.value) see(x.date); for (const x of db.session) see(x.date); for (const x of db.day) see(x.date);
  fCache = [db.v, m]; return m;
}
/** Progreso de hoy, ponderado: prioridades y tareas pesan según su importancia; cada hábito, como una tarea media. */
export function dayProgress(db, d, today, habitsOn = true) {
  const list = onDay(db, d).filter(i => !['paused', 'delegated'].includes(i.status)); let all = 0, done = 0;
  for (const i of list) { const w = weight(i.task); all += w; if (i.done) done += w; }
  // Una prioridad del día que se pospuso sigue contando como no hecha: aplazar lo importante no debe subir el progreso.
  const top = (db.idx ? db.idx('day', d) : db.day.find(x => x.id === d))?.top || []; let moved = 0;
  for (const id of top) { const t = db.idx ? db.idx('task', id) : db.task.find(x => x.id === id); if (t && !t.repeat && t.date !== d && t.status !== 'done' && (t.history || []).some(x => x.from === d)) { all += weight(t); moved++; } }
  let hAll = 0, hDone = 0;
  if (habitsOn) for (const h of active(db)) { const c = consistencyDay(db, h, d); if (c === null) continue; hAll++; hDone += c; all += 2; done += 2 * c; }
  return { pct: all ? Math.round(done / all * 100) : null, tasks: list.length, moved, tasksDone: list.filter(i => i.done).length, habits: hAll, habitsDone: hDone };
}
import { mark } from './habits.js';
const consistencyDay = (db, h, d) => { const m = mark(db, h, d); return h.freq === 'weekly' && m !== 1 ? null : m; };
export { avg, diffDays, isImportant };
