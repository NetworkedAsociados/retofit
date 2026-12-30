// El progreso se DERIVA de los registros (nunca se guarda sumado): deshacer una actividad corrige el objetivo solo.
import { diffDays, addDays } from './dates.js';
import { completions, isOpen, weight, onDay } from './tasks.js';
import { logOf } from './habits.js';
const taskGoal = (db, t) => t.goalId || db.project.find(p => p.id === t.projectId)?.goalId;

export function contributions(db, g) {
  const out = [];
  for (const m of db.measure) if (m.goalId === g.id) out.push({ date: m.date, value: m.delta, label: m.note || 'Registro manual', id: m.id });
  for (const i of completions(db, '0000', '9999')) if (i.task.goalId === g.id && i.task.contribution) out.push({ date: i.doneDate, value: i.task.contribution, label: i.task.title });
  const hs = new Map(db.habit.filter(h => h.feeds && h.goalId === g.id).map(h => [h.id, h]));
  if (hs.size) for (const l of db.hlog) if (hs.has(l.habitId) && l.value) out.push({ date: l.date, value: l.value, label: hs.get(l.habitId).name });
  for (const t of db.tx) if (t.goalId === g.id && t.kind === 'saving') out.push({ date: t.date, value: t.amount, label: t.note || 'Ahorro' });
  return out;
}
export function goalState(db, g, today, seen = new Set()) {
  if (seen.has(g.id)) return { pct: 0, children: [], projects: [], tasks: [] };
  seen = new Set(seen).add(g.id);
  const children = db.goal.filter(c => c.parentId === g.id && c.status !== 'dropped'), projects = db.project.filter(p => p.goalId === g.id);
  const tasks = db.task.filter(t => t.goalId === g.id && t.status !== 'cancelled');
  const kids = children.map(c => ({ g: c, s: goalState(db, c, today, seen) }));
  const contrib = contributions(db, g), hasMetric = g.target !== null && g.target !== undefined;
  let current = null, pct = 0, basis;
  if (hasMetric) {
    const init = g.initial || 0;
    current = init + contrib.reduce((s, c) => s + c.value, 0);
    for (const k of kids) if (k.g.rollup && k.s.hasMetric && k.g.unit.trim().toLowerCase() === g.unit.trim().toLowerCase()) current += k.s.current - (k.g.initial || 0);
    pct = g.target === init ? (current >= g.target ? 100 : 0) : (current - init) / (g.target - init) * 100; // sirve también para metas que bajan (peso, deuda)
    basis = 'indicador';
  } else {
    let done = 0, all = 0; const add = (w, p) => { all += w; done += w * p; };
    for (const t of tasks) if (!t.repeat) add(weight(t), t.status === 'done' ? 1 : 0);
    for (const m of g.milestones || []) add(5, m.done ? 1 : 0);
    for (const p of projects) add(12, projectState(db, p, today).pct / 100);
    for (const k of kids) add(12, k.s.pct / 100);
    pct = all ? done / all * 100 : g.status === 'done' ? 100 : 0; basis = all ? 'actividades, hitos y proyectos' : null;
  }
  if (g.status === 'done' && !hasMetric) pct = 100;
  pct = Math.max(0, Math.min(100, Math.round(pct)));
  let expected = null;
  if (g.start && g.end && g.end > g.start) expected = Math.max(0, Math.min(100, Math.round(diffDays(g.start, today) / diffDays(g.start, g.end) * 100)));
  const pace = g.status !== 'active' || expected === null ? null : pct >= 100 ? 'done' : today > g.end ? 'late' : pct >= expected - 10 ? 'ok' : pct >= expected - 30 ? 'slow' : 'risk';
  const dates = contrib.map(c => c.date);
  for (const i of completions(db, '0000', '9999')) if (taskGoal(db, i.task) === g.id) dates.push(i.doneDate);
  const hab = new Set(db.habit.filter(h => h.goalId === g.id).map(h => h.id));
  if (hab.size) for (const l of db.hlog) if (hab.has(l.habitId) && l.value) dates.push(l.date);
  for (const k of kids) if (k.s.last) dates.push(k.s.last);
  const last = dates.sort().at(-1) || null;
  const next = nextAction(db, g, tasks, projects);
  return { pct, current, hasMetric, expected, pace, last, next, basis, children, projects, tasks, contrib };
}
function nextAction(db, g, tasks, projects) {
  const ids = new Set(projects.map(p => p.id));
  const all = [...tasks, ...db.task.filter(t => ids.has(t.projectId) && !tasks.includes(t))].filter(t => isOpen(t) && t.status !== 'paused');
  const t = all.sort((a, b) => (a.date || '9999') < (b.date || '9999') ? -1 : 1)[0];
  return t ? { task: t, text: t.title } : g.nextAction ? { text: g.nextAction } : null;
}
export const PACE = { ok: ['A buen ritmo', 'good'], slow: ['Algo por debajo', 'warn'], risk: ['Necesita atención', 'bad'], late: ['Fuera de plazo', 'bad'], done: ['Meta alcanzada', 'good'] };

