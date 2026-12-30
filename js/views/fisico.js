// Cambio físico: Mi reto, Rutina, Comida, Medidas y Fotos. Las cinco pantallas quedan detrás del PIN (ver ../lock.js).
import { h, icon, sheet, toast, safe, field, seg, bar, head, empty, line, num, confirmBox } from '../ui.js';
import * as store from '../store.js';
import { db } from '../store.js';
import * as api from '../api.js';
import * as A from '../actions.js';
import * as F from '../domain/fisico.js';
import { active, doneOn, logOf } from '../domain/habits.js';
import { addMonths, diffDays, dow, fmt, monthStart, D1, DAYS } from '../domain/dates.js';
import { edit, go } from '../common.js';
import * as lock from '../lock.js';

// Estado de pantalla: no se guarda. Los borradores sobreviven al bloqueo y a que la pantalla se redibuje.
const S = { month: null, sel: null, day: null, editing: false, angle: 'frente', cmp: null, busy: false, copy: { key: '', days: new Set() } }, drafts = {};
const { FIELDS, MEALS, MEAL_NAMES, ANGLES } = F;
export const btn = (cls, text, fn, ic, p = {}) => h('button.btn' + cls, { type: 'button', onclick: safe(fn), ...p }, ic && icon(ic, 17), text);
export const onEnter = fn => e => { if (e.key === 'Enter') { e.preventDefault(); safe(fn)(); } };
/** Campo de texto con borrador: lo escrito no se pierde aunque llegue un cambio de otro dispositivo. */
const draft = (tag, k, saved, p = {}) => h(tag, { value: drafts[k] ?? saved ?? '', data: { fk: k }, ...p, oninput: e => { drafts[k] = e.target.value; } });
const forget = (...ks) => ks.forEach(k => delete drafts[k]);
const refocus = k => setTimeout(() => document.querySelector(`[data-fk="${k}"]`)?.focus(), 60);
const cap = t => t[0].toUpperCase() + t.slice(1);
const many = ([a, b], one, all) => `${a} de ${b} ${b === 1 ? one : all}`;
const tick = (on, name, sub, fn) => h('button.do' + (on ? '.done' : ''), { type: 'button', role: 'checkbox', 'aria-checked': String(on), onclick: safe(fn) }, h('span.ck.sq' + (on ? '.on' : ''), icon('check', 15)), h('span.grow', h('b', name), sub && h('small', sub)));
export const top = (title, text) => h('div.page-head.fhead', h('div', h('h1', title), h('p', text)), h('button.icon-btn', { type: 'button', 'aria-label': 'Bloquear ahora', title: 'Bloquear ahora', onclick: lock.lock }, icon('lock')));
/** De una a cinco estrellas. Sin `fn` solo se muestran; tocar la que ya está puesta la quita. */
export const stars = (n, fn, label) => fn ? h('div.stars', { role: 'group', 'aria-label': label }, [1, 2, 3, 4, 5].map(k => h('button' + (k <= n ? '.on' : ''), { type: 'button', 'aria-label': `${k} ${k === 1 ? 'estrella' : 'estrellas'}`, 'aria-pressed': String(k === n), onclick: safe(() => fn(k === n ? 0 : k)) }, icon('star', 22)))) : h('span.stars', { role: 'img', 'aria-label': `${n} de 5 estrellas` }, [1, 2, 3, 4, 5].map(k => h('i' + (k <= n ? '.on' : ''), icon('star', 16))));
const toggle = (l, x) => l.includes(x) ? l.filter(y => y !== x) : [...l, x];

