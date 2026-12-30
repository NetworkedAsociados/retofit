import { h, icon, chips, safe, head, empty, toast, menu } from '../ui.js';
import * as store from '../store.js';
import { db } from '../store.js';
import * as A from '../actions.js';
import { fmt } from '../domain/dates.js';
import { edit, on } from '../common.js';
import { KINDS } from '../forms.js';
let kind = 'idea';
const ICON = { idea: 'sparkle', task: 'check', worry: 'cloud', reminder: 'bell', note: 'note', chance: 'star', buy: 'wallet', project: 'folder' };
export default function inbox(ctx) {
  const t = ctx.today, open = db.inbox.filter(i => i.status === 'open').sort((a, b) => (a.createdAt || '') < (b.createdAt || '') ? 1 : -1), done = db.inbox.filter(i => i.status === 'done').length;
  const add = safe(v => { if (!v.trim()) return; store.create('inbox', { text: v.trim(), kind, date: t }); });
  const input = h('input', { type: 'text', maxlength: 2000, placeholder: 'Escribe lo que tengas en la cabeza y pulsa Enter', 'aria-label': 'Capturar', data: { fk: 'cap' }, onkeydown: e => { if (e.key === 'Enter') { const v = e.target.value; e.target.value = ''; add(v); } } });
  const conv = (i, type, init) => edit(type, null, { init, onSaved: r => { store.put('inbox', i.id, { status: 'done', to: { type, id: r.id } }); toast('Convertido y fuera de la bandeja'); } });
  const row = i => h('div.card.tight', h('div.row', { style: 'align-items:flex-start' }, h('span.tag', icon(ICON[i.kind], 13), KINDS.find(k => k[0] === i.kind)?.[1]), h('p.grow', { style: 'white-space:pre-wrap' }, i.text), h('span.tiny', fmt.rel((i.createdAt || t).slice(0, 10), t))),
    h('div.row.wrap', { style: 'margin-top:10px' }, h('button.btn.sm.soft', { type: 'button', onclick: () => conv(i, 'task', { title: i.text.slice(0, 300), date: i.kind === 'reminder' ? t : null }) }, icon('check', 15), 'Actividad'), on('goals') && h('button.btn.sm', { type: 'button', onclick: () => conv(i, 'goal', { name: i.text.slice(0, 200) }) }, 'Objetivo'), on('projects') && h('button.btn.sm', { type: 'button', onclick: () => conv(i, 'project', { name: i.text.slice(0, 200) }) }, 'Proyecto'),
      h('button.btn.sm', { type: 'button', onclick: e => menu(e.currentTarget, [on('habits') && ['Convertir en hábito', 'repeat', () => conv(i, 'habit', { name: i.text.slice(0, 200) })], ['Guardar como nota', 'note', () => conv(i, 'note', { title: i.text.split('\n')[0].slice(0, 60), body: i.text })], ['Eliminar', 'trash', () => A.removeWithUndo('inbox', i.id, 'Captura eliminada'), true]]) }, 'Más', icon('down', 14)),
      h('button.btn.sm.ghost', { type: 'button', title: 'Ya está resuelto o no requiere nada', onclick: safe(() => { store.put('inbox', i.id, { status: 'done' }); toast('Hecho', { action: ['Deshacer', () => store.put('inbox', i.id, { status: 'open' })] }); }) }, 'Listo, sin acción')));
  return h('div.col', { style: 'gap:16px;max-width:820px' }, h('div.page-head', h('div', h('h1', 'Bandeja'), h('p', 'Saca las cosas de tu cabeza ahora; decide qué son después.'))),
    h('div.card', h('div.quick', { style: 'box-shadow:none' }, icon('inbox', 18), input), h('div', { style: 'margin-top:10px' }, chips(KINDS, kind, v => { kind = v; }, { label: 'Tipo' }))),
    open.length ? [head(`Por procesar (${open.length})`), open.map(row)] : h('div.card', empty('inbox', 'Bandeja vacía', done ? `Has procesado ${done} ${done === 1 ? 'captura' : 'capturas'}. Mente despejada.` : 'Ideas, pendientes, preocupaciones, compras, oportunidades: todo cabe aquí. Luego lo conviertes en actividad, objetivo, proyecto, hábito o nota.')));
}
