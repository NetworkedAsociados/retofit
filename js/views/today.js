import { h, icon, sheet, toast, safe, head, empty, bar, dayRing, field, tip } from '../ui.js';
import * as store from '../store.js';
import { db } from '../store.js';
import * as A from '../actions.js';
import { toMin, fmt, addDays, diffDays } from '../domain/dates.js';
import { onDay, overdue, instance, load, capacityOf, byId } from '../domain/tasks.js';
import { suggestTop } from '../domain/priority.js';
import { suggestPlan } from '../domain/plan.js';
import { dayProgress } from '../domain/score.js';
import { goalsOfDay, goalState } from '../domain/goals.js';
import { xpByDay, level } from '../domain/game.js';
import { upcoming } from '../domain/finance.js';
import { parseQuick } from '../domain/parse.js';
import { taskRow, overdueSheet, go, on, edit } from '../common.js';
import { habitRow, todays } from './habits.js';
import { todayCard } from './fisico.js';
import { adviceCard, adviceFor } from './assistant.js';

const live = i => i && !['paused', 'delegated', 'skipped'].includes(i.status);
const tops = (t) => (A.dayRec(t).top || []).map(k => instance(db, k)).filter(i => i && i.task.status !== 'cancelled');
function setTop(t, keys) { for (const k of keys) { const i = instance(db, k); if (i && !i.occ && i.date !== t) A.move(k, t, i.date ? null : undefined); } A.setDay(t, { top: keys.slice(0, 3) }); }

