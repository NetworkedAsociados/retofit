// Operaciones de negocio sobre el almacén. Las vistas solo llaman a estas funciones.
import * as store from './store.js';
import { db } from './store.js';
import { addDays, now, toTime } from './domain/dates.js';
import { instance, nextRoom, byId } from './domain/tasks.js';
import { samePlan, snapshot } from './domain/fisico.js';
import { logOf } from './domain/habits.js';
import { toast } from './ui.js';

export const clock = () => now(store.settings().timezone);
export const today = () => clock().date;
const stamp = () => new Date().toISOString();
export const dayRec = d => db.idx('day', d) || { date: d, top: [], reasons: {} };
export const setDay = (d, patch) => store.put('day', d, { date: d, ...patch });

export function setDone(key, done) {
  const i = instance(db, key); if (!i) return;
  const patch = done ? { status: 'done', doneAt: stamp(), doneDate: today() } : { status: 'pending', doneAt: null, doneDate: null };
  if (i.occ) store.put('occ', i.key, { taskId: i.task.id, date: i.date, ...patch });
  else store.put('task', i.task.id, done && i.task.subtasks.length ? { ...patch, subtasks: i.task.subtasks.map(s => ({ ...s, done: true })) } : patch);
}
/** Reprograma. Aplazar (mover a más tarde algo de hoy o atrasado) cuenta para detectar tareas que se evitan. */
export function move(key, date, time, reason) {
  const i = instance(db, key); if (!i) return;
  if (i.occ) {
    if (date === i.date) return store.put('occ', i.key, { taskId: i.task.id, date: i.date, time: time ?? null });
    store.put('occ', i.key, { taskId: i.task.id, date: i.date, status: 'skipped' }); // se mueve solo esta vez
    const { id, repeat, history, postponed, createdAt, ...rest } = i.task;
    return store.create('task', { ...rest, date, time: time === undefined ? i.time : time, parentId: null, subtasks: [], files: [] });
  }
  const t = i.task, patch = { date, time: time === undefined ? t.time : time };
  if (date && t.date && date > t.date && t.date <= today()) { patch.postponed = (t.postponed || 0) + 1; patch.history = [...(t.history || []).slice(-50), { from: t.date, to: date, reason: reason || '', at: stamp(), late: t.date < today() }]; }
  store.put('task', t.id, patch);
}
export const skip = key => { const i = instance(db, key); if (i?.occ) store.put('occ', i.key, { taskId: i.task.id, date: i.date, status: 'skipped' }); };
export function duplicate(id) { const t = byId(db, 'task', id); if (!t) return; const { id: _, history, postponed, doneAt, doneDate, createdAt, files, ...rest } = t; return store.create('task', { ...rest, title: `${t.title} (copia)`, status: 'pending', subtasks: t.subtasks.map(s => ({ ...s, id: store.uid().slice(0, 8), done: false })) }); }
export function removeWithUndo(type, id, label = 'Eliminado') { store.remove(type, id); toast(label, { action: ['Deshacer', () => store.restore(type, id)] }); }
/** Divide: la original se cierra y nacen partes que heredan objetivo, proyecto y área, repartidas en días con espacio. */
export function split(id, parts) {
  const t = byId(db, 'task', id); if (!t || parts.length < 2) return;
  let d = t.date && t.date >= today() ? t.date : today(); const s = store.settings();
  parts.forEach((p, k) => {
    d = nextRoom(db, s, d, p.duration);
    store.create('task', { title: p.title, duration: p.duration, date: d, time: k === 0 && t.date === d ? t.time : null, areaId: t.areaId, projectId: t.projectId, goalId: t.goalId, importance: t.importance, energy: t.energy, impact: t.impact, difficulty: Math.max(1, t.difficulty - 1), due: t.due, parentId: t.id, contribution: k === parts.length - 1 ? t.contribution : null });
  });
  store.put('task', t.id, { status: 'cancelled' });
}
export function delegate(id, to, followUp) {
  const t = byId(db, 'task', id); if (!t) return; store.put('task', id, { status: 'delegated', delegatedTo: to });
  if (followUp) store.create('task', { title: `Seguimiento: ${t.title}${to ? ` (${to})` : ''}`, date: followUp, duration: 10, importance: t.importance, areaId: t.areaId, projectId: t.projectId, goalId: t.goalId });
}
export function applyPlan(items) { for (const i of items) move(i.key, i.date, i.time); }
export function logHabit(h, date, value, rest = false) { store.put('hlog', `${h.id}@${date}`, { habitId: h.id, date, value: Math.max(0, value), rest }); if (h.reto && (value > 0 || db.idx('fday', date))) touchDay(date); }
/** Guarda el día del reto junto con el plan vigente. Un día que ya pasó conserva el plan con el que se registró. */
export function touchDay(date, patch = {}) {
  const rec = db.idx('fday', date), old = date < today() && rec;
  if (old && !Object.keys(patch).length) return rec;
  return store.put('fday', date, { date, ...(old ? {} : { plan: snapshot(db, date), imp: false, pct: null }), ...patch });
}
/** Mantiene al día la copia del plan de hoy, venga el cambio de donde venga (Hábitos, otra pantalla u otro dispositivo). Se llama con cada cambio. */
let lastPlan = '';
export function planChanged() {
  const i = store.info(); if (i.status === 'syncing' || !i.firstSync) return; // a medio recibir, el plan estaría incompleto
  const d = today(), rec = db.idx('fday', d), plan = snapshot(db, d);
  if (rec ? !rec.imp && !samePlan(rec.plan, plan) : plan.hab.some(x => logOf(db, x, d)?.value > 0)) {
    const k = d + JSON.stringify(plan); if (k === lastPlan) return; lastPlan = k; // si el servidor no lo acepta, no se insiste sin parar
    touchDay(d);
  }
}
export function saveSession(s) { const c = clock(); return store.create('session', { date: c.date, time: toTime(Math.max(0, c.min - Math.round(s.minutes))), ...s, minutes: Math.round(s.minutes * 10) / 10 }); }
export const dismiss = (id, days = 7) => store.put('dismiss', id, { until: addDays(today(), days) });
export const tomorrow = () => addDays(today(), 1);
