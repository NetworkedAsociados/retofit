// Agenda: día, semana, mes y año. Los bloques se arrastran (mover) y se estiran (duración); en táctil, con pulsación larga.
import { h, icon, seg, safe, toast, tip, empty, head } from '../ui.js';
import * as store from '../store.js';
import { db } from '../store.js';
import * as A from '../actions.js';
import { addDays, addMonths, weekStart, weekEnd, monthStart, monthEnd, range, fmt, toMin, toTime, D1, dow, daysInMonth } from '../domain/dates.js';
import { instances, onDay, layout, load, capacityOf, freeSlots, overdue, unscheduled } from '../domain/tasks.js';
import { taskRow, taskMenu, edit, areaColor } from '../common.js';
import { createSheet } from '../forms.js';

let mode = 'day', cur = null, scrolled = ''; const HH = 54;
export const openDay = d => { mode = 'day'; cur = d; };
export const leave = () => { scrolled = ''; };
const live = i => i.status !== 'skipped';
function grid(days, ctx) {
  const { today: t, now, settings: s } = ctx, per = Object.fromEntries(days.map(d => [d, []])); for (const i of instances(db, days[0], days.at(-1))) if (live(i)) per[i.date].push(i);
  const timed = Object.values(per).flat().filter(i => i.time), h0 = Math.max(0, Math.min(Math.floor(toMin(s.dayStart) / 60), ...timed.map(i => Math.floor(toMin(i.time) / 60)))), h1 = Math.min(24, Math.max(Math.ceil(toMin(s.dayEnd) / 60), ...timed.map(i => Math.ceil((toMin(i.time) + i.duration) / 60)))), H = (h1 - h0) * HH, y = m => (m - h0 * 60) / 60 * HH;
  const cols = [];
  const block = (x, d) => { let st = null; const i = x.i, el = h('div.blk' + (i.done ? '.done' : ''), { tabindex: 0, role: 'button', 'aria-label': `${i.task.title}, ${fmt.time(i.time)}, ${fmt.dur(i.duration)}`, style: { top: y(x.a) + 'px', height: Math.max(20, i.duration / 60 * HH - 2) + 'px', left: `calc(${x.c / x.n * 100}% + 2px)`, width: `calc(${100 / x.n}% - 5px)`, '--c': areaColor(i.task.areaId) }, onkeydown: e => { if (e.key === 'Enter') edit('task', i.task, { key: i.key }); }, oncontextmenu: e => { e.preventDefault(); if (!st) taskMenu(el, i); } }, h('b', i.task.title), i.duration >= 40 && h('span', `${fmt.time(i.time)} · ${fmt.dur(i.duration)}`), h('i.rz', { 'aria-hidden': 'true' }));
    const begin = e => { st.on = true; el.classList.add('drag'); try { el.setPointerCapture(e.pointerId); } catch {} };
    el.addEventListener('pointerdown', e => { if (e.button) return; st = { x: e.clientX, y: e.clientY, rz: e.target.classList.contains('rz'), top: parseFloat(el.style.top), ht: parseFloat(el.style.height), col: cols.findIndex(c => c.d === d), on: false, time: i.time, dur: i.duration, d }; if (e.pointerType === 'mouse') { try { el.setPointerCapture(e.pointerId); } catch {} } else st.timer = setTimeout(() => { if (st) { begin(e); navigator.vibrate?.(12); } }, 320); });
    el.addEventListener('pointermove', e => { if (!st) return; const dx = e.clientX - st.x, dy = e.clientY - st.y;
      if (!st.on) { if (Math.hypot(dx, dy) < 5) return; if (e.pointerType === 'mouse') begin(e); else { clearTimeout(st.timer); st = null; return; } }
      if (st.rz) { st.dur = Math.max(15, Math.round((st.ht + dy) / HH * 60 / 15) * 15); el.style.height = st.dur / 60 * HH - 2 + 'px'; }
      else { const m = Math.max(h0 * 60, Math.min(h1 * 60 - 15, Math.round((st.top + dy) / HH * 60 / 15) * 15 + h0 * 60)); st.time = toTime(m); el.style.top = y(m) + 'px'; const c = cols.find(c => { const r = c.el.getBoundingClientRect(); return e.clientX >= r.left && e.clientX < r.right; }); if (c && c.d !== st.d) { st.d = c.d; el.style.left = '2px'; el.style.width = 'calc(100% - 5px)'; c.el.append(el); } }
      el.lastChild.previousSibling?.tagName === 'SPAN' && (el.lastChild.previousSibling.textContent = `${fmt.time(st.time)} · ${fmt.dur(st.dur)}`); });
    const end = safe(e => { if (!st) return; clearTimeout(st.timer); const z = st; st = null; el.classList.remove('drag');
      if (!z.on) { if (e.type === 'pointerup') edit('task', i.task, { key: i.key }); return; }
      if (z.rz) { if (z.dur !== i.duration) i.occ ? store.put('occ', i.key, { taskId: i.task.id, date: i.date, duration: z.dur }) : store.put('task', i.task.id, { duration: z.dur }); else ctx.render(); }
      else if (z.d !== d || z.time !== i.time) A.move(i.key, z.d, z.time); else ctx.render(); });
    el.addEventListener('pointerup', end); el.addEventListener('pointercancel', end); el.addEventListener('touchmove', e => { if (st?.on) e.preventDefault(); }, { passive: false });
    return el; };
  const head1 = h('div.tg-head', h('div'), days.map(d => h('div' + (d === t ? '.now' : ''), days.length > 1 ? h('button', { type: 'button', onclick: () => { openDay(d); ctx.render(); } }, `${D1[dow(d) - 1]} ${+d.slice(8)}`) : fmt.long(d).replace(/^./, c => c.toUpperCase()))));
  const head2 = h('div.tg-head', h('div', { style: 'font-size:10px;padding:8px 2px' }, 'Sin hora'), days.map(d => { const l = per[d], u = load(l.filter(i => !['paused', 'delegated'].includes(i.status))), cap = capacityOf(s, d);
    return h('div.tg-all', l.filter(i => !i.time).map(i => h('button.pill' + (i.done ? '.done' : ''), { type: 'button', style: { '--c': areaColor(i.task.areaId) }, onclick: () => edit('task', i.task, { key: i.key }), oncontextmenu: e => { e.preventDefault(); taskMenu(e.currentTarget, i); } }, i.task.title)), l.length > 0 && tip(h('span.tiny', { tabindex: 0, style: u > cap ? 'color:var(--bad)' : null }, `${fmt.dur(u)} / ${fmt.dur(cap)}`), u > cap ? 'Supera tu capacidad de este día' : 'Tiempo planificado sobre tu capacidad')); }));
  const hours = h('div.tg-hours', { style: { height: H + 'px' } }, Array.from({ length: h1 - h0 - 1 }, (_, k) => h('span', { style: { top: (k + 1) * HH + 'px' } }, fmt.time(toTime((h0 + k + 1) * 60)).replace(':00', ''))));
  const body = days.map(d => { const el = h('div.tg-col' + (capacityOf(s, d) === 0 ? '.off' : ''), { style: { height: H + 'px', '--hh': HH + 'px' }, 'aria-label': fmt.long(d), onclick: e => { if (e.target !== el) return; const m = Math.floor((e.offsetY / HH * 60 + h0 * 60) / 30) * 30; edit('task', null, { init: { date: d, time: toTime(m) } }); } }, layout(per[d]).map(x => block(x, d)), d === t && now >= h0 * 60 && now <= h1 * 60 && h('div.nowline', { style: { top: y(now) + 'px' } })); cols.push({ d, el }); return el; });
  return h('div.tg', { style: { '--n': days.length } }, head1, head2, hours, body);
}
function month(ctx) {
  const { today: t, settings: s } = ctx, a = weekStart(monthStart(cur)), b = weekEnd(monthEnd(cur)), per = {}; for (const i of instances(db, a, b)) if (live(i)) (per[i.date] ||= []).push(i);
  return h('div.month', D1.map(d => h('div.wd', d)), range(a, b).map(d => { const l = per[d] || [], over = load(l.filter(i => !i.done && !['paused', 'delegated'].includes(i.status))) > capacityOf(s, d) && d >= t;
    return h('div.mday' + (d.slice(0, 7) !== cur.slice(0, 7) ? '.out' : '') + (d === t ? '.now' : ''), { role: 'button', tabindex: 0, 'aria-label': `${fmt.long(d)}: ${l.length} actividades`, onclick: () => { openDay(d); ctx.render(); }, onkeydown: e => { if (e.key === 'Enter') { openDay(d); ctx.render(); } } }, h('span.dn', +d.slice(8)), l.slice(0, 3).map(i => h('span.pill' + (i.done ? '.done' : ''), { style: { '--c': areaColor(i.task.areaId) } }, (i.time ? fmt.time(i.time).replace(/ ([ap])\. m\./, '$1').replace(':00', '') + ' ' : '') + i.task.title)), l.length > 3 && h('span.more', `+${l.length - 3} más`), over && h('span.over', 'Sobrecarga'), h('span.dots', l.slice(0, 6).map(i => h('i' + (i.done ? '.d' : ''))))); }));
}
function year(ctx) {
  const { today: t, settings: s } = ctx, y = cur.slice(0, 4), per = {}; for (const i of instances(db, `${y}-01-01`, `${y}-12-31`)) if (live(i)) (per[i.date] ||= []).push(i);
  return h('div.year', Array.from({ length: 12 }, (_, m) => { const first = `${y}-${String(m + 1).padStart(2, '0')}-01`;
    return h('div.card.tight', h('button.linkish', { type: 'button', style: 'font-size:14px;display:inline-block', data: { cap: 1 }, onclick: () => { mode = 'month'; cur = first; ctx.render(); } }, fmt.monthName(first)), h('div.mini', Array.from({ length: dow(first) - 1 }, () => h('i')), range(first, monthEnd(first)).map(d => { const l = per[d] || [], u = load(l), cap = Math.max(60, capacityOf(s, d));
      return tip(h('button' + (l.length ? '.on' : '') + (d === t ? '.now' : ''), { type: 'button', style: l.length ? { '--a': Math.max(.2, Math.min(1, u / cap)) } : null, 'aria-label': `${fmt.long(d)}: ${l.length} actividades`, onclick: () => { openDay(d); ctx.render(); } }, +d.slice(8)), `${fmt.day(d)}: ${l.length ? `${l.length} ${l.length === 1 ? 'actividad' : 'actividades'} · ${fmt.dur(u)}` : 'libre'}`); }))); }));
}
export default function agenda(ctx) {
  const { today: t, settings: s } = ctx; cur ||= t; const mob = matchMedia('(max-width: 860px)').matches;
  const step = n => { cur = mode === 'day' ? addDays(cur, n) : mode === 'week' ? addDays(cur, 7 * n) : mode === 'month' ? addMonths(monthStart(cur), n) : addMonths(cur, 12 * n); ctx.render(); };
  const title = mode === 'day' ? fmt.rel(cur, t) === 'hoy' ? 'Hoy' : fmt.long(cur) : mode === 'week' ? `${fmt.short(weekStart(cur))} – ${fmt.short(weekEnd(cur))}` : mode === 'month' ? fmt.month(cur) : cur.slice(0, 4);
  let body, extra = null;
  if (mode === 'day') { body = grid([cur], ctx); const dayL = onDay(db, cur).filter(live), pend = [...overdue(db, t), ...unscheduled(db)].slice(0, 8);
    const slotFor = x => { const f = freeSlots(dayL, s, cur === t ? Math.ceil((ctx.now + 5) / 15) * 15 : 0).find(([a, b]) => b - a >= x.duration); return f ? toTime(f[0]) : null; };
    extra = pend.length > 0 && cur >= t && h('div.card', head('Sin programar'), h('p.small.muted', { style: 'margin:-6px 0 8px' }, 'Ponlas en el primer espacio libre de este día, o arrástralas después dentro de la agenda.'), pend.map(x => { const at = slotFor(x); return h('div.task', h('div.body', { onclick: () => edit('task', x) }, h('div.title', x.title), h('div.meta', h('span', fmt.dur(x.duration)), x.date && h('span.late', `Era para ${fmt.rel(x.date, t)}`))), at ? h('button.btn.sm.soft', { type: 'button', onclick: safe(() => { A.move(x.id, cur, at); toast(`Agendada a las ${fmt.time(at)}`); }) }, `Agendar ${fmt.time(at)}`) : h('span.tiny', 'No cabe este día')); })); }
  else if (mode === 'week') { const days = range(weekStart(cur), weekEnd(cur)); body = mob ? h('div.daylist', days.map(d => { const l = onDay(db, d).filter(live); return h('div.card.tight', h('div.row.between', h('button.linkish', { type: 'button', style: 'font-size:14px' + (d === t ? '' : ';color:var(--ink)'), onclick: () => { openDay(d); ctx.render(); } }, fmt.day(d) + (d === t ? ' · hoy' : '')), h('span.tiny', l.length ? `${fmt.dur(load(l))} / ${fmt.dur(capacityOf(s, d))}` : ''), h('button.icon-btn', { type: 'button', 'aria-label': 'Añadir a este día', onclick: () => createSheet({ date: d }) }, icon('plus', 18))), l.map(i => taskRow(i))); })) : grid(days, ctx); }
  else body = mode === 'month' ? month(ctx) : year(ctx);
  const sk = mode + cur; if ((mode === 'day' || mode === 'week') && sk !== scrolled) { scrolled = sk; requestAnimationFrame(() => (body.querySelector?.('.nowline') || body.querySelector?.('.blk'))?.scrollIntoView({ block: 'center' })); } else if (mode !== 'day' && mode !== 'week') scrolled = sk;
  return h('div.col', { style: 'gap:14px' }, h('div.cal-bar', seg([['day', 'Día'], ['week', 'Semana'], ['month', 'Mes'], ['year', 'Año']], mode, v => { mode = v; ctx.render(); }, 'Vista'), h('div.row', h('button.icon-btn', { type: 'button', 'aria-label': 'Anterior', onclick: () => step(-1) }, icon('left')), h('button.btn.sm', { type: 'button', onclick: () => { cur = t; ctx.render(); } }, 'Hoy'), h('button.icon-btn', { type: 'button', 'aria-label': 'Siguiente', onclick: () => step(1) }, icon('right'))), h('h2.grow', { data: { cap: 1 } }, title), h('button.btn.primary.only-d', { type: 'button', onclick: () => createSheet({ date: mode === 'day' ? cur : undefined }) }, icon('plus', 17), 'Actividad')),
    body, extra, (mode === 'day' || (mode === 'week' && !mob)) && h('p.tiny', 'Arrastra un bloque para moverlo y su borde inferior para cambiar la duración (en pantallas táctiles, mantén pulsado primero). Toca un espacio vacío para crear. Clic derecho o pulsación larga: más acciones.'));
}
export { empty, daysInMonth };