export function projectState(db, p, today) {
  const tasks = db.task.filter(t => t.projectId === p.id && t.status !== 'cancelled');
  let done = 0, all = 0;
  for (const t of tasks) { const w = Math.max(15, t.duration); all += w; const s = t.subtasks || []; done += t.status === 'done' ? w : s.length ? w * s.filter(x => x.done).length / s.length : 0; }
  for (const m of p.milestones || []) { all += 60; if (m.done) done += 60; }
  const pct = p.status === 'done' ? 100 : all ? Math.round(done / all * 100) : 0;
  const open = tasks.filter(t => isOpen(t) && t.status !== 'paused').sort((a, b) => (a.date || '9999') < (b.date || '9999') ? -1 : 1);
  const last = [...completions(db, '0000', '9999').filter(i => i.task.projectId === p.id).map(i => i.doneDate), ...db.session.filter(s => tasks.some(t => t.id === s.taskId)).map(s => s.date), (p.createdAt || today).slice(0, 10)].sort().at(-1);
  const live = ['pending', 'doing', 'review'].includes(p.status);
  const waits = (p.deps || []).map(id => db.project.find(x => x.id === id)).filter(x => x && x.status !== 'done');
  const alerts = [];
  if (live && p.due && p.due < today) alerts.push(['bad', `Atrasado ${diffDays(p.due, today)} días`]);
  if (live && diffDays(last, today) >= 14) alerts.push(['warn', `Sin avances hace ${diffDays(last, today)} días`]);
  if (live && !open.length && !p.nextAction) alerts.push(['warn', 'Sin próxima acción']);
  if (live && waits.length) alerts.push(['info', `Espera a «${waits[0].name}»`]);
  const spent = null;
  return { pct, tasks, open, next: open[0] ? { task: open[0], text: open[0].title } : p.nextAction ? { text: p.nextAction } : null, last, alerts, waits, live, spent };
}
/** Objetivos que tocan lo que ocurre un día concreto */
export function goalsOfDay(db, d) {
  const ids = new Map();
  for (const i of onDay(db, d)) { const g = taskGoal(db, i.task); if (g) { const e = ids.get(g) || { n: 0, done: 0 }; e.n++; if (i.done) e.done++; ids.set(g, e); } }
  for (const h of db.habit) if (!h.archived && h.goalId) { const e = ids.get(h.goalId) || { n: 0, done: 0 }; e.n++; if (logOf(db, h, d)?.value) e.done++; ids.set(h.goalId, e); }
  return [...ids].map(([id, e]) => ({ g: db.goal.find(x => x.id === id), ...e })).filter(x => x.g && x.g.status === 'active');
}
export { addDays, taskGoal };
