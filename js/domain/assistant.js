// Asistente por reglas. Cada consejo trae `why` (los datos que lo sustentan) y acciones que el usuario confirma.
// Para sumar IA en el futuro: registerProvider({ id, advise(ctx) → Consejo[] | Promise }). El contrato no cambia.
import { addDays, diffDays, DAYS, toMin, fmt, monthStart } from './dates.js';
import { onDay, load, capacityOf, overdue, completions, isImportant, isOpen, instances } from './tasks.js';
import { active, consistency, weakDays, streaks } from './habits.js';
import { goalState, projectState } from './goals.js';
import { relief } from './plan.js';
import { minutesByTask, touchedAreas } from './score.js';
import { month, upcoming, recurring } from './finance.js';
const PART = m => m < 720 ? 0 : m < 1080 ? 1 : 2, PARTS = ['en las mañanas', 'en las tardes', 'en las noches'];

export function patterns(db, today) { // horas en que realmente se completa lo importante
  const n = [0, 0, 0]; let N = 0;
  for (const i of completions(db, addDays(today, -28), today)) if (isImportant(i.task) && i.doneAt) { const d = new Date(i.doneAt); n[PART(d.getHours() * 60 + d.getMinutes())]++; N++; }
  if (N < 8) return { N, n, best: null };
  const k = n.indexOf(Math.max(...n)); return { N, n, best: n[k] / N >= .5 ? k : null };
}
export function estimateBias(db, today) {
  const real = minutesByTask(db), l = completions(db, addDays(today, -60), today).filter(i => !i.occ && real[i.task.id] >= 5);
  if (l.length < 5) return null; const r = l.map(i => real[i.task.id] / i.duration).sort((a, b) => a - b); return { n: l.length, ratio: r[r.length >> 1] };
}
function rules({ db, today, nowMin, settings }) {
  const out = [], on = m => settings.modules?.[m] !== false;
  const add = (id, level, icon, title, why, actions = []) => out.push({ id, level, icon, title, why, actions });
  const day = onDay(db, today), used = load(day), cap = capacityOf(settings, today);
  if (used > cap && day.some(i => !i.done)) { const r = relief(db, today, settings); add(`over-${today}`, 3, 'scale', `Tu agenda supera las horas disponibles${r.length ? `. Te recomiendo reorganizar ${r.length === 1 ? 'una actividad' : r.length + ' actividades'}` : ''}.`, `Planeaste ${fmt.dur(used)} y tu capacidad de hoy es ${fmt.dur(cap)}.`, r.length ? [['relief', 'Ver propuesta', { date: today }]] : [['go', 'Ajustar capacidad', { to: 'settings' }]]); }
  for (const t of db.task.filter(t => isOpen(t) && !t.repeat && t.postponed >= 3).sort((a, b) => b.postponed - a.postponed).slice(0, 2)) add(`post-${t.id}-${t.postponed}`, 3, 'split', `Has aplazado «${t.title}» ${t.postponed} veces. ¿Quieres dividirla en partes más pequeñas?`, reasonText(t), [['split', 'Dividir', { id: t.id }], ['decide', 'Decidir otra cosa', { id: t.id }]]);
  const od = overdue(db, today); if (od.length) add(`od-${today}`, 2, 'clock', `${od.length === 1 ? 'Una actividad quedó atrás' : `${od.length} actividades quedaron atrás`} y ${od.length === 1 ? 'espera' : 'esperan'} tu decisión.`, 'No las pasé a hoy automáticamente para no llenar tu día sin preguntarte.', [['overdue', 'Decidir ahora', {}]]);
  if (on('goals')) for (const g of db.goal.filter(g => g.status === 'active')) {
    const s = goalState(db, g, today), idle = diffDays(s.last || (g.createdAt || today).slice(0, 10), today);
    if (s.pct >= 100 && s.hasMetric) add(`reach-${g.id}`, 3, 'target', `Alcanzaste la meta de «${g.name}».`, 'El indicador llegó al valor que te propusiste.', [['goalDone', 'Marcar como logrado', { id: g.id }]]);
    else if (idle >= 14) add(`stale-${g.id}-${Math.floor(idle / 7)}`, 2, 'target', `Llevas ${Math.floor(idle / 7)} semanas sin realizar actividades relacionadas con «${g.name}».`, s.next ? `Su próxima acción es «${s.next.text}».` : 'No tiene una próxima acción definida.', s.next?.task ? [['schedule', 'Programarla', { id: s.next.task.id }]] : [['newTask', 'Definir una acción', { goalId: g.id }]]);
    else if (!s.next && !s.children.length && !db.habit.some(h => h.goalId === g.id && !h.archived)) add(`next-${g.id}`, 1, 'target', `«${g.name}» no tiene próxima acción.`, 'Los objetivos con una acción concreta y con fecha son los que se mueven.', [['newTask', 'Definir una acción', { goalId: g.id }]]);
    else if (s.pace === 'risk') add(`risk-${g.id}-${today.slice(0, 7)}`, 1, 'target', `«${g.name}» va por debajo del ritmo previsto.`, `Lleva ${s.pct} % y a esta fecha correspondería cerca de ${s.expected} %. Puedes sumar acciones o ajustar la meta.`, [['open', 'Revisar', { type: 'goal', id: g.id }]]);
  }
  if (on('projects')) for (const p of db.project) { const s = projectState(db, p, today); const a = s.alerts.find(x => x[0] !== 'info'); if (a) add(`proj-${p.id}-${a[1].replace(/[^a-z]/gi, '').slice(0, 14)}`, a[0] === 'bad' ? 2 : 1, 'folder', `Proyecto «${p.name}»: ${a[1].toLowerCase()}.`, s.next ? `Siguiente paso: «${s.next.text}».` : 'Define el siguiente paso o ponlo en pausa sin culpa.', s.next?.task ? [['schedule', 'Programar el paso', { id: s.next.task.id }], ['open', 'Abrir', { type: 'project', id: p.id }]] : [['newTask', 'Definir siguiente paso', { projectId: p.id }], ['open', 'Abrir', { type: 'project', id: p.id }]]); }
  if (on('habits')) for (const h of active(db)) {
    const c = consistency(db, h, addDays(today, -21), today, today), w = weakDays(db, h, today)[0], s = streaks(db, h, today);
    if (w) add(`weak-${h.id}-${w.dow}`, 1, 'repeat', `«${h.name}» se te dificulta los ${DAYS[w.dow - 1].toLowerCase()}${w.dow < 6 ? '' : 's'}.`, `Ese día falla el ${w.rate} % de las veces en las últimas ocho semanas. Puedes cambiar la hora o convertirlo en día de descanso.`, [['open', 'Ajustar hábito', { type: 'habit', id: h.id }]]);
    else if (c.expected >= 6 && c.pct < 45) add(`low-${h.id}-${today.slice(0, 7)}`, 1, 'repeat', `«${h.name}» tiene baja constancia: ${c.pct} %.`, h.kind === 'quant' ? `Prueba una meta más corta (por ejemplo ${Math.max(1, Math.round(h.target / 2))} ${h.unit}) y súbela cuando sea estable.` : 'Prueba con menos días por semana y auméntalos cuando sea estable.', [['open', 'Ajustar hábito', { type: 'habit', id: h.id }]]);
    if (s.frozen && s.cur >= 3) add(`save-${h.id}-${today}`, 1, 'flame', `Tu racha de «${h.name}» sigue viva.`, `Fallaste una vez, y una sola no la rompe. Hoy puedes continuar desde ${s.cur} ${s.unit}.`, [['go', 'Ver hábitos', { to: 'habits' }]]);
  }
  const p = patterns(db, today); if (p.best !== null) { const key = ['morning', 'afternoon', 'evening'][p.best]; add(`peak-${p.best}-${today.slice(0, 7)}`, 1, 'chart', `Durante las últimas semanas has completado más actividades importantes ${PARTS[p.best]}.`, `${p.n[p.best]} de ${p.N} en los últimos 28 días.`, settings.peak !== key ? [['peak', 'Usarlo al planificar', { v: key }]] : []); }
  const e = estimateBias(db, today); if (e && (e.ratio >= 1.3 || e.ratio <= .65)) add(`est-${today.slice(0, 7)}`, 1, 'timer', e.ratio > 1 ? `Tus actividades suelen tomar ${Math.round((e.ratio - 1) * 100)} % más de lo que estimas.` : 'Tus actividades suelen tomar bastante menos de lo que estimas.', `Mediana de ${e.n} actividades medidas con el temporizador. Ajustar la duración hará tu plan más realista.`);
  if (on('focus')) { const s = db.session.filter(s => s.date === today).sort((a, b) => a.time < b.time ? 1 : -1); let run = 0, edge = nowMin; for (const x of s) { const st = toMin(x.time), en = st + x.minutes; if (edge - en > 12) break; run += x.minutes; edge = st; } if (run >= 90) add(`rest-${today}-${Math.floor(run / 90)}`, 3, 'cup', 'Llevas un buen rato concentrado. Haz una pausa de 10 a 15 minutos.', `Sumas ${fmt.dur(run)} casi continuos.`); }
  const big = instances(db, today, addDays(today, 7)).find(i => !i.done && i.duration >= 120 && !i.task.subtasks?.length && !i.task.repeat); if (big) add(`big-${big.task.id}`, 1, 'split', `«${big.task.title}» es grande: ${fmt.dur(big.duration)}.`, 'Las actividades de más de dos horas se empiezan más fácil divididas en partes.', [['split', 'Dividir', { id: big.task.id }]]);
  const inb = db.inbox.filter(i => i.status === 'open'), old = inb.filter(i => (i.createdAt || '').slice(0, 10) < addDays(today, -7)); if (inb.length >= 8 || old.length) add(`inbox-${Math.floor(diffDays('2024-01-01', today) / 3)}`, 1, 'inbox', `Tienes ${inb.length} ${inb.length === 1 ? 'captura' : 'capturas'} por procesar.`, old.length ? `${old.length === 1 ? 'Una lleva' : old.length + ' llevan'} más de una semana esperando.` : 'Convertirlas o descartarlas libera la mente.', [['go', 'Procesar', { to: 'inbox' }]]);
  const first = [...db.day].map(d => d.date).sort()[0];
  if (first && diffDays(first, today) >= 14) { const t = touchedAreas(db, addDays(today, -14), today), a = db.area.filter(a => a.active !== false && a.weight >= 4 && !t[a.id])[0]; if (a) add(`area-${a.id}-${today.slice(0, 7)}`, 1, 'wheel', `«${a.name}» es prioritaria para ti y no ha tenido actividad en dos semanas.`, 'Una sola acción pequeña esta semana basta para retomarla.', [['newTask', 'Agregar una acción', { areaId: a.id }]]); }
  if (on('finance')) {
    for (const b of upcoming(db, today, 3).filter(x => x.bill.kind === 'expense').slice(0, 3)) add(`bill-${b.bill.id}-${b.date}`, b.date <= today ? 3 : 2, 'wallet', `${b.date < today ? 'Venció' : 'Vence'} ${fmt.rel(b.date, today)}: ${b.bill.name}.`, 'Es un pago programado sin registrar.', [['pay', 'Registrar pago', { id: b.bill.id, date: b.date }]]);
    for (const b of month(db, today).budgets) if (b.amount && b.spent >= b.amount * .9) add(`bud-${b.id}-${monthStart(today)}-${b.spent > b.amount}`, 2, 'wallet', b.spent > b.amount ? `Superaste el presupuesto de ${b.category}.` : `Estás cerca del límite de ${b.category}.`, `Llevas ${Math.round(b.spent / b.amount * 100)} % del presupuesto de este mes.`, [['go', 'Ver finanzas', { to: 'finance' }]]);
    const r = recurring(db, today)[0]; if (r) add(`rec-${r.name.toLowerCase().replace(/[^\w]/g, '').slice(0, 30)}`, 1, 'repeat', `«${r.name}» parece un gasto recurrente.`, 'Aparece en al menos tres meses con valores similares.', [['billFrom', 'Programarlo', r]]);
  }
  return out;
}
const reasonText = t => { const c = {}; for (const h of t.history || []) if (h.reason) c[h.reason] = (c[h.reason] || 0) + 1; const r = Object.entries(c).sort((a, b) => b[1] - a[1])[0]; return r ? `El motivo que más registraste fue «${r[0].toLowerCase()}».` : 'Suele ocurrir cuando el primer paso no está claro o es demasiado grande.'; };
const providers = [{ id: 'reglas', advise: rules }];
export const registerProvider = p => { providers.push(p); };
export function advise(ctx) {
  const hide = new Set(ctx.db.dismiss.filter(d => d.until > ctx.today).map(d => d.id));
  return providers.flatMap(p => { try { const r = p.advise(ctx); return Array.isArray(r) ? r : []; } catch (e) { console.error('Asistente', p.id, e); return []; } }).filter(a => !hide.has(a.id)).sort((a, b) => b.level - a.level);
}
