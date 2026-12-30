import { h, icon, sheet, toast, safe, head, empty } from '../ui.js';
import * as store from '../store.js';
import { db } from '../store.js';
import * as A from '../actions.js';
import { advise, patterns, estimateBias } from '../domain/assistant.js';
import { relief } from '../domain/plan.js';
import { nextRoom, overdue, byId } from '../domain/tasks.js';
import { report } from '../domain/report.js';
import { fmt, addDays, addMonths, monthStart } from '../domain/dates.js';
import { go, edit, reschedule, splitSheet, decide, overdueSheet } from '../common.js';
import { planSheet } from './today.js';

function reliefSheet(date) {
  const s = store.settings(), items = relief(db, date, s).map(i => ({ i, to: nextRoom(db, s, addDays(date, 1), i.duration), on: true })); let sh;
  if (!items.length) return toast('No encontré actividades que se puedan mover sin tocar tus prioridades o vencimientos.');
  sh = sheet({ title: 'Propuesta para aligerar el día', body: h('div.col', h('p.muted', 'Elegí lo de menor prioridad, sin hora fija, que no vence hoy y que no está entre tus prioridades. Nada se mueve hasta que confirmes.'), items.map(x => h('label.card.flat.tight.row', h('input', { type: 'checkbox', checked: true, onchange: e => { x.on = e.target.checked; } }), h('div.grow', h('b', x.i.task.title), h('div.small.muted', `${fmt.dur(x.i.duration)} → ${fmt.day(x.to)}`))))),
    foot: [h('button.btn', { type: 'button', onclick: () => sh.close() }, 'Dejar como está'), h('button.btn.primary', { type: 'button', onclick: safe(() => { const l = items.filter(x => x.on); for (const x of l) A.move(x.i.key, x.to, null, 'Falta de tiempo'); sh.close(); toast(`${l.length} ${l.length === 1 ? 'actividad reorganizada' : 'actividades reorganizadas'}`); }) }, 'Mover las seleccionadas')] });
}
export const run = safe((kind, p) => ({
  relief: () => reliefSheet(p.date), split: () => splitSheet(p.id), decide: () => decide(p.id), overdue: () => overdueSheet(overdue(db, A.today())), schedule: () => reschedule(p.id),
  goalDone: () => { store.put('goal', p.id, { status: 'done', doneDate: A.today() }); toast('Objetivo logrado. Bien hecho.', { kind: 'win' }); },
  newTask: () => edit('task', null, { init: { ...p, date: A.today() } }), open: () => go(`${p.type}s/${p.id}`), go: () => go(p.to),
  peak: () => { store.setSettings({ peak: p.v }); toast('Listo: lo exigente irá en ese horario al planificar.'); },
  pay: () => { const b = byId(db, 'bill', p.id); store.create('tx', { kind: b.kind, amount: b.amount || 0.01, date: A.today(), category: b.category, note: b.name, billId: b.id, billDate: p.date }); toast('Pago registrado'); },
  billFrom: () => { const t = A.today(); let due = t.slice(0, 8) + String(Math.min(28, p.day)).padStart(2, '0'); if (due < t) due = addMonths(due, 1); edit('bill', null, { init: { name: p.name, amount: p.amount, category: p.category || '', due } }); }
}[kind])());
export const adviceCard = a => h('div.advice.l' + a.level, h('div.aic', icon(a.icon, 18)), h('div.grow', h('p', a.title), h('small', a.why), h('div.row.wrap', a.actions.map(([k, label, p], n) => h('button.btn.sm' + (n ? '' : '.soft'), { type: 'button', onclick: () => run(k, p) }, label)), h('button.btn.sm.ghost', { type: 'button', title: 'Ocultar durante 7 días', onclick: safe(() => A.dismiss(a.id)) }, 'Ahora no'))));
export const adviceFor = ctx => advise({ db, today: ctx.today, nowMin: ctx.now, settings: ctx.settings });

export default function assistant(ctx) {
  const list = adviceFor(ctx), wk = report(db, 'week', ctx.today, ctx.today, ctx.settings), p = patterns(db, ctx.today), e = estimateBias(db, ctx.today);
  return h('div.col', { style: 'gap:18px' }, h('div.page-head', h('div', h('h1', 'Asistente'), h('p', 'Analiza lo que registras y te propone el siguiente paso. Tú decides siempre.')), h('button.btn.primary', { type: 'button', onclick: () => planSheet(ctx) }, icon('sparkle', 17), 'Planificar mi día')),
    h('div.grid.today', h('div.col', h('div.card', head('Recomendaciones'), list.length ? h('div.col', list.map(adviceCard)) : empty('sparkle', 'Sin recomendaciones por ahora', 'Aparecerán cuando haya algo que valga la pena revisar: sobrecarga, aplazamientos, objetivos quietos o hábitos que se enfrían.'))),
      h('div.col', h('div.card', head('Resumen de la semana'), h('p', wk.summary), wk.tips.length > 0 && h('ul.small.muted', { style: 'padding-left:18px;margin:10px 0 0' }, wk.tips.map(t => h('li', t))), h('button.linkish', { type: 'button', style: 'margin-top:10px', onclick: () => go('progress?tab=informes') }, 'Ver el informe completo')),
        h('div.card', head('Tus patrones'), h('div.col.small', h('p', p.N < 8 ? `Horario más productivo: aún no hay datos suficientes (${p.N} de 8 actividades importantes registradas).` : p.best === null ? 'Completas actividades importantes de forma pareja a lo largo del día.' : `Completas más actividades importantes ${['en las mañanas', 'en las tardes', 'en las noches'][p.best]} (${p.n[p.best]} de ${p.N}).`), h('p', e ? `Estimación de tiempo: lo real es ${Math.round(e.ratio * 100)} % de lo que estimas (mediana de ${e.n} actividades).` : 'Estimación de tiempo: usa el modo concentración en cinco actividades y te diré qué tan preciso eres.'))),
        h('div.card.flat', h('p.small.muted', icon('info', 15), ' Este asistente funciona con reglas y estadísticas calculadas en tu dispositivo. No envía tus datos a ningún servicio de inteligencia artificial ni tiene costo. Nunca cambia tus compromisos sin que lo confirmes.')))));
}