// ── Mi reto
function challengeSheet(t) {
  const r = F.challenge(db), over = r && F.challengeDay(r, t).over, n = h('input', { type: 'text', value: over ? '' : r?.name || '', maxlength: 80, placeholder: 'Reto 90 días' }), d = h('input', { type: 'number', min: 1, max: 3650, inputmode: 'numeric', value: r?.days || 30 }), f = h('input', { type: 'date', value: over || !r ? t : r.start });
  const save = () => { if (!n.value.trim()) throw new Error('Ponle un nombre al reto.'); const days = Number(d.value); if (!Number.isInteger(days) || days < 1 || days > 3650) throw new Error('La duración debe ser un número entero de días, desde 1.'); if (!f.value) throw new Error('Elige la fecha de inicio.'); store.put('reto', 'actual', { name: n.value.trim(), days, start: f.value }); sh.close(); toast(r ? 'Reto actualizado' : 'Reto creado'); };
  const sh = sheet({ title: r && !over ? 'Tu reto' : 'Nuevo reto', guard: true, body: h('div.form', field('Nombre del reto', n), h('div.frow', field('Duración (días)', d), field('Fecha de inicio', f, 'Puede ser futura'))), foot: [btn('', 'Cancelar', () => sh.close()), btn('.primary', 'Guardar', save)] });
}
export const streakText = n => `${n} ${n === 1 ? 'día seguido' : 'días seguidos'} con 80 % o más`;
function hero(t) {
  const r = F.challenge(db); if (!r) return h('section.card.hero', empty('flag', 'Todavía no tienes un reto', 'Ponle nombre, duración y fecha de inicio. Tus hábitos, rutina y comidas funcionan aunque no lo crees.', btn('.primary', 'Crear mi reto', () => challengeSheet(t), 'plus')));
  const c = F.challengeDay(r, t);
  return h('section.card.hero', h('div.row.between', h('p.eyebrow', r.name), h('button.btn.sm', { type: 'button', onclick: () => challengeSheet(t) }, icon(c.over ? 'plus' : 'edit', 15), c.over ? 'Nuevo reto' : 'Cambiar')),
    h('div', h('div.reto-n', `Día ${c.n} `, h('small', `de ${r.days}`)), h('p.muted', { style: 'margin-top:4px' }, c.future ? `Arrancas el ${fmt.full(r.start)}` : c.over ? `Terminó el ${fmt.full(c.last)}` : `Arrancaste el ${fmt.full(r.start)}`)), bar(c.n / r.days * 100, { label: 'Avance del reto' }),
    h('div.row.wrap', h('span.tag', c.future ? (c.wait === 1 ? 'Empieza mañana' : `Faltan ${c.wait} días para empezar`) : c.over ? 'Reto terminado' : c.left === 0 ? 'Último día' : c.left === 1 ? 'Falta 1 día' : `Faltan ${c.left} días`), h('span.tag.acc', icon('flame', 14), streakText(F.streak(db, t)))));
}
export const pctText = p => p === null ? '—' : `${p} %`;
function dayParts(i) {
  const it = ([a, b], label, to) => b > 0 && h('a.part', { href: '#/' + to }, h('b', `${a}/${b}`), h('span', label), bar(a / b * 100, { label }));
  return h('section.card', head('Hoy', h('b.num', { style: 'font-size:22px' }, pctText(i.pct))), i.pct === null ? h('p.muted.small', 'Agrega hábitos, una rutina o un plan de comida para ver tu porcentaje.') : [h('div.parts', it(i.parts.hab, 'Hábitos', 'fisico'), it(i.parts.ej, 'Ejercicios', 'rutina'), it(i.parts.com, 'Comidas', 'comida')), h('p.tiny', { style: 'margin-top:10px' }, 'Es el promedio de las partes que tienes ese día.')]);
}
function addHabit(t) {
  const name = (drafts['f-hab'] || '').trim(), detail = (drafts['f-det'] || '').trim(); if (!name) throw new Error('Escribe el hábito.');
  const was = db.habit.filter(x => F.same(x.name, name)), now = was.find(x => !x.archived), old = was.find(x => x.reto === 'own');
  if (now?.reto) throw new Error('Ese hábito ya está en tu reto.');
  if (now) store.put('habit', now.id, { reto: 'link', ...(detail ? { detail } : {}) });
  else if (old) store.put('habit', old.id, { archived: false, ...(detail ? { detail } : {}) });
  else store.create('habit', { name, detail, start: t, reto: 'own' });
  A.planChanged(); forget('f-hab', 'f-det'); toast(now ? 'Ya tenías ese hábito: quedó unido a tu reto' : old ? 'Hábito recuperado con su historial' : 'Hábito agregado'); refocus('f-hab');
}
function dropHabit(hb) { // el que nació en el reto se archiva; el que ya existía en Cénit solo sale del reto
  const own = hb.reto === 'own', back = own ? { archived: false } : { reto: 'link' }; store.put('habit', hb.id, own ? { archived: true } : { reto: null }); A.planChanged();
  toast(own ? 'Hábito quitado. Su historial se conserva' : 'Salió del reto. Sigue en tus hábitos', { action: ['Deshacer', safe(() => { store.put('habit', hb.id, back); A.planChanged(); })] });
}
function linkSheet() {
  const box = h('div.col', { style: 'gap:6px' }), list = () => active(db).filter(x => !x.reto), draw = () => { const l = list(); if (!l.length) return sh?.close(); box.replaceChildren(...l.map(x => h('button.card.flat.tight.row', { type: 'button', style: 'text-align:left', onclick: safe(() => { store.put('habit', x.id, { reto: 'link' }); A.planChanged(); draw(); }) }, h('b.grow', x.name), icon('plus', 17)))); };
  let sh = sheet({ title: 'Usar un hábito que ya tienes', body: h('div.form', h('p.muted.small', 'Lo marcas una sola vez y cuenta en los dos lados.'), box) }); draw();
}
function habits(t, i) {
  const all = active(db).filter(x => x.reto), today = F.habitsOf(db, t), ed = S.editing || !all.length, res = db.idx('fday', t)?.res || '', add = () => addHabit(t), c = i.parts.hab;
  const saveDay = () => { A.touchDay(t, { res: (drafts['f-res' + t] ?? res).trim(), saved: true }); forget('f-res' + t); const p = F.dayInfo(db, t, t).pct; toast(p === 100 ? '¡Día perfecto!' : p === null ? 'Día guardado' : `Día guardado: ${p} %`, p === 100 ? { kind: 'win' } : {}); };
  return h('section.card.form', h('div', head('Hábitos de hoy', all.length > 0 && h('button.linkish', { type: 'button', onclick: () => { S.editing = !S.editing; lockRender(); } }, S.editing ? 'Listo' : 'Editar lista')),
    c[1] > 0 && [bar(c[0] / c[1] * 100, { label: 'Hábitos' }), h('p.small.muted', { style: 'margin:8px 0 2px' }, many(c, 'hábito cumplido', 'hábitos cumplidos'))],
    !all.length && h('p.muted.small', 'Agrega lo que quieres cumplir cada día. También aparecerá en la sección Hábitos.'), all.length > 0 && !ed && !today.length && h('p.muted.small', 'Ninguno de tus hábitos toca hoy.'),
    ed ? all.map(x => h('div.do', h('button.grow.do-name', { type: 'button', 'aria-label': `Editar ${x.name}`, onclick: () => edit('habit', x) }, h('b', x.name), x.detail && h('small', x.detail)), h('button.icon-btn', { type: 'button', 'aria-label': `Quitar ${x.name}`, onclick: safe(() => dropHabit(x)) }, icon('x', 18))))
      : today.map(x => { const ok = doneOn(db, x, t), v = logOf(db, x, t)?.value || 0; return tick(ok, x.name, [x.detail, x.kind === 'quant' && `${num(v)} de ${num(x.target)} ${x.unit}`, x.freq === 'weekly' && `${x.times} por semana`].filter(Boolean).join(' · '), () => A.logHabit(x, t, ok ? 0 : x.kind === 'quant' ? x.target : 1)); })),
    ed && h('div.addrow', draft('input', 'f-hab', '', { type: 'text', maxlength: 200, placeholder: 'Hábito nuevo', 'aria-label': 'Hábito nuevo', onkeydown: onEnter(add) }), draft('input', 'f-det', '', { type: 'text', maxlength: 200, placeholder: 'Detalle (opcional)', 'aria-label': 'Detalle', onkeydown: onEnter(add) }), btn('.soft', 'Agregar', add, 'plus')),
    ed && active(db).some(x => !x.reto) && h('button.linkish', { type: 'button', style: 'align-self:flex-start', onclick: linkSheet }, 'Usar un hábito que ya tienes'),
    field('¿Qué hiciste hoy?', draft('textarea', 'f-res' + t, res, { rows: 3, maxlength: 5000, placeholder: 'Cumplí la rutina completa, caminé 40 minutos…' })), h('div.field', h('span.lbl', '¿Cómo calificas tu día?'), stars(db.idx('fday', t)?.mia || 0, n => A.touchDay(t, { mia: n }), 'Calificar mi día')), btn('.primary', 'Guardar el día', saveDay, 'check', { style: 'align-self:flex-start' }));
}
/** También la usa el entrenador, con los datos de la otra persona (`D`), su propio estado (`st`) y su calificación (`extra`). */
export function calendar(t, { D = db, st = S, hint, extra } = {}) {
  st.month ||= monthStart(t); const m = F.month(D, st.month, t), move = k => { st.month = addMonths(st.month, k); st.sel = null; lockRender(); };
  return h('section.card', h('div.sec-head', h('h2', cap(fmt.month(st.month))), h('div.row', h('button.icon-btn', { type: 'button', 'aria-label': 'Mes anterior', onclick: () => move(-1) }, icon('left')), h('button.icon-btn', { type: 'button', 'aria-label': 'Mes siguiente', onclick: () => move(1) }, icon('right')))),
    h('div.fcal', D1.map(x => h('span', { 'aria-hidden': 'true' }, x)), Array.from({ length: dow(st.month) - 1 }, () => h('i')), m.days.map((x, i) => h('button' + (x.reg && x.pct !== null ? '.' + F.tone(x.pct) : '') + (x.date === t ? '.now' : '') + (x.date === st.sel ? '.sel' : '') + (x.date > t ? '.fut' : ''), { type: 'button', 'aria-label': `${fmt.long(x.date)}: ${x.reg ? pctText(x.pct) : 'sin registro'}`, 'aria-pressed': String(x.date === st.sel), onclick: () => { st.sel = st.sel === x.date ? null : x.date; lockRender(); } }, i + 1))),
    h('div.fkey', [['v', '80 % o más'], ['n', '50 a 79 %'], ['r', 'Menos de 50 %'], ['g', 'Sin registro']].map(([c, l]) => h('span', h('i.' + c), l))),
    h('p.small', { style: 'margin-top:12px' }, m.reg ? [h('b', m.reg), ` de ${m.days.length} días registrados`, m.avg !== null && [' · promedio ', h('b', m.avg + ' %')], ' · ', h('b', m.green), ' en verde'] : 'Sin registros en este mes.'), hint && !st.sel && h('p.tiny', { style: 'margin-top:8px' }, hint), st.sel && detail(st.sel, t, D, extra));
}
function detail(d, t, D, extra) {
  const i = d > t ? null : F.dayInfo(D, d, t), rec = D.idx('fday', d), ok = i?.reg, title = h('div.row.between', h('b', cap(fmt.long(d))), ok && i.pct !== null && h('span.tag.' + { v: 'good', n: 'warn', r: 'bad' }[F.tone(i.pct)], i.pct + ' %'));
  if (!ok) return h('div.fsub', title, h('p.muted.small', d > t ? 'Ese día todavía no llega.' : 'Ese día no se registró nada.'));
  const list = (label, l) => h('div', h('span.lbl', label), h('p.small', l.length ? l.join(' · ') : 'Ninguno'));
  return h('div.fsub', title, h('div', h('span.lbl', 'Hábitos'), i.hab.length ? i.hab.map(x => h('div.row.small' + (x.ok ? '' : '.off'), { style: 'padding:3px 0' }, icon(x.ok ? 'check' : 'minus', 16), h('span.grow', x.n, !x.ok && h('span.muted', ' (no cumplido)')))) : h('p.small', 'Ninguno')), list('Ejercicios hechos', i.ej), list('Comidas cumplidas', i.com.map(k => MEAL_NAMES[k])), h('div', h('span.lbl', 'Resumen del día'), h('p.small', { style: 'white-space:pre-wrap;overflow-wrap:anywhere' }, i.res || 'Sin resumen escrito.')), rec?.mia > 0 && h('div', h('span.lbl', 'Calificación propia'), stars(rec.mia)), extra ? extra(i, d) : coachNote(rec));
}
const coachNote = rec => rec && (rec.nota > 0 || rec.coment) && h('div.advice', h('div.aic', icon('user', 18)), h('div.grow', h('p', 'Tu entrenador'), rec.nota > 0 && stars(rec.nota), rec.coment && h('small', { style: 'margin-bottom:0;white-space:pre-wrap;overflow-wrap:anywhere' }, rec.coment)));
/** Lo último que dejó el entrenador en la semana, para que no haya que buscarlo en el calendario. */
function lastNote(t) { const r = db.fday.filter(x => x.date <= t && diffDays(x.date, t) < 7 && (x.nota > 0 || x.coment)).sort((a, b) => a.date < b.date ? 1 : -1)[0]; return r && h('section.card', head(r.date === t ? 'Sobre tu día de hoy' : `Sobre tu ${fmt.long(r.date)}`), coachNote(r)); }
function challengeView({ today: t }) {
  const i = F.dayInfo(db, t, t);
  return [top('Mi reto', 'Marca lo de hoy y mira cómo vas.'), h('div.grid.fgrid', h('div.col', { style: 'gap:16px' }, hero(t), lastNote(t), dayParts(i), habits(t, i)), h('div.col', { style: 'gap:12px' }, calendar(t)))];
}

