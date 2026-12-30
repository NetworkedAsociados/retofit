// Cierre del día: primero lo que la app ya sabe; después, solo lo que nada más tú puedes contestar.
import { h, icon, chips, head, safe, toast, field, empty } from '../ui.js';
import * as store from '../store.js';
import { db } from '../store.js';
import * as A from '../actions.js';
import { fmt, addDays } from '../domain/dates.js';
import { onDay, completions, weight, nextRoom, instance } from '../domain/tasks.js';
import { dayProgress } from '../domain/score.js';
import { xpByDay } from '../domain/game.js';
import { REASONS, IMPORTANCE } from '../domain/schema.js';
import { taskRow, decide, on, go } from '../common.js';
import { todays, habitRow } from './habits.js';
import { openDay } from './agenda.js';

let date = null;
const MOOD = ['Muy mal', 'Mal', 'Normal', 'Bien', 'Muy bien'], ENERGY = ['Agotado', 'Bajo', 'Medio', 'Bueno', 'Alto'], EMO = ['Tranquilidad', 'Alegría', 'Gratitud', 'Orgullo', 'Motivación', 'Cansancio', 'Ansiedad', 'Frustración', 'Tristeza', 'Enojo'];
export default function review(ctx) {
  const t = ctx.today; date ||= t; if (date > t) date = t; const d = date, day = A.dayRec(d), s = ctx.settings;
  const save = safe(patch => A.setDay(d, patch));
  const list = onDay(db, d).filter(i => !['paused', 'delegated', 'skipped'].includes(i.status)), done = completions(db, d, d).sort((a, b) => weight(b.task) - weight(a.task)), open = list.filter(i => !i.done), prog = dayProgress(db, d, t, on('habits'));
  const top = (day.top || []).map(k => instance(db, k)).filter(Boolean), foc = db.session.filter(x => x.date === d).reduce((a, x) => a + x.minutes, 0), xp = xpByDay(db)[d] || 0;
  const gl = {}; for (const i of done) { const g = db.idx('goal', i.task.goalId) || db.idx('goal', db.idx('project', i.task.projectId)?.goalId); if (g) (gl[g.id] ||= { g, n: 0, sum: 0 }).n++, gl[g.id].sum += i.task.contribution || 0; }
  for (const hb of db.habit) if (hb.goalId && db.idx('hlog', `${hb.id}@${d}`)?.value) { const g = db.idx('goal', hb.goalId); if (g) { (gl[g.id] ||= { g, n: 0, sum: 0 }).n++; if (hb.feeds) gl[g.id].sum += db.idx('hlog', `${hb.id}@${d}`).value; } }
  const closer = Object.values(gl), txt = (k, label, ph, rows = 2) => field(label, h('textarea', { rows, maxlength: 2000, value: day[k] || '', placeholder: ph, data: { fk: k }, onchange: e => save({ [k]: e.target.value }) }));
  const scale = (k, labels, lab) => h('div.field', h('span.lbl', lab), chips(labels.map((l, i) => [i + 1, l]), day[k], v => save({ [k]: v }), { clear: true, label: lab }));
  const hs = on('habits') ? todays(d) : [];
  return h('div.col', { style: 'gap:16px;max-width:860px' }, h('div.page-head', h('div', h('h1', d === t ? 'Cerrar el día' : 'Evaluación del día'), h('p', fmt.long(d).replace(/^./, c => c.toUpperCase()), day.endedAt ? ' · día cerrado' : '')), h('div.row', h('button.icon-btn', { type: 'button', 'aria-label': 'Día anterior', onclick: () => { date = addDays(d, -1); ctx.render(); } }, icon('left')), d !== t && h('button.btn.sm', { type: 'button', onclick: () => { date = t; ctx.render(); } }, 'Hoy'), h('button.icon-btn', { type: 'button', 'aria-label': 'Día siguiente', disabled: d >= t, onclick: () => { date = addDays(d, 1); ctx.render(); } }, icon('right')))),
    h('section.card', head('Lo que quedó registrado'), h('div.stats', h('div.stat', h('b', prog.pct === null ? '—' : prog.pct + ' %'), h('span', 'Progreso ponderado')), h('div.stat', h('b', `${done.length}`), h('span', done.length === 1 ? 'Actividad completada' : 'Actividades completadas')), top.length > 0 && h('div.stat', h('b', `${top.filter(i => i.done).length}/${top.length}`), h('span', 'Prioridades')), prog.habits > 0 && h('div.stat', h('b', `${Math.floor(prog.habitsDone)}/${prog.habits}`), h('span', 'Hábitos')), on('focus') && h('div.stat', h('b', fmt.dur(foc)), h('span', 'Concentración')), on('game') && h('div.stat', h('b', `+${xp}`), h('span', 'XP'))),
      done.length > 0 && h('div', { style: 'margin-top:12px' }, h('span.lbl', '¿Qué lograste?'), h('ul', { style: 'margin:6px 0 0;padding-left:20px' }, done.slice(0, 12).map(i => h('li', i.task.title, i.task.importance >= 3 && h('span.tag.acc', { style: 'margin-left:6px' }, IMPORTANCE[i.task.importance]))))),
      closer.length > 0 && h('div', { style: 'margin-top:12px' }, h('span.lbl', '¿Qué te acercó a tus objetivos?'), closer.map(c => h('p.small', icon('target', 14), ' ', h('a', { href: '#/goals/' + c.g.id }, c.g.name), `: ${c.n} ${c.n === 1 ? 'acción' : 'acciones'}${c.sum ? ` (+${c.sum.toLocaleString('es-CO')} ${c.g.unit})` : ''}`))),
      !done.length && !prog.habitsDone && h('p.muted.small', { style: 'margin-top:10px' }, 'No hay nada marcado como hecho este día. Si hiciste algo que no estaba en la lista, anótalo abajo: también cuenta.')),
    open.length > 0 && h('section.card', head('Quedó pendiente', h('span.tag', open.length)), h('p.small.muted', { style: 'margin:-6px 0 8px' }, '¿Por qué? Un toque basta; con eso el asistente aprende qué te frena. Luego decide qué hacer: nada se pasa solo a mañana.'), open.map(i => h('div', { style: 'padding:8px 0;border-bottom:1px solid var(--line)' }, taskRow(i, { compact: true }), h('div', { style: 'margin:2px 0 8px 35px' }, chips(REASONS, day.reasons?.[i.key] || null, v => save({ reasons: { ...(day.reasons || {}), [i.key]: v || '' } }), { clear: true, label: 'Motivo' })),
      h('div.row.wrap', { style: 'margin-left:35px' }, (() => { const to = nextRoom(db, s, addDays(d, 1) > t ? addDays(d, 1) : t, i.duration); return h('button.btn.sm.soft', { type: 'button', onclick: safe(() => { A.move(i.key, to, i.occ ? i.time : null, day.reasons?.[i.key] || ''); toast(`Pasa a ${fmt.rel(to, t)}`); }) }, `Pasar a ${fmt.rel(to, t)} (hay espacio)`); })(), h('button.btn.sm', { type: 'button', onclick: () => decide(i.key) }, 'Otra decisión'))))),
    hs.some(hb => !db.idx('hlog', `${hb.id}@${d}`)?.value) && h('section.card', head('Hábitos sin registrar'), hs.filter(hb => !db.idx('hlog', `${hb.id}@${d}`)?.value).map(hb => habitRow(hb, d))),
    h('section.card.form', head('Tu mirada'), done.length > 1 && field('¿Qué actividad generó mayor impacto?', h('select', { value: day.impact || '', onchange: e => save({ impact: e.target.value }) }, h('option', { value: '' }, 'Elegir…'), [...new Set([...done.map(i => i.task.title), day.impact].filter(Boolean))].map(x => h('option', { value: x }, x)))),
      txt('achieved', done.length ? '¿Lograste algo más que no estaba en la lista?' : '¿Qué lograste hoy?', 'Opcional'), txt('learned', '¿Qué aprendiste?', 'Opcional'), txt('improve', '¿Qué puedes mejorar mañana?', 'Una sola cosa concreta funciona mejor que una lista'), txt('grateful', '¿Qué agradeces hoy?', 'Opcional')),
    h('section.card.form', head('Cómo estuviste'), scale('mood', MOOD, 'Estado emocional'), scale('energy', ENERGY, 'Nivel de energía'), h('div.field', h('span.lbl', 'Emociones presentes'), chips(EMO, day.emotions || [], v => save({ emotions: v }), { multi: true, label: 'Emociones' })),
      h('div.field', h('span.lbl', '¿Qué calificación le das a tu día?'), chips(Array.from({ length: 10 }, (_, i) => [i + 1, String(i + 1)]), day.rating, v => save({ rating: v }), { clear: true, label: 'Calificación' })), txt('notes', 'Diario: pensamientos y notas personales', 'Este espacio es tuyo', 4), h('p.tiny', icon('lock', 13), ' Es un registro personal para que veas tus propios patrones. No es una evaluación psicológica ni un diagnóstico.')),
    h('div.row.wrap', day.endedAt ? [h('span.tag.good', icon('check', 14), 'Día cerrado'), h('button.btn.primary', { type: 'button', onclick: () => { openDay(addDays(t, 1)); go('agenda'); } }, 'Preparar mañana'), h('button.btn.ghost', { type: 'button', onclick: () => save({ endedAt: null }) }, 'Reabrir')] : h('button.btn.primary.lg', { type: 'button', onclick: safe(() => { A.setDay(d, { endedAt: new Date().toISOString() }); toast(open.length ? 'Día cerrado. Lo pendiente espera tu decisión, sin culpa.' : 'Día cerrado. Buen trabajo; ahora descansa.'); scrollTo(0, 0); }) }, icon('moon', 18), 'Cerrar el día')));
}
export { store, empty };