/** Planificación asistida del día: prioridades + bloques propuestos. Nada se aplica sin confirmar. */
export function planSheet(ctx) {
  const t = ctx.today, s = ctx.settings, od = overdue(db, t), cur = tops(t).filter(i => !i.done).map(i => i.key), sug = suggestTop(db, t, s, 6);
  const cand = [...cur.map(k => ({ key: k, task: instance(db, k).task, why: [] })), ...sug.filter(x => !cur.includes(x.key))]; let chosen = cand.slice(0, 3).map(c => c.key), intention = A.dayRec(t).intention || '', sh;
  const plan = suggestPlan(db, t, t, s, ctx.now), pick = new Set(plan.items.map(i => i.key)), topBox = h('div.col', { style: 'gap:6px' });
  const drawTop = () => topBox.replaceChildren(...(cand.length ? cand.map(c => { const onn = chosen.includes(c.key); return h('label.card.flat.tight.row', h('input', { type: 'checkbox', checked: onn, disabled: !onn && chosen.length >= 3, onchange: e => { chosen = e.target.checked ? [...chosen, c.key] : chosen.filter(k => k !== c.key); drawTop(); } }), h('div.grow', h('b', c.task.title), c.why?.length > 0 && h('div.small.muted', c.why.slice(0, 3).join(' · ')))); }) : [h('p.muted', 'Aún no hay actividades. Cierra esta ventana y añade lo que tienes que hacer hoy; luego vuelve a planificar.')]));
  drawTop();
  sh = sheet({ title: 'Planificar mi día', wide: true, body: h('div.form', od.length > 0 && h('div.banner', icon('clock', 18), h('span.grow', `${od.length === 1 ? 'Una actividad quedó atrás' : od.length + ' actividades quedaron atrás'}. Decide primero qué hacer con ${od.length === 1 ? 'ella' : 'ellas'}.`), h('button.btn.sm', { type: 'button', onclick: () => { sh.close(); overdueSheet(od); } }, 'Decidir')),
    h('div', h('h3', '1 · Tus tres prioridades'), h('p.small.muted', { style: 'margin:2px 0 8px' }, 'Sugeridas según vencimiento, impacto en tus objetivos, importancia, lo que desbloquean, tiempo y energía. Cambia las que quieras.'), topBox),
    h('div', h('h3', '2 · Bloques de tiempo propuestos'), h('p.small.muted', { style: 'margin:2px 0 8px' }, `Capacidad de hoy: ${fmt.dur(plan.cap)}. Lo exigente va en tu mejor horario (${{ morning: 'mañana', afternoon: 'tarde', evening: 'noche' }[s.peak]}).`),
      plan.items.length ? h('div.col', { style: 'gap:6px' }, plan.items.map(i => h('label.card.flat.tight.row', h('input', { type: 'checkbox', checked: true, onchange: e => { e.target.checked ? pick.add(i.key) : pick.delete(i.key); } }), h('span.num', { style: 'width:74px' }, fmt.time(i.time)), h('div.grow', h('b', i.task.title), h('div.small.muted', `${fmt.dur(i.duration)} · ${i.why}${i.moved ? ' · se trae a hoy' : ''}`))))) : h('p.muted.small', 'No hay nada sin hora que proponer.'),
      plan.left.length > 0 && h('p.small', { style: 'margin-top:8px;color:var(--warn)' }, `No ${plan.left.length === 1 ? 'cabe' : 'caben'} hoy: ${plan.left.slice(0, 4).map(l => `«${l.task.title}» (${l.why})`).join(', ')}.`)),
    field('3 · Tu intención para hoy (opcional)', h('input', { type: 'text', maxlength: 300, value: intention, placeholder: 'Ej: Avanzar sin prisa en lo importante', oninput: e => { intention = e.target.value; } }))),
    foot: [h('button.btn', { type: 'button', onclick: () => sh.close() }, 'Cancelar'), h('button.btn.primary', { type: 'button', onclick: safe(() => { A.applyPlan(plan.items.filter(i => pick.has(i.key))); setTop(t, chosen); A.setDay(t, { intention: intention.trim(), startedAt: A.dayRec(t).startedAt || new Date().toISOString() }); sh.close(); toast('Día planificado. A por lo primero.'); }) }, 'Empezar mi día')] });
}
function pickTop(t, s, slot) {
  const cur = tops(t).map(i => i.key), sug = suggestTop(db, t, s, 12).filter(x => !cur.includes(x.key)); let sh;
  sh = sheet({ title: 'Elegir prioridad', body: sug.length ? h('div.col', { style: 'gap:6px' }, sug.map(x => h('button.card.flat.tight', { type: 'button', style: 'text-align:left', onclick: safe(() => { const k = [...cur]; k[Math.min(slot, k.length)] = x.key; setTop(t, k); sh.close(); }) }, h('b', x.task.title), h('div.small.muted', [x.task.date && x.task.date !== t ? fmt.rel(x.task.date, t) : !x.task.date ? 'sin fecha' : null, ...x.why].filter(Boolean).slice(0, 3).join(' · '))))) : empty('check', 'No hay más actividades abiertas', 'Crea una actividad y vuelve a elegir.') });
}
export default function today(ctx) {
  const { today: t, now, settings: s } = ctx, day = A.dayRec(t), list = onDay(db, t).filter(live), open = list.filter(i => !i.done), prog = dayProgress(db, t, t, on('habits')), od = overdue(db, t), top = tops(t);
  const reviewAt = toMin(s.reviewAt || '20:30'), phase = day.endedAt ? 'closed' : now >= reviewAt - 60 ? 'review' : !day.startedAt && now < 14 * 60 ? 'plan' : 'do';
  const next = open.filter(i => i.time && toMin(i.time) + i.duration >= now).sort((a, b) => a.time < b.time ? -1 : 1)[0] || top.find(i => !i.done) || open[0];
  const frac = (now - toMin(s.dayStart)) / Math.max(60, toMin(s.dayEnd) - toMin(s.dayStart)), hi = now < 12 * 60 ? 'Buenos días' : now < 19 * 60 ? 'Buenas tardes' : 'Buenas noches';
  const startFocus = i => { sessionStorage.setItem('cenit.focus', i.key); go('focus'); };
  const quick = h('input', { type: 'text', maxlength: 300, 'aria-label': 'Añadir actividad para hoy', placeholder: 'Añade algo para hoy… ej: Llamar a Ana 3pm 30min', data: { fk: 'quick' }, onkeydown: safe(e => { if (e.key !== 'Enter' || !e.target.value.trim()) return; const p = parseQuick(e.target.value, t, db.area.filter(a => a.active !== false)); if (!p.date) p.date = t; e.target.value = ''; store.create('task', p); if (p.date !== t) toast(`Creada para ${fmt.rel(p.date, t)}`); }) });

  const foc = db.session.filter(x => x.date === t).reduce((a, x) => a + x.minutes, 0);
  const cells = [prog.tasks > 0 && [`${prog.tasksDone}/${prog.tasks}`, 'Actividades'], prog.habits > 0 && [`${Math.floor(prog.habitsDone)}/${prog.habits}`, 'Hábitos'], on('focus') && [fmt.dur(foc), 'Enfoque']].filter(Boolean);
  const hero = h('section.card.hero', h('div.hero-top', tip(h('div.dayring', { tabindex: 0 }, dayRing(prog.pct ?? 0, frac), h('div.pct', h('b', prog.pct === null ? '—' : prog.pct), h('span', prog.pct === null ? 'sin datos' : 'de 100'))), 'El trazo es tu progreso de hoy. El punto marca por dónde va tu día.'),
    h('div.col', { style: 'gap:6px' }, h('p.eyebrow', 'Progreso de hoy'), h('h2', phase === 'closed' ? 'Día cerrado' : phase === 'plan' ? 'Empieza por decidir qué importa hoy' : phase === 'review' ? 'Hora de cerrar el día' : next ? `Sigue: ${next.task.title}` : list.length ? 'Todo lo de hoy está hecho' : 'Día libre de compromisos'),
      h('p.muted.small', prog.tasks || prog.habits ? 'El progreso pesa cada cosa según su importancia.' : 'Añade lo que tienes que hacer y elige hasta tres prioridades.'), day.intention && h('p.small', `«${day.intention}»`))),
    cells.length > 0 && h('div.cells', cells.map(([v, l]) => h('div.cell', h('b', v), h('span', l)))),
      h('div.hero-acts', phase === 'plan' && [h('button.btn.primary', { type: 'button', onclick: () => planSheet(ctx) }, icon('sparkle', 17), 'Planificar mi día'), h('button.btn.ghost', { type: 'button', onclick: safe(() => A.setDay(t, { startedAt: new Date().toISOString() })) }, 'Empezar sin planificar')],
        phase === 'do' && [next && on('focus') && h('button.btn.primary', { type: 'button', onclick: () => startFocus(next) }, icon('play', 16), 'Concentrarme'), next && h('button.btn', { type: 'button', onclick: safe(() => A.setDone(next.key, true)) }, icon('check', 16), 'Hecha'), !day.startedAt && h('button.btn', { type: 'button', onclick: () => planSheet(ctx) }, 'Planificar'), h('button.btn.ghost', { type: 'button', onclick: () => go('review') }, 'Finalizar el día')],
        phase === 'review' && [h('button.btn.primary', { type: 'button', onclick: () => go('review') }, icon('moon', 16), 'Cerrar mi día'), next && h('button.btn', { type: 'button', onclick: safe(() => A.setDone(next.key, true)) }, icon('check', 16), `Hecha: ${next.task.title.slice(0, 22)}`)],
        phase === 'closed' && [day.rating && h('span.tag.acc', `Tu calificación: ${day.rating}/10`), h('button.btn', { type: 'button', onclick: () => go('review') }, 'Ver evaluación'), h('button.btn.ghost', { type: 'button', onclick: safe(() => A.setDay(t, { endedAt: null })) }, 'Reabrir')]));

  const sug = suggestTop(db, t, s, 6).filter(x => !top.some(i => i.key === x.key));
  const prio = h('section.card', head('Tus tres prioridades', top.length > 0 && h('span.tiny', `${top.filter(i => i.done).length} de ${top.length}`)), h('div.col', { style: 'gap:8px' }, [0, 1, 2].map(n => { const i = top[n], x = !i && sug[n - top.length];
    return i ? h('div.slot.set', h('span.n', n + 1), h('div.grow', taskRow(i, { compact: true })), h('button.icon-btn', { type: 'button', 'aria-label': 'Quitar de prioridades', onclick: safe(() => A.setDay(t, { top: top.filter(y => y !== i).map(y => y.key) })) }, icon('x', 16)))
      : h('div.slot', h('span.n', n + 1), x ? h('div.grow', h('div', { style: 'font-weight:500' }, x.task.title), h('div.tiny', 'Sugerida' + (x.why.length ? ': ' + x.why.slice(0, 2).join(' · ') : ''))) : h('div.grow.muted.small', 'Libre'), x && h('button.btn.sm.soft', { type: 'button', onclick: safe(() => setTop(t, [...top.map(y => y.key), x.key])) }, 'Fijar'), h('button.btn.sm.ghost', { type: 'button', onclick: () => pickTop(t, s, n) }, 'Elegir')); })));

  const timed = list.filter(i => i.time), free = list.filter(i => !i.time), used = load(list), cap = capacityOf(s, t);
  const agenda = h('section.card', head('Agenda de hoy', h('a.linkish', { href: '#/agenda' }, 'Abrir agenda')), h('div.quick', { style: 'margin-bottom:10px;box-shadow:none' }, icon('plus', 18), quick),
    list.length ? [timed.map(i => taskRow(i)), free.length > 0 && timed.length > 0 && h('div.tiny', { style: 'margin:10px 0 2px' }, 'Sin hora'), free.map(i => taskRow(i))] : empty('calendar', 'Nada programado para hoy', 'Escribe arriba lo primero que tengas en mente. Entiendo «mañana», «3pm», «30min» y «#área».'));
  const late = od.length > 0 && h('section.card', { style: 'border-color:var(--warn)' }, h('div.row', icon('clock'), h('div.grow', h('b', od.length === 1 ? 'Una actividad quedó atrás' : `${od.length} actividades quedaron atrás`), h('div.small.muted', 'No las pasé a hoy por ti. Reprograma, divide, delega o suelta.')), h('button.btn.sm.primary', { type: 'button', onclick: () => overdueSheet(od) }, 'Decidir')));
  const hs = on('habits') ? todays(t) : [], habits = on('habits') && h('section.card', head('Hábitos de hoy', h('a.linkish', { href: '#/habits' }, 'Ver todos')), hs.length ? hs.map(hb => habitRow(hb, t)) : h('p.muted.small', 'Sin hábitos para hoy. ', h('button.linkish', { type: 'button', onclick: () => edit('habit') }, 'Crear uno')));
  const gs = on('goals') ? goalsOfDay(db, t) : [], goals = gs.length > 0 && h('section.card', head('Hoy avanzas en', h('a.linkish', { href: '#/goals' }, 'Objetivos')), h('div.col', gs.map(({ g, n, done }) => { const st = goalState(db, g, t); return h('a', { href: '#/goals/' + g.id, style: 'text-decoration:none;color:inherit' }, h('div.row.between.small', h('b.clip', g.name), h('span.muted', `${done} de ${n} hoy · ${st.pct} %`)), h('div', { style: 'margin-top:5px' }, bar(st.pct, { mark: st.expected }))); })));
  const dues = db.task.filter(x => x.due && !['done', 'cancelled'].includes(x.status) && diffDays(t, x.due) <= 2 && x.date !== t).sort((a, b) => a.due < b.due ? -1 : 1).slice(0, 4), bills = on('finance') ? upcoming(db, t, 3).slice(0, 3) : [], inb = db.inbox.filter(i => i.status === 'open').length;
  const rem = (dues.length || bills.length || inb > 0) && h('section.card', head('Recordatorios'), h('div.col.small', dues.map(x => h('button.row', { type: 'button', onclick: () => edit('task', x) }, icon('flag', 16), h('span.grow', x.title), h('span.tag.' + (x.due < t ? 'bad' : 'warn'), x.due < t ? 'Venció' : `Vence ${fmt.rel(x.due, t)}`))), bills.map(b => h('a.row', { href: '#/finance', style: 'color:inherit;text-decoration:none' }, icon('wallet', 16), h('span.grow', b.bill.name), h('span.tag.' + (b.date < t ? 'bad' : 'warn'), fmt.rel(b.date, t)))), inb > 0 && h('a.row', { href: '#/inbox', style: 'color:inherit;text-decoration:none' }, icon('inbox', 16), h('span.grow', `${inb} ${inb === 1 ? 'captura' : 'capturas'} por procesar`), icon('right', 15))));
  const adv = adviceFor(ctx).slice(0, 2), assistant = adv.length > 0 && h('section.card', head('Asistente', h('a.linkish', { href: '#/assistant' }, 'Ver todo')), h('div.col', adv.map(adviceCard)));
  const xp = xpByDay(db)[t] || 0, lv = level(db);
  const sum = h('section.card', head('Rendimiento de hoy'), h('div.col', h('div', h('div.row.between.small', h('span.muted', 'Carga planificada'), h('b', `${fmt.dur(used)} de ${fmt.dur(cap)}`)), h('div', { style: 'margin-top:5px' }, bar(cap ? used / cap * 100 : 100, { tone: used > cap ? 'bad' : used > cap * .85 ? 'warn' : null, label: 'Carga' })), used > cap && h('p.tiny', { style: 'color:var(--bad);margin-top:4px' }, `Te pasas por ${fmt.dur(used - cap)}. Mejor mover algo que terminar agotado.`)),
    h('div.stats', top.length > 0 && h('div.stat', h('b', `${top.filter(i => i.done).length}/${top.length}`), h('span', 'Prioridades')), on('game') && h('div.stat', h('b', `+${xp}`), h('span', `XP hoy · nivel ${lv.n}`))), h('a.linkish', { href: '#/progress' }, 'Ver mi progreso')));
  const body = on('fisico') && todayCard(t);
  const main = phase === 'plan' ? [hero, prio, late, agenda] : phase === 'review' || phase === 'closed' ? [hero, sum, late, agenda, prio] : [hero, prio, agenda, late];
  const side = phase === 'plan' ? [assistant, body, habits, goals, rem, sum] : phase === 'review' || phase === 'closed' ? [body, habits, goals, rem, assistant] : [body, habits, goals, assistant, rem, sum];
  return h('div', h('div.page-head', h('div', h('p.eyebrow.dim', { style: 'margin:0 0 2px' }, fmt.long(t)), h('h1', `${hi}${s.name ? ', ' + s.name : ''}`))), h('div.grid.today', h('div.col', { style: 'gap:16px' }, main), h('div.col', { style: 'gap:16px' }, side)));
}