// ── Rutina y comida
const dayName = n => DAYS[n - 1].toLowerCase();
export function dayPicker(has, st = S) { return h('div.field', h('span.lbl', 'Día que estás editando'), h('div.days7', D1.map((l, i) => h('button' + (st.day === i + 1 ? '.on' : '') + (has(i + 1) ? '.full' : ''), { type: 'button', 'aria-label': DAYS[i] + (has(i + 1) ? ', con plan' : ''), 'aria-pressed': String(st.day === i + 1), onclick: () => { st.day = i + 1; lockRender(); } }, l))), h('small.hint', `${DAYS[st.day - 1]}. El punto indica los días que ya tienen plan.`)); }
/** Copiar a otros días. `full(n)`: ¿ese día tiene algo escrito que se perdería? Los días marcados viven en S: la pantalla puede redibujarse. */
export function copier(what, full, fn) {
  const st = fn.st || S, from = st.day, key = what + from; if (st.copy.key !== key && !st.copy[key]) { if (st === S) st.copy = { key, days: new Set() }; else st.copy[key] = new Set(); } const set = st === S ? st.copy.days : st.copy[key];
  const g = h('div.days7', D1.map((l, i) => h('button' + (set.has(i + 1) ? '.on' : ''), { type: 'button', disabled: i + 1 === from, 'aria-label': DAYS[i] + (i + 1 === from ? ' (es este)' : ''), 'aria-pressed': String(set.has(i + 1)), onclick: e => { const b = e.currentTarget, on = b.classList.toggle('on'); b.setAttribute('aria-pressed', String(on)); on ? set.add(i + 1) : set.delete(i + 1); } }, l)));
  const run = async () => { const l = [...set].sort(); if (!l.length) throw new Error('Marca a qué días copiarla.'); fn.read(); const lose = l.filter(full); if (lose.length && !await confirmBox('Copiar a otros días', `Se reemplaza lo que ya tienes en: ${lose.map(dayName).join(', ')}.`, 'Copiar')) return; const src = fn.read(); if (fn.run) { await fn.run(l, src); set.clear(); return lockRender(); } fn.save(); for (const n of l) fn.write(n, src); set.clear(); A.planChanged(); toast(`Copiado a ${l.length} ${l.length === 1 ? 'día' : 'días'}`); lockRender(); };
  return h('div.fsub', h('span.lbl', `Copiar ${what} a otros días`), g, btn('', 'Copiar a los días marcados', run, 'copy', { style: 'align-self:flex-start' }));
}
function routineView({ today: t }) {
  S.day ||= dow(t); const n = S.day, r = F.routineOf(db, n), i = F.dayInfo(db, t, t), c = i.parts.ej, now = F.routineOf(db, dow(t)), kt = 'f-tit' + n, has = d => F.routineOf(db, d).items.length > 0, full = d => has(d) || !!(drafts['f-tit' + d] ?? F.routineOf(db, d).title).trim(), live = () => F.routineOf(db, n);
  const save = (d, p) => store.put('frut', String(d), { dow: d, ...p }), title = () => (drafts[kt] ?? live().title).trim();
  const saveTitle = () => { if (drafts[kt] === undefined) return; const v = title(); forget(kt); if (v !== live().title) { save(n, { title: v }); toast('Título guardado'); } };
  const add = () => { const v = (drafts['f-ej'] || '').trim(); if (!v) throw new Error('Escribe el ejercicio.'); const l = live().items; if (l.some(x => F.same(x, v))) throw new Error('Ese ejercicio ya está en la lista.'); if (l.length >= 100) throw new Error('Llegaste al máximo de ejercicios por día.'); save(n, { title: title(), items: [...l, v] }); A.planChanged(); forget('f-ej', kt); refocus('f-ej'); };
  const drop = k => { const x = r.items[k]; save(n, { items: live().items.filter(y => y !== x) }); A.planChanged(); toast('Ejercicio quitado', { action: ['Deshacer', safe(() => { const l = live().items; if (!l.includes(x)) save(n, { items: l.toSpliced(k, 0, x) }); A.planChanged(); })] }); };
  const mark = x => { const l = (db.idx('fday', t)?.ej || []).filter(y => now.items.includes(y)); A.touchDay(t, { ej: toggle(l, x) }); };
  return [top('Rutina', 'Lo que entrenas hoy y tu semana completa.'), h('div.grid.fgrid',
    h('section.card', head(`Hoy, ${dayName(dow(t))}`, now.title && h('span.tag.acc', now.title)), c[1] ? [bar(c[0] / c[1] * 100, { label: 'Ejercicios' }), h('p.small.muted', { style: 'margin:8px 0 2px' }, many(c, 'ejercicio hecho', 'ejercicios hechos')), now.items.map(x => tick(i.ej.includes(x), x, '', () => mark(x)))] : empty('moon', 'Hoy no tienes rutina', 'Puede ser tu día de descanso: no baja tu porcentaje.')),
    h('section.card.form', head('Editar mi rutina'), dayPicker(has), field('Título', draft('input', kt, r.title, { type: 'text', maxlength: 80, placeholder: 'Pecho y tríceps', onkeydown: onEnter(saveTitle), onblur: () => setTimeout(safe(() => { if (document.activeElement?.dataset.fk !== kt) saveTitle(); })) })),
      h('div.field', h('span.lbl', 'Ejercicios'), h('div.addrow', { style: 'flex-wrap:nowrap' }, draft('input', 'f-ej', '', { type: 'text', maxlength: 200, placeholder: 'Press banca 4x10', 'aria-label': 'Ejercicio nuevo', onkeydown: onEnter(add) }), btn('.soft', 'Agregar', add, 'plus')), h('div', r.items.length ? r.items.map((x, k) => h('div.do', h('span.n', k + 1), h('b.grow', x), h('button.icon-btn', { type: 'button', 'aria-label': `Quitar ${x}`, onclick: safe(() => drop(k)) }, icon('x', 18)))) : h('p.muted.small', { style: 'padding:8px 0' }, 'Sin ejercicios. Agrega el primero arriba.'))),
      copier('esta rutina', full, { read: () => { const l = live().items; if (!l.length) throw new Error('Agrega los ejercicios primero.'); return { title: title(), items: l }; }, save: saveTitle, write: (d, x) => { save(d, x); forget('f-tit' + d); } }),
      (has(n) || r.title) && btn('.ghost.danger', `Eliminar la rutina del ${dayName(n)}`, async () => { if (await confirmBox('Eliminar rutina', `Se elimina la rutina del ${dayName(n)}. Los días que ya registraste no cambian.`, 'Eliminar', true)) { const old = live(); save(n, { title: '', items: [] }); forget(kt); A.planChanged(); toast('Rutina eliminada', { action: ['Deshacer', safe(() => { const c = live(); save(n, { title: c.title || old.title, items: [...old.items, ...c.items.filter(x => !old.items.includes(x))].slice(0, 100) }); A.planChanged(); })] }); } }, 'trash', { style: 'align-self:flex-start' })))];
}
const MKEYS = [...MEALS.map(([k]) => k), 'notas'];
function mealsView({ today: t }) {
  S.day ||= dow(t); const n = S.day, m = F.mealsOf(db, n), i = F.dayInfo(db, t, t), c = i.parts.com, now = F.mealsOf(db, dow(t)), k = (x, d = n) => `f-${x}${d}`, has = d => F.mealKeys(F.mealsOf(db, d)).length > 0, any = MKEYS.some(x => (m[x] || '').trim()), full = d => MKEYS.some(x => (drafts[k(x, d)] ?? F.mealsOf(db, d)[x] ?? '').trim());
  // Solo se envía lo que cambió: si otro dispositivo editó otra comida del mismo día, se conservan las dos.
  const save = (d, p) => { const cur = F.mealsOf(db, d), l = Object.entries(p).filter(([x, v]) => v !== (cur[x] || '')); if (l.length) store.put('fcom', String(d), { dow: d, ...Object.fromEntries(l) }); forget(...MKEYS.map(x => k(x, d))); }, read = () => { const cur = F.mealsOf(db, n); return Object.fromEntries(MKEYS.map(x => [x, (drafts[k(x)] ?? cur[x] ?? '').trim()])); }, dirty = MKEYS.some(x => drafts[k(x)] !== undefined && drafts[k(x)].trim() !== (m[x] || ''));
  const keys = F.mealKeys(now), mark = x => A.touchDay(t, { com: toggle((db.idx('fday', t)?.com || []).filter(y => keys.includes(y)), x) });
  return [top('Comida', 'Lo que comes hoy y el plan de tu semana.'), h('div.grid.fgrid',
    h('section.card', head(`Hoy, ${dayName(dow(t))}`), c[1] ? [bar(c[0] / c[1] * 100, { label: 'Comidas' }), h('p.small.muted', { style: 'margin:8px 0 2px' }, many(c, 'comida cumplida', 'comidas cumplidas')), keys.map(x => tick(i.com.includes(x), MEAL_NAMES[x], now[x], () => mark(x)))] : empty('cup', 'Hoy no tienes plan de comida', 'Escríbelo en el editor cuando quieras.'),
      (now.notas || '').trim() && h('div.advice', { style: 'margin-top:12px' }, h('div.aic', icon('note', 18)), h('div.grow', h('p', 'Notas'), h('small', { style: 'margin-bottom:0;white-space:pre-wrap' }, now.notas)))),
    h('section.card.form', head('Editar mi plan'), dayPicker(has), [...MEALS, ['notas', 'Notas']].map(([x, l]) => field(l, draft('textarea', k(x), m[x], { rows: 2, maxlength: 2000, style: 'min-height:58px', placeholder: x === 'notas' ? 'Suplementos, agua, qué evitar…' : null }))), dirty && h('p.small', { style: 'color:var(--warn)' }, `Tienes cambios sin guardar en el ${dayName(n)}.`),
      btn('.primary', `Guardar el ${dayName(n)}`, () => { save(n, read()); A.planChanged(); toast(`Plan del ${dayName(n)} guardado`); lockRender(); }, 'check', { style: 'align-self:flex-start' }),
      copier('este plan', full, { read: () => { const x = read(); if (!MKEYS.some(y => x[y])) throw new Error('Escribe el plan primero.'); return x; }, save: () => save(n, read()), write: save }),
      any && btn('.ghost.danger', `Eliminar el plan del ${dayName(n)}`, async () => { if (await confirmBox('Eliminar plan', `Se elimina el plan del ${dayName(n)}. Los días que ya registraste no cambian.`, 'Eliminar', true)) { const old = Object.fromEntries(MKEYS.map(x => [x, m[x] || ''])); save(n, Object.fromEntries(MKEYS.map(x => [x, '']))); A.planChanged(); toast('Plan eliminado', { action: ['Deshacer', safe(() => { const c = F.mealsOf(db, n); save(n, Object.fromEntries(Object.entries(old).filter(([x]) => !(c[x] || '').trim()))); A.planChanged(); })] }); } }, 'trash', { style: 'align-self:flex-start' })))];
}

