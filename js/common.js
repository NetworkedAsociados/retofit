// Piezas compartidas por las vistas: fila de actividad, menú de acciones, hojas de decisión.
import { h, icon, sheet, toast, menu, field, chips, seg, safe, confirmBox, bar } from './ui.js';
import * as store from './store.js';
import { db } from './store.js';
import * as A from './actions.js';
import { fmt, addDays, diffDays } from './domain/dates.js';
import { instance, nextRoom, byId, blockers } from './domain/tasks.js';
import { splitParts } from './domain/plan.js';
import { IMPORTANCE, REASONS, moduleOn } from './domain/schema.js';

export const HUES = ['#257de0', '#f47230', '#00b894', '#f2a600', '#ee7fac', '#008a17', '#6a4ce2', '#ec4647', '#8a6d3b', '#5b7083', '#0aa5c2', '#b0469c'];
export const areaOf = id => byId(db, 'area', id);
export const areaColor = id => { const a = areaOf(id); return a ? HUES[a.hue % HUES.length] : 'var(--ink3)'; };
export const areaTag = id => { const a = areaOf(id); return a && h('span', h('i.dot', { style: { background: HUES[a.hue % HUES.length] } }), a.name); };
export const on = m => moduleOn(store.settings(), m);
export const go = to => { location.hash = '#/' + to; };
let editor; export const setEditors = e => { editor = e; }; export const edit = (type, rec, opts) => editor[type](rec, opts);

