import { h, icon, bar, head, empty, safe, seg, toast, money, menu } from '../ui.js';
import * as store from '../store.js';
import { db } from '../store.js';
import * as A from '../actions.js';
import { fmt, diffDays } from '../domain/dates.js';
import { projectState } from '../domain/goals.js';
import { instance, byId } from '../domain/tasks.js';
import { IMPORTANCE } from '../domain/schema.js';
import { taskRow, edit, go, areaTag, confirmBox } from '../common.js';

const ST = [['pending', 'Pendiente'], ['doing', 'En proceso'], ['review', 'En revisión'], ['done', 'Completado'], ['paused', 'En pausa']];
let view = 'list', tview = 'board';
/** Tablero genérico: arrastrar en escritorio; selector «Mover a» siempre disponible (táctil y teclado). */
function kanban(items, colOf, onMove, card, onAdd) {
  return h('div.kan', ST.map(([k, name]) => { const l = items.filter(x => colOf(x) === k), el = h('section.kcol', { 'aria-label': name, ondragover: e => { e.preventDefault(); el.classList.add('over'); }, ondragleave: () => el.classList.remove('over'), ondrop: safe(e => { e.preventDefault(); el.classList.remove('over'); const id = e.dataTransfer.getData('text/plain'), x = items.find(i => i.id === id); if (x && colOf(x) !== k) onMove(x, k); }) },
    h('h3', h('span', name), h('span', l.length)), l.map(x => h('div.kcard', { draggable: 'true', ondragstart: e => e.dataTransfer.setData('text/plain', x.id) }, card(x), h('select', { 'aria-label': 'Mover a', style: 'min-height:30px;padding:2px 6px;font-size:12px', value: k, onchange: safe(e => onMove(x, e.target.value)) }, ST.map(([v, n]) => h('option', { value: v }, n))))), onAdd && k !== 'done' && h('button.btn.sm.ghost', { type: 'button', onclick: () => onAdd(k) }, icon('plus', 15), 'Añadir')); return el; }));
}
const moveProject = (p, status) => store.put('project', p.id, { status, doneDate: status === 'done' ? A.today() : null });
function moveTask(x, status) { if (status === 'done') A.setDone(x.id, true); else store.put('task', x.id, { status, doneAt: null, doneDate: null }); }
const alerts = s => s.alerts.map(([tone, text]) => h('span.tag.' + tone, text));
function pcard(p, t, compact) {
  const s = projectState(db, p, t);
  return h('a', { href: '#/projects/' + p.id, style: 'text-decoration:none;color:inherit;display:block' }, h('div.row.between', h('b.grow', p.name), !compact && h('span.tag', ST.find(x => x[0] === p.status)[1])), h('div.row.wrap.tiny', { style: 'margin:3px 0 8px' }, p.due && h('span', `Entrega ${fmt.rel(p.due, t)}`), areaTag(p.areaId), h('span', `${s.tasks.filter(x => x.status === 'done').length}/${s.tasks.length} actividades`)), bar(s.pct, { label: p.name, tone: p.status === 'done' ? 'good' : null }),
    h('div.row.wrap', { style: 'margin-top:8px' }, alerts(s)), s.live && s.next && h('div.small.muted.clip', { style: 'margin-top:6px' }, 'Siguiente: ', h('b', s.next.text)));
}
function detail(ctx, p) {
  const t = ctx.today, s = projectState(db, p, t), g = byId(db, 'goal', p.goalId), left = p.due ? diffDays(t, p.due) : null;
  const add = (status = 'pending') => edit('task', null, { init: { projectId: p.id, goalId: p.goalId, areaId: p.areaId, status } });
  const toggleM = m => safe(() => store.put('project', p.id, { milestones: p.milestones.map(x => x.id === m.id ? { ...x, done: !x.done } : x) }))();
  const tcard = x => [h('button', { type: 'button', style: 'text-align:left;font-weight:500', onclick: () => edit('task', x) }, x.title), h('div.row.wrap.tiny', x.date && h('span', fmt.rel(x.date, t)), h('span', fmt.dur(x.duration)), x.importance >= 3 && h('span', IMPORTANCE[x.importance]), x.subtasks.length > 0 && h('span', `${x.subtasks.filter(y => y.done).length}/${x.subtasks.length}`))];
  return h('div.col', { style: 'gap:16px' }, h('div.page-head', h('div', h('button.linkish', { type: 'button', onclick: () => go('projects') }, '← Proyectos'), h('h1', p.name), h('p', ST.find(x => x[0] === p.status)[1], p.due ? ` · entrega ${fmt.full(p.due)}` : '', g ? [' · ', h('a', { href: '#/goals/' + g.id }, g.name)] : '')),
    h('div.row.wrap', h('button.btn.primary', { type: 'button', onclick: () => add() }, icon('plus', 16), 'Actividad'), h('button.btn', { type: 'button', onclick: () => edit('project', p) }, icon('edit', 16), 'Editar'), h('button.icon-btn', { type: 'button', 'aria-label': 'Más', onclick: e => menu(e.currentTarget, [p.status !== 'done' && ['Marcar completado', 'check', () => { moveProject(p, 'done'); toast('Proyecto completado', { kind: 'win' }); }], p.status !== 'paused' && p.status !== 'done' && ['Poner en pausa', 'pause', () => moveProject(p, 'paused')], ['Eliminar', 'trash', async () => { if (await confirmBox('Eliminar proyecto', 'Sus actividades se conservan sin proyecto.', 'Eliminar', true)) { A.removeWithUndo('project', p.id, 'Proyecto eliminado'); go('projects'); } }, true]]) }, icon('more')))),
    s.alerts.length > 0 && h('div.row.wrap', alerts(s)), p.desc && h('p.muted', { style: 'white-space:pre-wrap;max-width:70ch' }, p.desc),
    h('div.card', h('div.stats', h('div.stat', h('b', `${s.pct} %`), h('span', 'Avance (por tiempo estimado e hitos)')), h('div.stat', h('b', left === null ? '—' : left < 0 ? `${-left} d` : `${left} d`), h('span', left === null ? 'Sin fecha de entrega' : left < 0 ? 'de retraso' : 'para la entrega')), h('div.stat', h('b', `${s.open.length}`), h('span', 'Actividades abiertas')), p.budget !== null && h('div.stat', h('b', money(p.budget, ctx.settings.currency)), h('span', 'Presupuesto'))), h('div', { style: 'margin-top:12px' }, bar(s.pct)), h('p.small', { style: 'margin-top:10px' }, s.next ? ['Próxima acción: ', h('b', s.next.text)] : s.live ? h('span', { style: 'color:var(--warn)' }, 'Sin próxima acción definida.') : '')),
    h('div.row.between', h('h2', 'Actividades'), seg([['board', 'Tablero', 'kanban'], ['list', 'Lista', 'list']], tview, v => { tview = v; ctx.render(); }, 'Vista')),
    s.tasks.length ? tview === 'board' ? kanban(s.tasks.filter(x => !['delegated'].includes(x.status)), x => x.status, moveTask, tcard, add) : h('div.card', s.tasks.sort((a, b) => (a.status === 'done') - (b.status === 'done') || ((a.date || '9') < (b.date || '9') ? -1 : 1)).map(x => taskRow(instance(db, x.id), { showDate: true }))) : h('div.card', empty('folder', 'Sin actividades todavía', 'Divide el proyecto en pasos concretos. El primero es su próxima acción.', h('button.btn.primary', { type: 'button', onclick: () => add() }, 'Añadir la primera'))),
    h('div.grid.g2', h('div.card', head('Hitos'), p.milestones.length ? p.milestones.map(m => h('div.task' + (m.done ? '.done' : ''), h('button.ck.sq' + (m.done ? '.on' : ''), { type: 'button', role: 'checkbox', 'aria-checked': String(m.done), 'aria-label': m.text, onclick: () => toggleM(m) }, icon('check', 15)), h('div.body', h('div.title', m.text), m.date && h('div.meta', h('span' + (!m.done && m.date < t ? '.late' : ''), fmt.rel(m.date, t)))))) : h('p.muted.small', 'Sin hitos. Añádelos desde Editar.')),
      h('div.card.col', head('Recursos y riesgos'), h('div', h('span.lbl', 'Recursos necesarios'), h('p.small', { style: 'white-space:pre-wrap' }, p.resources || '—')), h('div', h('span.lbl', 'Obstáculos'), h('p.small', { style: 'white-space:pre-wrap' }, p.obstacles || '—')), h('div', h('span.lbl', 'Depende de'), p.deps.length ? p.deps.map(id => byId(db, 'project', id)).filter(Boolean).map(d => h('a.row.small', { href: '#/projects/' + d.id }, icon('link', 14), d.name, d.status === 'done' ? ' (completado)' : '')) : h('p.small', '—')))));
}
export default function projects(ctx) {
  const t = ctx.today; if (ctx.id) { const p = byId(db, 'project', ctx.id); if (p) return detail(ctx, p); }
  const list = [...db.project].sort((a, b) => b.priority - a.priority || ((a.due || '9') < (b.due || '9') ? -1 : 1)), live = list.filter(p => p.status !== 'done'), fin = list.filter(p => p.status === 'done');
  return h('div.col', { style: 'gap:16px' }, h('div.page-head', h('div', h('h1', 'Proyectos'), h('p', 'Cada proyecto vivo necesita una próxima acción clara.')), h('button.btn.primary', { type: 'button', onclick: () => edit('project') }, icon('plus', 17), 'Nuevo proyecto')),
    list.length ? [seg([['list', 'Lista', 'list'], ['board', 'Tablero', 'kanban']], view, v => { view = v; ctx.render(); }, 'Vista'), view === 'board' ? kanban(list, p => p.status, moveProject, p => pcard(p, t, true)) : [h('div.grid.g2', live.map(p => h('div.card.link', pcard(p, t)))), fin.length > 0 && h('div.col', h('h2', { style: 'color:var(--ink2)' }, 'Completados'), h('div.grid.g2', fin.map(p => h('div.card.link', pcard(p, t)))))]]
      : h('div.card', empty('folder', 'Aún no tienes proyectos', 'Un proyecto reúne varias actividades hacia un resultado, con hitos y fecha de entrega. Aquí verás cuáles se atrasan o se quedan sin siguiente paso.', h('button.btn.primary', { type: 'button', onclick: () => edit('project') }, 'Crear proyecto'))));
}