// ── Medidas
const measureIn = (k, p) => h('input', { type: 'text', inputmode: 'decimal', maxlength: 6, ...p });
const unit = (v, un) => v === null || v === undefined ? '—' : [num(v), h('small', ' ' + un)];
function takeSheet(x, t) {
  const f = h('input', { type: 'date', value: x.date, max: t }), I = Object.fromEntries(FIELDS.map(([k]) => [k, measureIn(k, { value: x[k] === null ? '' : String(x[k]).replace('.', ',') })]));
  const save = () => { if (!f.value || f.value > t) throw new Error('Elige una fecha que ya haya llegado.'); const p = { date: f.value }; for (const [k, n] of FIELDS) p[k] = F.readMeasure(I[k].value, n); if (!FIELDS.some(([k]) => p[k] !== null)) throw new Error('Escribe al menos una medida.'); store.put('medida', x.id, p); sh.close(); toast('Medidas actualizadas'); };
  const sh = sheet({ title: 'Corregir esta toma', guard: true, body: h('div.form', field('Fecha', f), h('div.frow', FIELDS.map(([k, n, un]) => field(`${n} (${un})`, I[k]))), x.note && h('p.small.muted', x.note)), foot: [btn('.ghost.danger', 'Eliminar', () => { sh.close(); A.removeWithUndo('medida', x.id, 'Toma eliminada'); }, 'trash', { style: 'margin-right:auto' }), btn('', 'Cancelar', () => sh.close()), btn('.primary', 'Guardar', save)] });
}
function measuresView({ today: t }) {
  const M = F.takes(db), last = M.at(-1), W = M.filter(x => x.peso !== null), ps = W.map(x => x.peso), mine = M.find(x => x.date === t && !x.id.startsWith('rf-')), fk = k => 'f-m-' + k;
  const save = () => { const p = {}; for (const [k, n] of FIELDS) { const v = F.readMeasure(drafts[fk(k)], n); if (v !== null) p[k] = v; } if (!p.peso && !mine?.peso) throw new Error('Escribe al menos el peso.'); if (!Object.keys(p).length) throw new Error('Escribe la medida que quieres cambiar.'); if (mine) store.put('medida', mine.id, p); else store.create('medida', { date: t, ...p }); forget(...FIELDS.map(([k]) => fk(k))); toast(mine ? 'Medidas de hoy actualizadas' : 'Medidas guardadas'); lockRender(); };
  const row = ([k, n, un]) => { const c = F.change(M, k); return h('tr', h('td', n), h('td.n', c.a === null ? '—' : num(c.a)), h('td.n', c.b === null ? '—' : num(c.b)), h('td.n', c.d === null ? '—' : h('span.' + c.tone, `${c.d > 0 ? '+' : c.d < 0 ? '−' : ''}${num(Math.abs(c.d))} ${un}`))); };
  return [top('Medidas', 'Cómo cambia tu cuerpo, toma a toma.'), h('div.banner', icon('alert', 18), h('span', 'Tómalas siempre en ayunas y sin haber entrenado.')), h('div.grid.fgrid',
    h('div.col', { style: 'gap:16px' }, h('section.card', head('Evolución del peso', ps.length > 0 && h('b.num', `${num(ps.at(-1))} kg`)), ps.length > 1 ? [line(W.map(x => ({ label: fmt.short(x.date), v: x.peso, tip: `${fmt.full(x.date)}: ${num(x.peso)} kg` })), { min: Math.min(...ps) - .5, max: Math.max(...ps) + .5, height: 150 }), h('p.small.muted', { style: 'margin-top:8px' }, `De ${num(ps[0])} a ${num(ps.at(-1))} kg desde el ${fmt.full(W[0].date)}.`)] : h('p.muted.small', 'Registra el peso al menos dos veces para ver la gráfica.')),
      h('section.card', head('Cambio desde el inicio'), M.length > 1 ? h('table.tbl', h('thead', h('tr', h('th', 'Medida'), h('th.n', 'Inicio'), h('th.n', 'Última'), h('th.n', 'Cambio'))), h('tbody', FIELDS.map(row))) : h('p.muted.small', 'Con una segunda toma verás cuánto cambió cada medida.')),
      h('section.card', head('Última toma', last && h('span.tiny', fmt.full(last.date))), last ? h('div.cells', FIELDS.map(([k, n, un]) => h('div.cell', h('b', unit(last[k], un)), h('span', n)))) : h('p.muted.small', 'Todavía no hay medidas.'))),
    h('div.col', { style: 'gap:16px' }, h('section.card.form', head('Registrar medidas'), mine && h('p.small.muted', 'Ya registraste medidas hoy. Escribe solo lo que quieras cambiar.'), h('div.frow', FIELDS.map(([k, n, un, how]) => field(`${n} (${un})`, draft('input', fk(k), '', { type: 'text', inputmode: 'decimal', maxlength: 6, placeholder: mine && mine[k] !== null ? num(mine[k]) : null, onkeydown: onEnter(save) }), how))), btn('.primary', 'Guardar medidas', save, 'check', { style: 'align-self:flex-start' })),
      M.length > 0 && h('section.card', head('Historial completo'), h('p.tiny', { style: 'margin:-6px 0 6px' }, h('span.only-m', 'Desliza la tabla hacia los lados. '), 'Toca una fecha para corregirla.'), h('div.scrollx', { tabindex: 0, role: 'region', 'aria-label': 'Historial de medidas' }, h('table.tbl', h('thead', h('tr', h('th', 'Fecha'), FIELDS.map(([, n]) => h('th.n', n)))), h('tbody', [...M].reverse().map(x => h('tr', h('td', h('button.linkish', { type: 'button', onclick: () => takeSheet(x, t) }, x.date.slice(0, 4) === t.slice(0, 4) ? fmt.short(x.date) : fmt.full(x.date))), FIELDS.map(([k]) => h('td.n', x[k] === null ? '—' : num(x[k])))))))))))];
}

