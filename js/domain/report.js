import { addDays, addMonths, weekStart, weekEnd, monthStart, monthEnd, fmt, range, diffDays, dow, DAYS } from './dates.js';
import { completions, instances, isImportant } from './tasks.js';
import { active, consistency, mark } from './habits.js';
import { minutesByTask, scores, activeDays, avg, firstDay } from './score.js';
export function period(kind, d) {
  if (kind === 'week') { const a = weekStart(d); return { a, b: weekEnd(d), prev: addDays(a, -7), next: addDays(a, 7), label: `Semana del ${fmt.short(a)} al ${fmt.short(weekEnd(d))}` }; }
  if (kind === 'month') { const a = monthStart(d); return { a, b: monthEnd(d), prev: addMonths(a, -1), next: addMonths(a, 1), label: fmt.month(d) }; }
  const y = d.slice(0, 4); return { a: `${y}-01-01`, b: `${y}-12-31`, prev: `${y - 1}-01-01`, next: `${+y + 1}-01-01`, label: y };
}
export function areaOf(db, t) { return t.areaId || db.project.find(p => p.id === t.projectId)?.areaId || db.goal.find(g => g.id === t.goalId)?.areaId || null; }
export function metrics(db, a, b, today, settings) {
  const e = b > today ? today : b, done = completions(db, a, e), ses = db.session.filter(s => s.date >= a && s.date <= e), days = db.day.filter(d => d.date >= a && d.date <= e);
  const planned = instances(db, a, e).filter(i => (i.date < today || i.done) && !['paused', 'delegated'].includes(i.status));
  const hs = active(db).map(h => ({ h, ...consistency(db, h, a, e, today) })).filter(x => x.pct !== null);
  const cat = {}, seen = {}; for (const s of ses) { const t = db.task.find(t => t.id === s.taskId?.split('@')[0]); const k = t ? areaOf(db, t) : s.areaId; cat[k || ''] = (cat[k || ''] || 0) + s.minutes; if (s.taskId) seen[s.taskId.split('@')[0]] = 1; }
  let est = 0; for (const i of done) if (!seen[i.task.id]) { const k = areaOf(db, i.task) || ''; cat[k] = (cat[k] || 0) + i.duration; est += i.duration; }
  const moves = db.task.flatMap(t => (t.history || []).filter(h => { const d = (h.at || '').slice(0, 10); return d >= a && d <= e; }).map(h => ({ t, ...h })));
  const why = {}; for (const m of moves) if (m.reason) why[m.reason] = (why[m.reason] || 0) + 1; for (const d of days) for (const r of Object.values(d.reasons || {})) if (r) why[r] = (why[r] || 0) + 1;
  const pids = new Set(done.map(i => i.task.projectId).filter(Boolean));
  return {
    done: done.length, important: done.filter(i => isImportant(i.task)).length, goals: db.goal.filter(g => g.status === 'done' && g.doneDate >= a && g.doneDate <= e),
    habits: hs.length ? Math.round(avg(hs.map(x => x.pct))) : null, habitList: hs.sort((x, y) => y.pct - x.pct), habitMarks: active(db).reduce((s, h) => s + (a <= e ? range(a < h.start ? h.start : a, e).filter(d => mark(db, h, d) === 1).length : 0), 0),
    time: cat, timeTotal: Object.values(cat).reduce((x, y) => x + y, 0), estimated: est, focus: ses.reduce((s, x) => s + x.minutes, 0), interruptions: ses.reduce((s, x) => s + x.interruptions.length, 0),
    projects: [...pids].map(id => db.project.find(p => p.id === id)).filter(Boolean), moved: moves.length, obstacles: Object.entries(why).sort((x, y) => y[1] - x[1]),
    compliance: planned.length ? Math.round(planned.filter(i => i.done).length / planned.length * 100) : null,
    mood: avg(days.filter(d => d.mood).map(d => d.mood)), energy: avg(days.filter(d => d.energy).map(d => d.energy)), rating: avg(days.filter(d => d.rating).map(d => d.rating)),
    moods: days.filter(d => d.mood).sort((x, y) => x.date < y.date ? -1 : 1), active: activeDays(db, a, e).size, reviews: days.filter(d => d.endedAt).length, scores: scores(db, settings, a, e, today)
  };
}
export function report(db, kind, d, today, settings) {
  const p = period(kind, d), cur = metrics(db, p.a, p.b, today, settings), first = firstDay(db);
  let pb = addDays(p.a, -1); if (today >= p.a && today < p.b) pb = addDays(p.prev, diffDays(p.a, today)) < p.a ? addDays(p.prev, diffDays(p.a, today)) : pb; // compara tramos iguales: 3 días contra 3 días
  const prev = first && first <= pb ? metrics(db, p.prev, pb, today, settings) : null;
  return { ...p, cur, prev, tips: tips(db, cur, prev), summary: summary(p, cur, prev) };
}
function summary(p, c, v) {
  if (!c.active && !c.done) return 'Aún no hay registros en este periodo.';
  let s = `Completaste ${c.done} ${c.done === 1 ? 'actividad' : 'actividades'}${c.important ? `, ${c.important} ${c.important === 1 ? 'importante' : 'importantes'}` : ''}, con avances en ${c.active} ${c.active === 1 ? 'día' : 'días'}.`;
  if (c.habits !== null) s += ` Tus hábitos van en ${c.habits} % de constancia.`;
  if (v && v.important !== c.important) s += c.important > v.important ? ` Son ${c.important - v.important} importantes más que en el mismo tramo anterior.` : ` Son ${v.important - c.important} importantes menos que en el mismo tramo anterior.`;
  return s;
}
function tips(db, c, v) {
  const t = [];
  if (c.obstacles[0]?.[1] >= 2) t.push({ 'Falta de tiempo': 'Tu obstáculo más frecuente es la falta de tiempo: planea hasta el 80 % de tu capacidad y deja aire.', 'Falta de energía': 'La falta de energía es tu freno principal: pon lo exigente en tu mejor horario y revisa tu descanso.', 'Surgió un imprevisto': 'Los imprevistos te mueven el plan: reserva un bloque libre cada día para absorberlos.', 'Dependía de alguien': 'Muchas actividades dependen de otros: márcalas como delegadas y programa un seguimiento.', 'No estaba claro qué hacer': 'Varias actividades no estaban claras: escríbelas empezando con un verbo y un primer paso.', 'Lo evité': 'Has evitado varias actividades: empieza con una versión de diez minutos.' }[c.obstacles[0][0]] || `Obstáculo más frecuente: ${c.obstacles[0][0].toLowerCase()}.`);
  if (c.compliance !== null && c.compliance < 60) t.push(`Cumples ${c.compliance} % de lo que planeas. Planear menos y terminarlo te dará más avance que una lista larga.`);
  if (c.done >= 5 && c.important / c.done < .25) t.push('Menos de una cuarta parte de lo que completaste era importante. Protege un bloque diario para una prioridad.');
  const low = c.habitList.at(-1); if (low && low.pct < 50 && low.expected >= 4) t.push(`«${low.h.name}» fue el hábito más difícil (${low.pct} %). Reduce la meta antes de abandonarlo.`);
  if (c.focus >= 60 && c.interruptions / (c.focus / 60) > 3) t.push('Registraste más de tres interrupciones por hora de concentración. Silencia el teléfono durante esos bloques.');
  if (v?.mood && c.mood && v.mood - c.mood >= .7) t.push('Tu estado de ánimo registrado bajó respecto al periodo anterior. Vale la pena aligerar la carga y darte espacio.');
  if (!c.reviews && c.active >= 3) t.push('No cerraste ningún día. La evaluación nocturna es la que hace útiles estos informes.');
  if (!t.length && c.done >= 3) t.push('Vas bien. Mantén el mismo ritmo antes de añadir más compromisos.');
  return t.slice(0, 4);
}
export function moodByDow(db, a, b) { const g = {}; for (const d of db.day) if (d.mood && d.date >= a && d.date <= b) (g[dow(d.date)] ||= []).push(d.mood); return Object.entries(g).map(([k, l]) => ({ day: DAYS[k - 1], v: avg(l), n: l.length })); }
export { minutesByTask };