export function taskRow(i, { showDate, compact, top } = {}) {
  const t = i.task, today = A.today(), late = !i.done && i.date && i.date < today && !i.occ, wait = !i.done && blockers(db, t)[0];
  const sub = t.subtasks.length ? `${t.subtasks.filter(s => s.done).length}/${t.subtasks.length}` : null;
  return h('div.task' + (i.done ? '.done' : ''), { data: { key: i.key } },
    h('button.ck.p' + t.importance + (i.done ? '.on' : ''), { type: 'button', role: 'checkbox', 'aria-checked': String(i.done), 'aria-label': (i.done ? 'Marcar pendiente: ' : 'Completar: ') + t.title, onclick: safe(() => A.setDone(i.key, !i.done)) }, icon('check', 15)),
    h('div.body', { role: 'button', tabindex: 0, onclick: () => edit('task', t, { key: i.key }), onkeydown: e => { if (e.key === 'Enter') edit('task', t, { key: i.key }); } }, h('div.title', t.title),
      !compact && h('div.meta', (i.time || showDate) && h('span.when' + (late ? '.late' : ''), showDate && i.date ? fmt.rel(i.date, today) : '', i.time ? ' ' + fmt.time(i.time) : ''), h('span', fmt.dur(i.duration)), t.importance >= 3 && h('span', icon('flag', 13), IMPORTANCE[t.importance]), areaTag(t.areaId), t.goalId && byId(db, 'goal', t.goalId) && h('span', icon('target', 13), byId(db, 'goal', t.goalId).name), t.repeat && h('span', icon('repeat', 13), 'Se repite'), sub && h('span', icon('list', 13), sub), t.postponed >= 2 && h('span.late', `Aplazada ${t.postponed}×`), t.status === 'delegated' && h('span', icon('users', 13), t.delegatedTo || 'Delegada'), t.status === 'paused' && h('span', 'En pausa'), wait && h('span', icon('lock', 13), `Espera: ${wait.title}`), t.files.length > 0 && h('span', icon('clip', 13), t.files.length))),
    top, h('button.icon-btn', { type: 'button', 'aria-label': 'Más acciones', onclick: e => taskMenu(e.currentTarget, i) }, icon('more')));
}
export function taskMenu(anchor, i) {
  const t = i.task;
  menu(anchor, [!i.done && on('focus') && ['Concentrarme en esto', 'timer', () => { sessionStorage.setItem('cenit.focus', i.key); go('focus'); }], ['Editar', 'edit', () => edit('task', t, { key: i.key })], !i.done && ['Reprogramar', 'calendar', () => reschedule(i.key)], !i.done && !i.occ && ['Dividir en partes', 'split', () => splitSheet(t.id)], !i.done && !i.occ && ['Delegar', 'users', () => delegateSheet(t.id)], !i.occ && ['Duplicar', 'copy', () => { A.duplicate(t.id); toast('Actividad duplicada'); }], i.occ && !i.done && ['Omitir solo esta vez', 'minus', () => A.skip(i.key)], ['Eliminar' + (t.repeat ? ' toda la serie' : ''), 'trash', () => A.removeWithUndo('task', t.id, 'Actividad eliminada'), true]]);
}
/** Reprogramar con sugerencia del próximo día con espacio real y motivo opcional. */
export function reschedule(key) {
  const i = instance(db, key); if (!i) return; const today = A.today(), s = store.settings(); let reason = '';
  const room = nextRoom(db, s, addDays(today, i.date === today || !i.date || i.date < today ? 1 : 0), i.duration);
  const d = h('input', { type: 'date', value: room }), tm = h('input', { type: 'time', value: i.time || '' });
  const pick = v => { d.value = v; };
  const sh = sheet({ title: 'Reprogramar', body: h('div.form', h('p.muted', `«${i.task.title}»`), h('div.chips', [['Hoy', today], ['Mañana', addDays(today, 1)], [`Con espacio: ${fmt.day(room)}`, room], ['Próxima semana', addDays(today, 7)]].filter(([, v]) => v !== i.date).map(([l, v]) => h('button.chip', { type: 'button', onclick: () => pick(v) }, l))), h('div.frow', field('Fecha', d), field('Hora (opcional)', tm)),
    i.date && i.date <= today && h('div.field', h('span.lbl', '¿Qué lo impidió? (opcional, mejora tus recomendaciones)'), chips(REASONS, null, v => { reason = v || ''; }, { clear: true }))),
    foot: [h('button.btn.ghost', { type: 'button', onclick: safe(() => { A.move(key, null, null, reason); sh.close(); toast('Quedó sin fecha'); }) }, 'Quitar fecha'), h('button.btn.primary', { type: 'button', onclick: safe(() => { if (!d.value) throw new Error('Elige una fecha.'); A.move(key, d.value, tm.value || null, reason); sh.close(); toast(`Reprogramada para ${fmt.rel(d.value, today)}`); }) }, 'Reprogramar')] });
}
export function splitSheet(id) {
  const t = byId(db, 'task', id); if (!t) return; let parts = splitParts(t); const box = h('div.col');
  const draw = () => box.replaceChildren(...parts.map((p, k) => h('div.sub', h('input', { type: 'text', value: p.title, 'aria-label': `Parte ${k + 1}`, oninput: e => { p.title = e.target.value; } }), h('input', { type: 'number', min: 5, max: 600, step: 5, value: p.duration, style: 'width:86px', 'aria-label': 'Minutos', oninput: e => { p.duration = +e.target.value || 15; } }), h('button.icon-btn', { type: 'button', 'aria-label': 'Quitar parte', disabled: parts.length <= 2, onclick: () => { parts.splice(k, 1); draw(); } }, icon('x', 16)))), h('button.btn.sm.ghost', { type: 'button', onclick: () => { parts.push({ title: `${t.title} (parte ${parts.length + 1})`, duration: 30 }); draw(); } }, icon('plus', 15), 'Añadir parte'));
  draw();
  const sh = sheet({ title: 'Dividir en partes más pequeñas', guard: true, body: h('div.form', h('p.muted', `«${t.title}» (${fmt.dur(t.duration)}) se reemplaza por estas partes. Heredan su objetivo, proyecto y área, y se reparten en días donde tengas espacio.`), box), foot: [h('button.btn', { type: 'button', onclick: () => sh.close() }, 'Cancelar'), h('button.btn.primary', { type: 'button', onclick: safe(() => { const ok = parts.filter(p => p.title.trim()); if (ok.length < 2) throw new Error('Deja al menos dos partes con nombre.'); A.split(id, ok.map(p => ({ title: p.title.trim(), duration: Math.max(5, Math.min(1440, Math.round(p.duration))) }))); sh.close(); toast(`Dividida en ${ok.length} partes`); }) }, 'Dividir')] });
}
export function delegateSheet(id) {
  const t = byId(db, 'task', id); if (!t) return; const who = h('input', { type: 'text', placeholder: 'Nombre de la persona', maxlength: 120, value: t.delegatedTo }), fu = h('input', { type: 'date', value: addDays(A.today(), 3) }), ck = h('input', { type: 'checkbox', checked: true });
  const sh = sheet({ title: 'Delegar', body: h('div.form', h('p.muted', `«${t.title}» dejará de ocupar tu tiempo y tu puntuación. Seguirá visible en Actividades › Delegadas.`), field('¿A quién?', who), h('label.row', ck, 'Crear un recordatorio de seguimiento'), field('Fecha del seguimiento', fu)), foot: [h('button.btn', { type: 'button', onclick: () => sh.close() }, 'Cancelar'), h('button.btn.primary', { type: 'button', onclick: safe(() => { A.delegate(id, who.value.trim(), ck.checked && fu.value ? fu.value : null); sh.close(); toast('Actividad delegada'); }) }, 'Delegar')] });
}
/** Las cinco salidas para algo que no se completó. */
export function decide(key) {
  const i = instance(db, key); if (!i) return; const t = i.task; let sh;
  const opt = (ic, title, text, fn) => h('button.advice', { type: 'button', style: 'width:100%;text-align:left', onclick: () => { sh.close(); safe(fn)(); } }, h('div.aic', icon(ic, 18)), h('div.grow', h('p', title), h('small', { style: 'margin:0' }, text)));
  sh = sheet({ title: '¿Qué hacemos con esto?', body: h('div.col', h('p.muted', `«${t.title}»${i.date ? ` · estaba para ${fmt.rel(i.date, A.today())}` : ''}${t.postponed ? ` · aplazada ${t.postponed} ${t.postponed === 1 ? 'vez' : 'veces'}` : ''}`),
    opt('calendar', 'Reprogramarla', 'Elige un día donde de verdad haya espacio.', () => reschedule(key)), !i.occ && opt('split', 'Dividirla', 'Partes pequeñas son más fáciles de empezar.', () => splitSheet(t.id)), !i.occ && opt('users', 'Delegarla', 'Si otra persona puede hacerla, que salga de tu lista.', () => delegateSheet(t.id)),
    opt('flag', 'Cambiar su prioridad', `Hoy es ${IMPORTANCE[t.importance].toLowerCase()}. Quizá ya no pesa igual.`, () => prioritySheet(t.id)), i.occ ? opt('minus', 'Omitir esta vez', 'La repetición sigue; solo se salta este día.', () => A.skip(key)) : opt('trash', 'Eliminarla', 'Soltar también es decidir. Podrás deshacerlo.', () => A.removeWithUndo('task', t.id, 'Actividad eliminada'))) });
}
export function prioritySheet(id) {
  const t = byId(db, 'task', id); let imp = t.importance, urg = t.urgent;
  const sh = sheet({ title: 'Cambiar prioridad', body: h('div.form', h('div.field', h('span.lbl', 'Importancia'), seg(Object.entries(IMPORTANCE).map(([k, v]) => [+k, v]), imp, v => { imp = v; }, 'Importancia')), h('div.field', h('span.lbl', 'Urgencia'), seg([[null, 'Automática'], [true, 'Urgente'], [false, 'No urgente']], urg, v => { urg = v; }, 'Urgencia'), h('small.hint', 'Automática: es urgente si vence en dos días o menos.'))), foot: [h('button.btn.primary', { type: 'button', onclick: safe(() => { store.put('task', id, { importance: imp, urgent: urg }); sh.close(); }) }, 'Guardar')] });
}
/** Lista de atrasadas, una decisión por cada una. */
export function overdueSheet(list) {
  const today = A.today(), box = h('div.col'); let sh;
  const draw = () => { const live = list.map(t => byId(db, 'task', t.id)).filter(t => t && t.date && t.date < today && ['pending', 'doing', 'review'].includes(t.status)); if (!live.length) { sh?.close(); return; }
    box.replaceChildren(h('p.muted', 'No se movieron solas a hoy. Decide una por una; mover todo a hoy rara vez funciona.'), ...live.map(t => { const room = nextRoom(db, store.settings(), today, t.duration); return h('div.card.flat.tight', h('div.row.between', h('b.grow', t.title), h('span.tiny', fmt.rel(t.date, today))), h('div.row.wrap', { style: 'margin-top:8px' }, h('button.btn.sm.soft', { type: 'button', onclick: safe(() => { A.move(t.id, room, null); draw(); }) }, room === today ? 'Hoy (hay espacio)' : `${fmt.day(room)} (hay espacio)`), h('button.btn.sm', { type: 'button', onclick: () => { sh.close(); decide(t.id); } }, 'Otra decisión'), h('button.btn.sm.ghost', { type: 'button', onclick: safe(() => { A.setDone(t.id, true); draw(); }) }, 'Ya la hice'))); })); };
  sh = sheet({ title: 'Quedaron atrás', body: box }); draw();
}
export const progressLine = (pct, text, opt) => h('div.col', { style: 'gap:5px' }, h('div.row.between.small', h('span.muted', text), h('b', `${pct} %`)), bar(pct, opt));
export { confirmBox, diffDays };

/** Páginas legales, publicadas en el sitio de NetworkedAPP. Se abren aparte. */
const LEGAL = 'https://networkedapp.github.io/retodiario/';
export const legal = () => h('p.legal', [['privacidad', 'Privacidad'], ['condiciones', 'Condiciones de uso'], ['borrar-cuenta', 'Borrar mi cuenta']].map(([p, t]) => h('a', { href: `${LEGAL}${p}.html`, target: '_blank', rel: 'noopener' }, t)));