// ── Fotos. Viven en el espacio privado de la cuenta; en el dispositivo solo están en memoria mientras el módulo está abierto.
const urls = new Map(); let gen = 0;
lock.whenLocked(() => { gen++; for (const u of urls.values()) if (typeof u === 'string') URL.revokeObjectURL(u); urls.clear(); S.editing = false; S.sel = null; S.cmp = null; document.querySelector('.lupa')?.remove(); });
function load(f, owner) {
  const had = urls.get(f.file.id); if (had) return had; const g = gen;
  const p = api.fileBlob(f.file, owner).then(b => { if (g !== gen) throw new Error('bloqueado'); const u = URL.createObjectURL(new Blob([b], { type: 'image/jpeg' })); urls.set(f.file.id, u); return u; }).catch(e => { if (g === gen) urls.delete(f.file.id); throw e; });
  urls.set(f.file.id, p); return p;
}
function frame(f, label, owner) {
  const box = h('span.foto', h('span.foto-w8', icon('eye', 22)), label && h('span.fcap', label)), put = u => { const im = h('img', { src: u, alt: label || fmt.full(f.date), onerror: () => im.replaceWith(h('span.foto-w8', 'No se pudo mostrar esta foto')) }); box.querySelector('.foto-w8')?.replaceWith(im); };
  const u = load(f, owner); if (typeof u === 'string') put(u); else u.then(put, e => { const w = box.querySelector('.foto-w8'); if (w) w.textContent = e.network || !navigator.onLine ? 'Necesitas conexión para verla' : e.message === 'bloqueado' ? '' : e.message; }); return box;
}
/** Foto que se amplía al tocarla. `owner`: de quién es, si la mira su entrenador. */
export const photo = (f, label, owner) => h('div.foto-w', h('button', { type: 'button', 'aria-label': `Ampliar ${label}`, onclick: () => zoom(f, label, owner) }, frame(f, label, owner)));
function zoom(f, label, owner) {
  const from = document.activeElement, close = () => { d.close(); }, d = h('dialog.lupa', { 'aria-label': label, onclick: close, onclose: () => { d.remove(); from?.focus?.({ preventScroll: true }); } }, h('p', `${label} · ${fmt.full(f.date)}`), frame(f, null, owner), h('button.icon-btn', { type: 'button', 'aria-label': 'Cerrar foto' }, icon('x')));
  document.body.append(d); d.showModal();
}
export const shrink = file => new Promise((ok, no) => {
  const u = URL.createObjectURL(file), im = new Image(), end = fn => v => { URL.revokeObjectURL(u); fn(v); };
  im.onload = () => { const k = Math.min(1, 900 / Math.max(im.naturalWidth, im.naturalHeight)), c = document.createElement('canvas'); c.width = Math.max(1, Math.round(im.naturalWidth * k)); c.height = Math.max(1, Math.round(im.naturalHeight * k)); c.getContext('2d').drawImage(im, 0, 0, c.width, c.height); c.toBlob(b => b ? end(ok)(b) : end(no)(new Error('No se pudo preparar la foto.')), 'image/jpeg', .72); };
  im.onerror = () => end(no)(new Error('No se pudo abrir esa imagen. Prueba con otra foto.')); im.src = u;
});
/** `cam` abre la cámara: el selector de fotos de Android 14 o posterior solo muestra la galería. */
const TOUCH = globalThis.matchMedia?.('(pointer: coarse)').matches;
function pick(angle, cam) {
  if (!navigator.onLine) throw new Error('Necesitas conexión para subir fotos.');
  const back = () => { if (!document.hidden) setTimeout(end, 4000); }, end = () => { document.removeEventListener('visibilitychange', back); lock.pickEnd(); };
  const i = h('input', { type: 'file', accept: 'image/*', ...(cam ? { capture: 'environment' } : {}), hidden: true, oncancel: () => { end(); i.remove(); } });
  i.onchange = safe(async () => {
    end(); const file = i.files[0]; i.remove(); if (!file) return; S.busy = true; lockRender();
    try { const b = await shrink(file), saved = await api.upload(Object.assign(b, { name: `${angle}.jpg` })), date = A.today(), first = !F.before(db, angle), rec = store.create('foto', { kind: first ? 'antes' : 'prog', angle, date, file: saved }); if (lock.isOpen()) urls.set(saved.id, URL.createObjectURL(b)); if (!first) S.cmp = rec.id; toast(first ? 'Esta es tu foto de Antes' : 'Foto guardada'); }
    finally { S.busy = false; lockRender(); }
  });
  document.body.append(i); document.addEventListener('visibilitychange', back); lock.pickStart(); i.click();
}
async function dropPhoto(f) {
  const next = f.id === F.before(db, f.angle)?.id ? F.progress(db, f.angle)[0] : null; // puede haber dos «Antes» (dos dispositivos, o la propia y la de RETOFIT): solo cuenta el primero
  if (!await confirmBox('Quitar foto', `Se elimina ${f.kind === 'antes' ? 'tu foto de Antes' : 'la foto'} del ${fmt.full(f.date)}. No se puede deshacer.${next ? ` La del ${fmt.full(next.date)} pasa a ser tu Antes.` : ''}`, 'Quitar', true)) return;
  if (!navigator.onLine) throw new Error('Necesitas conexión para quitar una foto.');
  await api.removeFile(f.file.id); store.remove('foto', f.id); if (next) store.put('foto', next.id, { kind: 'antes' }); const u = urls.get(f.file.id); if (typeof u === 'string') URL.revokeObjectURL(u); urls.delete(f.file.id); S.cmp = null; toast('Foto eliminada');
}
function photosView() {
  const a = S.angle, tabs = h('div', { style: 'margin-bottom:16px' }, seg([...ANGLES.map(([k, n]) => [k, n]), ['todas', 'Las 3']], a, v => { S.angle = v; S.cmp = null; lockRender(); }, 'Ángulo')), title = top('Fotos', 'Tu antes y tu ahora, lado a lado.');
  if (a === 'todas') {
    const B = ANGLES.map(([k]) => F.before(db, k)), N = ANGLES.map(([k]) => F.progress(db, k).at(-1) || null), f0 = B.filter(Boolean).map(f => f.date).sort()[0], f1 = N.filter(Boolean).map(f => f.date).sort().at(-1);
    const row = (label, l) => h('div', h('span.lbl', label), h('div.trio', l.map((f, i) => f ? h('button', { type: 'button', 'aria-label': `Ampliar ${label}, ${ANGLES[i][1]}`, onclick: () => zoom(f, `${label} · ${ANGLES[i][1]}`) }, frame(f, ANGLES[i][1])) : h('span.foto.none', h('span', ANGLES[i][1], h('br'), 'Sin foto')))));
    return [title, tabs, h('section.card.form', { style: 'max-width:760px' }, head('Antes y ahora', f0 && f1 && h('span.tag.acc', `${diffDays(f0, f1)} días`)), row('Antes', B), row('Ahora', N), h('p.tiny', 'Toca una foto para verla grande.'))];
  }
  const word = ANGLES.find(([k]) => k === a)[2], b = F.before(db, a), P = F.progress(db, a), c = P.find(f => f.id === S.cmp) || P.at(-1), up = () => pick(a);
  const put = (f, label) => h('div.foto-w', h('button', { type: 'button', 'aria-label': `Ampliar ${label}`, onclick: () => zoom(f, label) }, frame(f, label)), h('button.quit', { type: 'button', 'aria-label': `Quitar ${label}`, onclick: safe(() => dropPhoto(f)) }, 'Quitar'));
  return [title, tabs, h('div.grid.fgrid', h('section.card.form', h('div.duo', b ? put(b, `Antes · ${fmt.short(b.date)}`) : h('button.foto.none', { type: 'button', disabled: S.busy, onclick: safe(up) }, h('span', icon('upload', 24), h('br'), 'Toca para subir tu foto de Antes')), c ? put(c, fmt.short(c.date)) : h('span.foto.none', h('span', b ? 'Aquí verás tu progreso' : 'Primero sube tu Antes'))),
    b && c && h('p', h('b', diffDays(b.date, c.date) === 1 ? '1 día de diferencia' : `${diffDays(b.date, c.date)} días de diferencia`), h('span.muted', ` · del ${fmt.short(b.date)} al ${fmt.short(c.date)}`)), btn('.primary', S.busy ? 'Subiendo la foto…' : b ? `Subir la foto de hoy ${word}` : `Empezar: subir mi foto ${word} del día 1`, up, 'upload', { disabled: S.busy }), TOUCH && btn('', 'Tomar foto con la cámara', () => pick(a, true), 'camera', { disabled: S.busy }), h('p.tiny', b ? 'Cada foto nueva queda con su fecha y no borra las anteriores.' : 'La foto que subas hoy queda como tu Antes.')),
    h('section.card', head('Elige con qué fecha comparar', P.length > 0 && h('span.tag', P.length)), P.length ? h('div.tira', P.map(f => h('button' + (f === c ? '.on' : ''), { type: 'button', 'aria-pressed': String(f === c), onclick: () => { S.cmp = f.id; lockRender(); } }, frame(f), fmt.short(f.date)))) : h('p.muted.small', 'Todavía no hay fotos de progreso en este ángulo.'), h('p.tiny', { style: 'margin-top:10px' }, 'Fotos de cuerpo completo, en ayunas y sin haber entrenado.')))];
}

let lockRender = () => {};
export const drawWith = fn => { lockRender = fn; };
const guard = view => ctx => { lockRender = ctx.render; return lock.isOpen() ? h('div', view(ctx)) : lock.pinView(); };
export const fisico = guard(challengeView), rutina = guard(routineView), comida = guard(mealsView), medidas = guard(measuresView), fotos = guard(photosView);
/** Al salir de una pantalla se olvida qué día se estaba editando. */
export const leave = () => { S.day = null; S.month = null; S.sel = null; S.editing = false; };
/** Tarjeta de la pantalla Hoy: solo el día y el porcentaje, porque queda fuera del PIN. */
export function todayCard(t) {
  const r = F.challenge(db), c = r && F.challengeDay(r, t), i = F.dayInfo(db, t, t);
  return h('section.card', head('Cambio físico', h('b.num', pctText(i.pct))), h('p.small.muted', { style: 'margin:-6px 0 10px' }, !r ? 'Sin reto activo' : c.over ? 'Reto terminado' : `Día ${c.n} de ${r.days}`), bar(i.pct, { label: 'Cambio físico hoy' }), h('button.btn.sm', { type: 'button', style: 'margin-top:14px', onclick: () => go('fisico') }, icon('lock', 15), 'Abrir'));
}
