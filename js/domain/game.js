// La experiencia se calcula a partir de los registros: marcar y desmarcar no la infla, y hay un tope diario que protege el descanso.
import { addDays, weekStart, weekEnd, monthStart, monthEnd, range, dow, fmt, diffDays } from './dates.js';
import { completions, weight, onDay, load, capacityOf, overdue, isImportant } from './tasks.js';
import { active, doneOn, streaks, mark } from './habits.js';
import { activeDays, touchedAreas, firstDay } from './score.js';
export const DAILY_CAP = 120;
export function xpByDay(db) {
  const d = {}, at = k => d[k] ||= { small: 0, tasks: 0, habits: 0, focus: 0, ritual: 0 };
  for (const i of completions(db, '0000', '9999')) { const w = weight(i.task) * 4; if (i.task.importance === 1) at(i.doneDate).small += w; else at(i.doneDate).tasks += w; }
  const H = Object.fromEntries(db.habit.map(h => [h.id, h]));
  for (const l of db.hlog) { const h = H[l.habitId]; if (h && l.value) { const r = Math.min(1, l.value / (h.kind === 'binary' ? 1 : h.target)); if (r >= .5) at(l.date).habits += (r >= 1 ? 1 : .5) * (4 + 2 * h.difficulty); } }
  for (const s of db.session) at(s.date).focus += Math.min(120, s.minutes) / 5;
  for (const x of db.day) { if (x.startedAt) at(x.date).ritual += 5; if (x.endedAt) at(x.date).ritual += 10; }
  const out = {}; for (const [k, v] of Object.entries(d)) out[k] = Math.round(Math.min(DAILY_CAP, Math.min(12, v.small) + v.tasks + v.habits + Math.min(24, v.focus) + v.ritual));
  return out;
}
const NAMES = ['Primera luz', 'Alba', 'Aurora', 'Amanecer', 'Media mañana', 'Mediodía', 'Cénit'];
export function level(db) {
  const xp = Object.values(xpByDay(db)).reduce((a, b) => a + b, 0) + db.unlock.reduce((s, u) => s + (u.xp || 0), 0);
  let n = 1; const need = k => 25 * (k - 1) * (k + 2); while (need(n + 1) <= xp) n++;
  return { xp, n, name: NAMES[Math.min(NAMES.length - 1, Math.floor((n - 1) / 3))], from: need(n), to: need(n + 1), pct: Math.round((xp - need(n)) / (need(n + 1) - need(n)) * 100) };
}
const topDone = (db, d) => { const r = db.day.find(x => x.date === d); if (!r?.top?.length) return 0; return r.top.filter(k => { const [id, od] = k.split('@'); return od ? db.occ.some(o => o.id === k && o.status === 'done') : db.task.some(t => t.id === id && t.status === 'done'); }).length; };
const hash = s => [...s].reduce((h, c) => (h * 31 + c.charCodeAt(0)) >>> 0, 7);
/** Misiones deterministas: misma fecha y mismos datos → misma misión en todos los dispositivos. */
export function missions(db, today, settings) {
  const on = m => settings.modules?.[m] !== false, day = db.day.find(d => d.date === today), out = [];
  const add = (scope, id, title, why, cur, goal, xp, go) => out.push({ scope, id: `m-${scope}-${scope === 'day' ? today : scope === 'week' ? weekStart(today) : today.slice(0, 7)}-${id}`, title, why, cur: Math.min(cur, goal), goal, xp, go, done: cur >= goal });
  const n = Math.max(1, day?.top?.length || 1);
  add('day', 'top', n > 1 ? `Termina tus ${n} prioridades` : 'Elige y termina una prioridad', 'Lo importante primero, aunque el resto espere.', topDone(db, today), n, 15, 'today');
  const pool = [['close', 'Cierra tu día con una evaluación', 'Dos minutos hoy ahorran confusión mañana.', day?.endedAt ? 1 : 0, 1, 10, 'review']];
  const hs = active(db).filter(h => mark(db, h, today) !== null); if (on('habits') && hs.length) pool.push(['habits', `Cumple ${Math.min(2, hs.length)} ${hs.length > 1 ? 'hábitos' : 'hábito'}`, 'La constancia pequeña es la que se queda.', hs.filter(h => doneOn(db, h, today)).length, Math.min(2, hs.length), 10, 'habits']);
  if (on('focus')) pool.push(['focus', 'Haz una sesión de concentración', 'Basta con 20 minutos sin interrupciones.', db.session.some(s => s.date === today && s.minutes >= 20) ? 1 : 0, 1, 10, 'focus']);
  if (on('goals') && db.goal.some(g => g.status === 'active')) pool.push(['goal', 'Completa algo que acerque un objetivo', 'Una acción concreta vale más que un plan perfecto.', completions(db, today, today).some(i => i.task.goalId || db.project.find(p => p.id === i.task.projectId)?.goalId) ? 1 : 0, 1, 10, 'goals']);
  const h = hash(today); for (let k = 0; k < Math.min(2, pool.length); k++) add('day', ...pool[(h + k) % pool.length]);
  const a = weekStart(today), b = weekEnd(today), wk = db.day.filter(d => d.date >= a && d.date <= b);
  add('week', 'plan', 'Planifica cuatro días', 'No hace falta que sean seguidos.', wk.filter(d => d.startedAt).length, 4, 40, 'today');
  add('week', 'key', 'Completa tres actividades importantes', 'Cuentan las de importancia alta o clave.', completions(db, a, b).filter(i => isImportant(i.task)).length, 3, 40, 'tasks');
  if (db.area.filter(x => x.active !== false).length > 2) add('week', 'areas', 'Atiende tres áreas de tu vida', 'El equilibrio también es progreso.', Object.keys(touchedAreas(db, a, b)).length, 3, 30, 'areas');
  const ma = monthStart(today), mb = monthEnd(today);
  // Si empezaste a mitad de mes, el reto se ajusta a los días que quedaban: nunca pide algo imposible.
  const f0 = firstDay(db) || today, from = f0 > ma ? f0 : ma, avail = diffDays(from, mb) + 1, goalDays = Math.min(16, Math.max(1, Math.round(avail * .55)));
  add('month', 'days', `Reto de ${fmt.monthName(today)}: ${goalDays} ${goalDays === 1 ? 'día' : 'días'} con avances`, 'Deja margen para descansar: no pide todos los días.', activeDays(db, ma, mb).size, goalDays, Math.max(20, Math.round(150 * goalDays / 16 / 10) * 10), 'progress');
  return out;
}
const planWeek = db => { const s = [...new Set(db.day.filter(d => d.startedAt).map(d => d.date))].sort(); let best = 0; for (const d of s) best = Math.max(best, s.filter(x => x >= d && x <= addDays(d, 6)).length); return best; };
const runDays = db => { const s = activeDays(db, '0000', '9999'); let best = 0; for (const d of s) if (!s.has(addDays(d, -1))) { let n = 1; while (s.has(addDays(d, n))) n++; best = Math.max(best, n); } return best; };
export function badges(db, today) {
  const st = db.habit.map(h => streaks(db, h, today)), done = completions(db, '0000', '9999'), focus = db.session.reduce((s, x) => s + x.minutes, 0) / 60;
  const calm = db.day.filter(d => d.endedAt).filter(d => { const l = onDay(db, d.date).filter(i => i.done); return l.length >= 1; }).length;
  const B = (id, icon, title, desc, cur, goal, xp) => ({ id: `b-${id}`, icon, title, desc, cur: Math.min(Math.floor(cur), goal), goal, xp, done: cur >= goal });
  return [
    B('first', 'check', 'Primer paso', 'Completa tu primera actividad', done.length, 1, 20),
    B('plan7', 'calendar', 'Primera semana de planificación', 'Planifica 5 días dentro de una misma semana', planWeek(db), 5, 60),
    B('run7', 'flame', 'Siete días de constancia', 'Registra algún avance siete días seguidos', runDays(db), 7, 60),
    B('goal1', 'target', 'Primer objetivo alcanzado', 'Lleva un objetivo hasta su meta', db.goal.filter(g => g.status === 'done').length, 1, 100),
    B('proj1', 'folder', 'Proyecto completado', 'Cierra un proyecto', db.project.filter(p => p.status === 'done').length, 1, 80),
    B('focus10', 'timer', 'Diez horas de concentración', 'Acumula diez horas de trabajo enfocado', focus, 10, 80),
    B('back', 'refresh', 'De vuelta', 'Recupera un hábito que habías dejado', st.filter(s => s.recovered).length, 1, 80),
    B('month', 'moon', 'Un mes de progreso', 'Suma 20 días con avances en un mismo mes', Math.max(0, ...Object.values([...activeDays(db, '0000', '9999')].reduce((m, d) => { const k = d.slice(0, 7); m[k] = (m[k] || 0) + 1; return m; }, {}))), 20, 120),
    B('habit21', 'sprout', 'Raíces', 'Alcanza una racha de 21 días en un hábito', Math.max(0, ...db.habit.map((h, i) => h.freq === 'days' ? st[i].best : 0)), 21, 100),
    B('key10', 'star', 'Lo que importa', 'Completa diez actividades clave', done.filter(i => i.task.importance === 4).length, 10, 80),
    B('review14', 'book', 'Mirada honesta', 'Cierra catorce días con evaluación', db.day.filter(d => d.endedAt).length, 14, 80),
    B('wheel', 'wheel', 'Vista completa', 'Evalúa tu rueda de la vida en dos momentos distintos', db.rating.length, 2, 40),
    B('inbox', 'inbox', 'Mente despejada', 'Procesa veinte capturas', db.inbox.filter(i => i.status === 'done').length, 20, 50),
    B('split', 'split', 'Divide y avanza', 'Divide una actividad que venías aplazando', new Set(db.task.map(t => t.parentId).filter(Boolean)).size, 1, 30)
  ];
}
export function records(db, today) {
  const st = db.habit.map(h => ({ h, s: streaks(db, h, today) })).sort((a, b) => b.s.best - a.s.best)[0], ses = [...db.session].sort((a, b) => b.minutes - a.minutes)[0];
  const wk = {}; for (const i of completions(db, '0000', '9999')) if (isImportant(i.task)) { const w = weekStart(i.doneDate); wk[w] = (wk[w] || 0) + 1; } const bw = Object.entries(wk).sort((a, b) => b[1] - a[1])[0];
  return [['Días seguidos con avances', runDays(db) || null, 'días'], ['Mejor racha de hábito', st?.s.best ? st.s.best : null, st?.s.best ? `${st.s.unit === 'semana' || st.s.unit === 'semanas' ? 'semanas' : 'días'} · ${st.h.name}` : ''], ['Más actividades importantes en una semana', bw?.[1] || null, bw ? `semana del ${fmt.short(bw[0])}` : ''], ['Sesión de concentración más larga', ses ? Math.round(ses.minutes) : null, 'min']];
}
/** Desbloqueos nuevos; ids deterministas = imposible duplicarlos entre dispositivos. */
export function newUnlocks(db, today, settings) {
  const have = new Set(db.unlock.map(u => u.id));
  return [...badges(db, today).filter(b => b.done).map(b => ({ id: b.id, kind: 'badge', title: b.title, xp: b.xp, date: today })), ...missions(db, today, settings).filter(m => m.done).map(m => ({ id: m.id, kind: 'mission', title: m.title, xp: m.xp, date: today }))].filter(u => !have.has(u.id));
}
export { range, dow, load, capacityOf, overdue };
