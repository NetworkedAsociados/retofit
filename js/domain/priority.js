// Prioridad 0–100 = suma ponderada de seis factores visibles para el usuario.
import { diffDays, dow } from './dates.js';
import { onDay, overdue, unscheduled, blockers, isOpen, byId, capacityOf } from './tasks.js';
export const FACTORS = { deadline: ['Fecha límite', 25], impact: ['Impacto en objetivos', 25], importance: ['Importancia', 25], unblocks: ['Desbloquea otras', 10], time: ['Tiempo requerido', 8], energy: ['Energía necesaria', 7] };
export function priority(db, t, today, settings) {
  const f = {}, why = [];
  const due = t.due ? diffDays(today, t.due) : null;
  f.deadline = due === null ? (t.date && t.date <= today ? .35 : .1) : due <= 0 ? 1 : due <= 2 ? .85 : due <= 7 ? .55 : due <= 14 ? .3 : .15;
  if (due !== null && due <= 7) why.push(due < 0 ? 'venció' : due === 0 ? 'vence hoy' : due === 1 ? 'vence mañana' : `vence en ${due} días`);
  const g = byId(db, 'goal', t.goalId) || byId(db, 'goal', byId(db, 'project', t.projectId)?.goalId);
  f.impact = g && g.status === 'active' ? ({ 1: .5, 2: .75, 3: 1 }[t.impact] || .75) : 0;
  if (f.impact) why.push(`impulsa «${g.name}»`);
  f.importance = (t.importance - 1) / 3;
  if (t.importance === 4) why.push('es clave'); else if (t.importance === 3) why.push('es importante');
  const n = db.task.filter(x => isOpen(x) && x.deps?.includes(t.id)).length;
  f.unblocks = Math.min(1, n / 2); if (n) why.push(`desbloquea ${n === 1 ? 'otra actividad' : n + ' actividades'}`);
  const cap = Math.max(30, capacityOf(settings, today));
  f.time = t.duration <= 15 ? .8 : t.duration <= cap * .35 ? 1 : t.duration <= cap * .6 ? .5 : .1;
  f.energy = { 1: .6, 2: .8, 3: 1 }[t.energy] || .8; // lo exigente primero: es lo que se cae si se deja al final
  if (t.postponed >= 3) why.push(`aplazada ${t.postponed} veces`);
  const W = { ...Object.fromEntries(Object.entries(FACTORS).map(([k, v]) => [k, v[1]])), ...settings.prioWeights };
  const tot = Object.values(W).reduce((a, b) => a + b, 0) || 1;
  let score = Object.entries(f).reduce((s, [k, v]) => s + v * (W[k] || 0), 0) / tot * 100;
  const wait = blockers(db, t); if (wait.length) { score *= .35; why.unshift(`espera a «${wait[0].title}»`); }
  return { score: Math.round(score), factors: f, why };
}
/** Tres sugerencias para hoy: primero lo de hoy, luego atrasadas y sin fecha que sean relevantes. */
export function suggestTop(db, today, settings, n = 3) {
  const seen = new Set(), pool = [];
  const add = (key, t, bonus) => { if (seen.has(t.id)) return; seen.add(t.id); const p = priority(db, t, today, settings); pool.push({ key, task: t, ...p, score: p.score + bonus }); };
  for (const i of onDay(db, today)) if (!i.done && !['paused', 'delegated'].includes(i.status)) add(i.key, i.task, 8);
  for (const t of overdue(db, today)) add(t.id, t, 0);
  for (const t of unscheduled(db)) if (t.importance >= 3 || t.due || t.goalId) add(t.id, t, -5);
  return pool.sort((a, b) => b.score - a.score || a.task.duration - b.task.duration).slice(0, n);
}
export { dow };
