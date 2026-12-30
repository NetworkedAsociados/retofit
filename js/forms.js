// Editores. Cada uno trabaja sobre un borrador y, al guardar, envía solo los campos que cambiaron.
import { h, icon, sheet, toast, field, chips, seg, safe, ICONS } from './ui.js';
import * as store from './store.js';
import { db } from './store.js';
import * as A from './actions.js';
import * as api from './api.js';
import { DEFAULTS, IMPORTANCE, LEVEL3, HORIZONS } from './domain/schema.js';
import { addDays, addMonths, weekEnd, monthEnd, D1, dow, fmt } from './domain/dates.js';
import { isOpen, byId } from './domain/tasks.js';
import { parseQuick } from './domain/parse.js';
import { CATS, INCOME } from './domain/finance.js';
import { HUES, on, go, setEditors } from './common.js';

const nv = v => v === '' ? null : +String(v).replace(',', '.');
const sv = v => v === '' ? null : v;
const inp = (d, k, p = {}, conv = v => v) => h(p.rows ? 'textarea' : 'input', { type: 'text', ...p, value: d[k] ?? '', oninput: e => { d[k] = conv(e.target.value); p.then?.(); } });
const sel = (d, k, opts, conv = sv, then) => h('select', { value: d[k] === null || d[k] === undefined ? '' : String(d[k]), onchange: e => { d[k] = conv(e.target.value); then?.(); } }, opts.map(([v, t]) => h('option', { value: v ?? '' }, t)));
const areas = () => [[null, 'Sin área'], ...db.area.filter(a => a.active !== false).sort((a, b) => a.order - b.order).map(a => [a.id, a.name])];
const goals = (not) => [[null, 'Ninguno'], ...db.goal.filter(g => g.status === 'active' && g.id !== not).map(g => [g.id, g.name])];
const projects = () => [[null, 'Ninguno'], ...db.project.filter(p => p.status !== 'done').map(p => [p.id, p.name])];
const diff = (a, b) => Object.fromEntries(Object.entries(b).filter(([k, v]) => k !== 'id' && JSON.stringify(v) !== JSON.stringify(a[k])));
const draftOf = (type, rec, init) => structuredClone(rec || { ...DEFAULTS[type], ...init });
/** Hoja con Guardar/Eliminar común */
function form(type, title, rec, d, body, { onSaved, label, wide, clean } = {}) {
  let sh;
  const save = safe(() => { clean?.(d); const r = rec ? (store.put(type, rec.id, diff(rec, d)), db.idx(type, rec.id)) : store.create(type, d); sh.close(); onSaved?.(r); if (!rec) toast(label || 'Guardado'); });
  sh = sheet({ title, guard: true, wide, body: h('form.form', { onsubmit: e => { e.preventDefault(); save(); } }, body, h('button', { type: 'submit', hidden: true })), foot: [rec && h('button.btn.ghost.danger', { type: 'button', style: 'margin-right:auto', onclick: () => { sh.close(); A.removeWithUndo(type, rec.id); } }, icon('trash', 16), 'Eliminar'), h('button.btn', { type: 'button', onclick: () => sh.close() }, 'Cancelar'), h('button.btn.primary', { type: 'button', onclick: save }, rec ? 'Guardar' : 'Crear')] });
  setTimeout(() => sh.querySelector('input[type=text]')?.focus(), 50); return sh;
}
function checklist(d, k, withDate) {
  const box = h('div.col', { style: 'gap:6px' }), add = h('input', { type: 'text', placeholder: 'Añadir y pulsar Enter', maxlength: 300, onkeydown: e => { if (e.key === 'Enter') { e.preventDefault(); if (add.value.trim()) { d[k] = [...d[k], { id: store.uid().slice(0, 8), text: add.value.trim(), done: false, date: null }]; add.value = ''; draw(); } } } });
  const draw = () => box.replaceChildren(...d[k].map((s, n) => h('div.sub', h('input', { type: 'checkbox', checked: s.done, 'aria-label': 'Hecho', onchange: e => { s.done = e.target.checked; } }), h('input', { type: 'text', value: s.text, maxlength: 300, 'aria-label': 'Texto', oninput: e => { s.text = e.target.value; } }), withDate && h('input', { type: 'date', value: s.date || '', style: 'width:150px', 'aria-label': 'Fecha', onchange: e => { s.date = e.target.value || null; } }), h('button.icon-btn', { type: 'button', 'aria-label': 'Quitar', onclick: () => { d[k] = d[k].filter((_, i) => i !== n); draw(); } }, icon('x', 16)))));
  draw(); return h('div.col', { style: 'gap:6px' }, box, add);
}
function task(rec, { init, onSaved } = {}) {
  const d = draftOf('task', rec, init), s = store.settings(); let rp = d.repeat ? structuredClone(d.repeat) : null;
  const contrib = h('div'), rbox = h('div.form'), fbox = h('div.col', { style: 'gap:6px' }), dbox = h('div.chips');
  const drawContrib = () => { const g = byId(db, 'goal', d.goalId); contrib.replaceChildren(g && g.target !== null ? field(`Al completarla suma al objetivo (${g.unit || 'unidades'})`, inp(d, 'contribution', { type: 'number', step: 'any', placeholder: 'Ej: 1' }, nv), `«${g.name}» se actualizará solo cuando la completes.`) : ''); };
  const drawRepeat = () => rbox.replaceChildren(field('Repetición', h('select', { value: rp?.f || '', onchange: e => { rp = e.target.value ? { f: e.target.value, every: 1, days: e.target.value === 'week' && d.date ? [dow(d.date)] : [], until: null } : null; if (rp && !d.date) { d.date = A.today(); dateI.value = d.date; } drawRepeat(); } }, [['', 'No se repite'], ['day', 'Cada día'], ['week', 'Cada semana'], ['month', 'Cada mes'], ['year', 'Cada año']].map(([v, t]) => h('option', { value: v }, t)))),
    rp && h('div.frow', field('Cada cuánto', h('input', { type: 'number', min: 1, max: 99, value: rp.every, oninput: e => { rp.every = Math.max(1, Math.min(99, +e.target.value || 1)); } }), { day: 'días', week: 'semanas', month: 'meses', year: 'años' }[rp.f]), field('Hasta (opcional)', h('input', { type: 'date', value: rp.until || '', onchange: e => { rp.until = e.target.value || null; } }))),
    rp?.f === 'week' && h('div.field', h('span.lbl', 'Días'), chips(D1.map((l, i) => [i + 1, l]), rp.days, v => { rp.days = v; }, { multi: true, label: 'Días de la semana' })));
  const drawFiles = () => fbox.replaceChildren(...d.files.map(f => h('div.row', icon('clip', 15), h('a.grow.clip', { href: '#', title: 'Descargar', onclick: safe(async e => { e.preventDefault(); await api.download(f); }) }, f.name), h('span.tiny', `${Math.max(1, Math.round(f.size / 1024))} KB`), h('button.icon-btn', { type: 'button', 'aria-label': 'Quitar archivo', onclick: () => { d.files = d.files.filter(x => x !== f); api.removeFile(f.id).catch(() => {}); drawFiles(); } }, icon('x', 16)))),
    h('label.btn.sm', icon('upload', 15), 'Adjuntar archivo', h('input', { type: 'file', hidden: true, onchange: safe(async e => { const f = e.target.files[0]; if (!f) return; if (f.size > 8 * 1024 * 1024) throw new Error('El archivo supera 8 MB.'); if (!navigator.onLine) throw new Error('Los archivos se suben con conexión. Inténtalo cuando vuelvas a estar en línea.'); const r = await api.upload(f); d.files = [...d.files, r]; drawFiles(); }) })));
  const drawDeps = () => dbox.replaceChildren(...d.deps.map(id => byId(db, 'task', id)).filter(Boolean).map(t => h('button.chip.on', { type: 'button', title: 'Quitar', onclick: () => { d.deps = d.deps.filter(x => x !== t.id); drawDeps(); } }, t.title, icon('x', 13))));
  const dateI = inp(d, 'date', { type: 'date' }, sv); drawContrib(); drawRepeat(); drawFiles(); drawDeps();
  const others = db.task.filter(t => isOpen(t) && t.id !== rec?.id && !t.repeat);
  return form('task', rec ? 'Editar actividad' : 'Nueva actividad', rec, d, [
    field('Nombre', inp(d, 'title', { maxlength: 300, required: true, placeholder: '¿Qué vas a hacer?' })),
    h('div.frow', field('Fecha', dateI), field('Hora', inp(d, 'time', { type: 'time' }, sv)), field('Duración (min)', inp(d, 'duration', { type: 'number', min: 1, max: 1440, inputmode: 'numeric' }, v => Math.round(+v) || 30))),
    h('div.field', h('span.lbl', 'Importancia'), seg(Object.entries(IMPORTANCE).map(([k, v]) => [+k, v]), d.importance, v => { d.importance = v; }, 'Importancia')),
    h('div.frow', field('Área', sel(d, 'areaId', areas())), on('goals') && field('Objetivo', sel(d, 'goalId', goals(), sv, drawContrib)), on('projects') && field('Proyecto', sel(d, 'projectId', projects()))), contrib,
    h('details.more', { open: !!(rec && (d.desc || d.subtasks.length || d.notes || d.repeat || d.due || d.files.length || d.deps.length)) }, h('summary', 'Más detalles'), h('div.form',
      field('Descripción', inp(d, 'desc', { rows: 2, maxlength: 5000 })), h('div.field', h('span.lbl', 'Subtareas'), checklist(d, 'subtasks')), rbox,
      h('div.frow', field('Fecha límite', inp(d, 'due', { type: 'date' }, sv), 'Distinta del día en que planeas hacerla.'), field('Recordatorio', sel(d, 'reminder', [[null, 'Sin recordatorio'], [0, 'A la hora'], [5, '5 min antes'], [10, '10 min antes'], [30, '30 min antes'], [60, '1 hora antes'], [1440, '1 día antes']], nv), 'Requiere hora.'), field('Estado', sel(d, 'status', [['pending', 'Pendiente'], ['doing', 'En proceso'], ['review', 'En revisión'], ['done', 'Completada'], ['paused', 'En pausa'], ['delegated', 'Delegada']]))),
      h('div.frow', h('div.field', h('span.lbl', 'Dificultad'), seg(Object.entries(LEVEL3).map(([k, v]) => [+k, v]), d.difficulty, v => { d.difficulty = v; }, 'Dificultad')), h('div.field', h('span.lbl', 'Energía que exige'), seg(Object.entries(LEVEL3).map(([k, v]) => [+k, v]), d.energy, v => { d.energy = v; }, 'Energía'))),
      h('div.frow', h('div.field', h('span.lbl', 'Urgencia'), seg([[null, 'Automática'], [true, 'Urgente'], [false, 'No urgente']], d.urgent, v => { d.urgent = v; }, 'Urgencia')), on('goals') && h('div.field', h('span.lbl', 'Impacto en el objetivo'), seg(Object.entries(LEVEL3).map(([k, v]) => [+k, v]), d.impact, v => { d.impact = v; }, 'Impacto'))),
      others.length > 0 && h('div.field', h('span.lbl', 'Depende de (no puede empezar antes)'), dbox, h('select', { 'aria-label': 'Añadir dependencia', onchange: e => { if (e.target.value && !d.deps.includes(e.target.value)) { d.deps = [...d.deps, e.target.value]; drawDeps(); } e.target.value = ''; } }, h('option', { value: '' }, 'Añadir dependencia…'), others.slice(0, 200).map(t => h('option', { value: t.id }, t.title)))),
      d.status === 'delegated' && field('Delegada a', inp(d, 'delegatedTo', { maxlength: 120 })), h('div.field', h('span.lbl', 'Archivos adjuntos'), fbox), field('Notas', inp(d, 'notes', { rows: 3, maxlength: 10000 })),
      rec?.history.length > 0 && h('p.tiny', `Reprogramada ${rec.history.length} ${rec.history.length === 1 ? 'vez' : 'veces'}: ` + rec.history.slice(-4).map(x => `${fmt.short(x.from)} → ${fmt.short(x.to)}${x.reason ? ` (${x.reason.toLowerCase()})` : ''}`).join(' · ')))),
    rec?.repeat && h('p.tiny', 'Esta actividad se repite: los cambios se aplican a toda la serie.')
  ], { onSaved, label: 'Actividad creada', clean: d => { d.title = d.title.trim(); d.repeat = rp && d.date ? { ...rp, days: rp.f === 'week' ? rp.days : [] } : null; d.subtasks = d.subtasks.filter(s => s.text.trim()); if (!d.time) d.reminder = d.reminder === 1440 ? 1440 : null; if (d.status === 'done' && !d.doneDate) { d.doneDate = A.today(); d.doneAt = new Date().toISOString(); } if (d.status !== 'done') { d.doneDate = null; d.doneAt = null; } if (!byId(db, 'goal', d.goalId) || byId(db, 'goal', d.goalId).target === null) d.contribution = null; } });
}
function goal(rec, { init, onSaved } = {}) {
  const t = A.today(), d = draftOf('goal', rec, { start: t, end: monthEnd(t), ...init });
  const endI = inp(d, 'end', { type: 'date' }, sv), auto = hz => { if (rec) return; const e = { annual: `${t.slice(0, 4)}-12-31`, quarterly: addDays(addMonths(t.slice(0, 5) + String(Math.floor((+t.slice(5, 7) - 1) / 3) * 3 + 1).padStart(2, '0') + '-01', 3), -1), monthly: monthEnd(t), weekly: weekEnd(t) }[hz]; if (e) { d.end = e; endI.value = e; } };
  return form('goal', rec ? 'Editar objetivo' : 'Nuevo objetivo', rec, d, [
    field('Nombre', inp(d, 'name', { maxlength: 200, placeholder: 'Ej: Leer 12 libros este año' })), h('div.field', h('span.lbl', 'Horizonte'), seg(Object.entries(HORIZONS), d.horizon, v => { d.horizon = v; auto(v); }, 'Horizonte')),
    h('div.frow', field('Inicio', inp(d, 'start', { type: 'date' }, sv)), field('Fin', endI), field('Área', sel(d, 'areaId', areas()))),
    field('¿Por qué te importa?', inp(d, 'motivation', { rows: 2, maxlength: 2000, placeholder: 'Tu motivación: la verás cuando cueste avanzar.' })),
    h('div.card.flat.tight.form', h('b.small', 'Indicador medible (opcional)'), h('div.frow', field('Unidad', inp(d, 'unit', { maxlength: 30, placeholder: 'libros, km, $, kg…' })), field('Valor inicial', inp(d, 'initial', { type: 'number', step: 'any', placeholder: '0' }, nv)), field('Valor objetivo', inp(d, 'target', { type: 'number', step: 'any', placeholder: '12' }, nv))), h('small.hint', 'Con indicador, el avance se calcula solo a partir de actividades, hábitos y registros. Sin indicador, se calcula por actividades, hitos y proyectos completados.')),
    field('Pertenece a un objetivo mayor', sel(d, 'parentId', goals(rec?.id)), 'Así se conecta lo anual con lo mensual y lo semanal.'),
    h('details.more', { open: !!(rec && (d.expected || d.plan || d.obstacles || d.milestones.length)) }, h('summary', 'Plan y detalles'), h('div.form', field('Resultado esperado', inp(d, 'expected', { rows: 2, maxlength: 2000 })), field('Plan de acción', inp(d, 'plan', { rows: 3, maxlength: 5000 })), h('div.field', h('span.lbl', 'Hitos'), checklist(d, 'milestones', true)), field('Obstáculos previstos', inp(d, 'obstacles', { rows: 2, maxlength: 3000 })), field('Próxima acción (si aún no hay actividades)', inp(d, 'nextAction', { maxlength: 300 }))))
  ], { onSaved, label: 'Objetivo creado', clean: d => { d.name = d.name.trim(); d.milestones = d.milestones.filter(m => m.text.trim()); if (d.target === null) d.initial = null; else if (d.initial === null) d.initial = 0; if (d.start && d.end && d.end < d.start) throw new Error('La fecha de fin debe ser posterior al inicio.'); } });
}
function habit(rec, { init, onSaved } = {}) {
  const d = draftOf('habit', rec, { start: A.today(), ...init }), q = h('div'), fq = h('div'), feed = h('div');
  const drawQ = () => q.replaceChildren(d.kind === 'quant' ? h('div.frow', field('Meta por día', inp(d, 'target', { type: 'number', step: 'any', min: 0.01 }, v => +v || 1)), field('Unidad', inp(d, 'unit', { maxlength: 30, placeholder: 'páginas, pasos, min…' }))) : '');
  const drawF = () => fq.replaceChildren(d.freq === 'days' ? h('div.field', h('span.lbl', 'Días activos (los demás son de descanso)'), chips(D1.map((l, i) => [i + 1, l]), d.days, v => { d.days = v; }, { multi: true, label: 'Días' })) : field('Veces por semana', inp(d, 'times', { type: 'number', min: 1, max: 7 }, v => Math.max(1, Math.min(7, +v || 1))), 'Tú eliges qué días; cuenta la semana completa.'));
  const drawFeed = () => { const g = byId(db, 'goal', d.goalId); feed.replaceChildren(g && g.target !== null && d.kind === 'quant' ? h('label.row', h('input', { type: 'checkbox', checked: d.feeds, onchange: e => { d.feeds = e.target.checked; } }), `Sumar lo registrado al indicador de «${g.name}» (${g.unit || 'unidades'})`) : ''); };
  drawQ(); drawF(); drawFeed();
  return form('habit', rec ? 'Editar hábito' : 'Nuevo hábito', rec, d, [
    field('Nombre', inp(d, 'name', { maxlength: 200, placeholder: 'Ej: Leer' })), h('div.field', h('span.lbl', 'Cómo se mide'), seg([['binary', 'Hecho / no hecho'], ['quant', 'Con cantidad']], d.kind, v => { d.kind = v; if (v === 'binary') d.target = 1; drawQ(); drawFeed(); }, 'Tipo')), q,
    h('div.field', h('span.lbl', 'Frecuencia'), seg([['days', 'Días fijos'], ['weekly', 'Veces por semana']], d.freq, v => { d.freq = v; drawF(); }, 'Frecuencia')), fq,
    h('div.frow', field('Hora habitual', inp(d, 'time', { type: 'time' }, sv)), field('Empieza', inp(d, 'start', { type: 'date' })), field('Área', sel(d, 'areaId', areas()))),
    h('label.row', h('input', { type: 'checkbox', checked: d.reminder, onchange: e => { d.reminder = e.target.checked; } }), 'Recordármelo a esa hora'),
    h('div.field', h('span.lbl', 'Dificultad'), seg(Object.entries(LEVEL3).map(([k, v]) => [+k, v]), d.difficulty, v => { d.difficulty = v; }, 'Dificultad')),
    on('goals') && field('Objetivo que impulsa', sel(d, 'goalId', goals(), sv, drawFeed)), feed, rec?.reto && field('Detalle en tu reto', inp(d, 'detail', { maxlength: 200 }), 'Se ve debajo del nombre en Cambio físico.'), field('¿Para qué lo haces?', inp(d, 'motivation', { rows: 2, maxlength: 1000 }))
  ], { onSaved, label: 'Hábito creado', clean: d => { d.name = d.name.trim(); if (d.freq === 'days' && !d.days.length) throw new Error('Elige al menos un día.'); if (d.kind === 'binary') { d.target = 1; d.feeds = false; } if (!d.time) d.reminder = false; } });
}
function project(rec, { init, onSaved } = {}) {
  const d = draftOf('project', rec, { start: A.today(), ...init }), others = db.project.filter(p => p.id !== rec?.id), dbox = h('div.chips');
  const drawDeps = () => dbox.replaceChildren(...d.deps.map(id => byId(db, 'project', id)).filter(Boolean).map(p => h('button.chip.on', { type: 'button', onclick: () => { d.deps = d.deps.filter(x => x !== p.id); drawDeps(); } }, p.name, icon('x', 13)))); drawDeps();
  return form('project', rec ? 'Editar proyecto' : 'Nuevo proyecto', rec, d, [
    field('Nombre', inp(d, 'name', { maxlength: 200 })), field('Descripción', inp(d, 'desc', { rows: 2, maxlength: 5000 })),
    h('div.frow', field('Inicio', inp(d, 'start', { type: 'date' }, sv)), field('Entrega', inp(d, 'due', { type: 'date' }, sv)), field('Estado', sel(d, 'status', [['pending', 'Pendiente'], ['doing', 'En proceso'], ['review', 'En revisión'], ['done', 'Completado'], ['paused', 'En pausa']]))),
    h('div.frow', field('Área', sel(d, 'areaId', areas())), on('goals') && field('Objetivo', sel(d, 'goalId', goals())), field('Presupuesto (opcional)', inp(d, 'budget', { type: 'number', min: 0, step: 'any' }, nv))),
    h('div.field', h('span.lbl', 'Prioridad'), seg(Object.entries(IMPORTANCE).map(([k, v]) => [+k, v]), d.priority, v => { d.priority = v; }, 'Prioridad')),
    h('details.more', { open: !!(rec && (d.resources || d.obstacles || d.milestones.length || d.deps.length || d.nextAction)) }, h('summary', 'Hitos, recursos y dependencias'), h('div.form', h('div.field', h('span.lbl', 'Hitos'), checklist(d, 'milestones', true)), field('Recursos necesarios', inp(d, 'resources', { rows: 2, maxlength: 3000 })), field('Obstáculos', inp(d, 'obstacles', { rows: 2, maxlength: 3000 })), field('Próxima acción (si aún no hay actividades)', inp(d, 'nextAction', { maxlength: 300 })),
      others.length > 0 && h('div.field', h('span.lbl', 'Depende de estos proyectos'), dbox, h('select', { 'aria-label': 'Añadir proyecto', onchange: e => { if (e.target.value && !d.deps.includes(e.target.value)) { d.deps = [...d.deps, e.target.value]; drawDeps(); } e.target.value = ''; } }, h('option', { value: '' }, 'Añadir…'), others.map(p => h('option', { value: p.id }, p.name))))))
  ], { onSaved, label: 'Proyecto creado', clean: d => { d.name = d.name.trim(); d.milestones = d.milestones.filter(m => m.text.trim()); d.doneDate = d.status === 'done' ? d.doneDate || A.today() : null; } });
}
function area(rec, { onSaved } = {}) {
  const d = draftOf('area', rec, { hue: db.area.length % HUES.length, order: db.area.length });
  return form('area', rec ? 'Editar área' : 'Nueva área de vida', rec, d, [field('Nombre', inp(d, 'name', { maxlength: 60 })),
    h('div.field', h('span.lbl', 'Color'), chips(HUES.map((c, i) => [i, h('i.dot', { style: { background: c, width: '16px', height: '16px' } })]), d.hue, v => { d.hue = v; }, { label: 'Color' })),
    h('div.field', h('span.lbl', 'Icono'), chips(['heart', 'smile', 'wallet', 'briefcase', 'rocket', 'book', 'home', 'users', 'sprout', 'sun', 'star', 'flag', 'moon', 'cup', 'bolt'].map(i => [i, icon(i, 17)]), d.icon, v => { d.icon = v; }, { label: 'Icono' })),
    h('div.field', h('span.lbl', 'Qué tanto pesa hoy en tu vida'), seg([[1, 'Poco'], [2, 'Algo'], [3, 'Medio'], [4, 'Bastante'], [5, 'Mucho']], d.weight, v => { d.weight = v; }, 'Peso'), h('small.hint', 'Se usa para el puntaje de equilibrio: solo se te pide atención en lo que tú marques como prioritario.')),
    h('label.row', h('input', { type: 'checkbox', checked: d.active, onchange: e => { d.active = e.target.checked; } }), 'Área activa')], { onSaved, label: 'Área creada', clean: d => { d.name = d.name.trim(); } });
}
function note(rec, { init, onSaved } = {}) {
  const d = draftOf('note', rec, { date: A.today(), ...init });
  return form('note', rec ? 'Editar nota' : 'Nueva nota', rec, d, [field('Título', inp(d, 'title', { maxlength: 200 })), field('Contenido', inp(d, 'body', { rows: 9, maxlength: 50000 })), h('div.frow', field('Área', sel(d, 'areaId', areas())), on('projects') && field('Proyecto', sel(d, 'projectId', projects())), on('goals') && field('Objetivo', sel(d, 'goalId', goals()))), h('label.row', h('input', { type: 'checkbox', checked: d.pinned, onchange: e => { d.pinned = e.target.checked; } }), 'Fijar arriba')], { onSaved, label: 'Nota guardada', wide: true, clean: d => { if (!d.title.trim() && !d.body.trim()) throw new Error('Escribe algo antes de guardar.'); if (!d.title.trim()) d.title = d.body.trim().split('\n')[0].slice(0, 60); } });
}
function tx(rec, { init, onSaved } = {}) {
  const d = draftOf('tx', rec, { date: A.today(), amount: null, ...init }), extra = h('div.form');
  const draw = () => { const cats = d.kind === 'income' ? INCOME : CATS, sg = db.goal.filter(g => g.status === 'active' && g.target !== null);
    extra.replaceChildren(d.kind === 'expense' || d.kind === 'income' ? field('Categoría', sel(d, 'category', [['', 'Sin categoría'], ...[...new Set([...cats, ...db.budget.map(b => b.category), d.category].filter(Boolean))].map(c => [c, c])], v => v)) : '', d.kind === 'saving' && sg.length ? field('Meta de ahorro que alimenta', sel(d, 'goalId', [[null, 'Ninguna'], ...sg.map(g => [g.id, `${g.name} (${g.unit || 'unidades'})`])]), 'El objetivo avanzará con este valor.') : '', d.kind === 'debt' && db.debt.length ? field('Deuda', sel(d, 'debtId', [[null, 'Elegir…'], ...db.debt.map(x => [x.id, x.name])])) : ''); };
  draw();
  return form('tx', rec ? 'Editar movimiento' : 'Nuevo movimiento', rec, d, [h('div.field', h('span.lbl', 'Tipo'), seg([['expense', 'Gasto'], ['income', 'Ingreso'], ['saving', 'Ahorro'], ['debt', 'Pago de deuda']], d.kind, v => { d.kind = v; d.category = ''; draw(); }, 'Tipo')), h('div.frow', field('Valor', inp(d, 'amount', { type: 'number', min: 0, step: 'any', inputmode: 'decimal', placeholder: '0' }, nv)), field('Fecha', inp(d, 'date', { type: 'date' }))), extra, field('Descripción', inp(d, 'note', { maxlength: 300, placeholder: 'Ej: Mercado de la semana' }))],
    { onSaved, label: 'Movimiento registrado', clean: d => { if (!(d.amount > 0)) throw new Error('Escribe un valor mayor que cero.'); if (d.kind !== 'saving') d.goalId = null; if (d.kind !== 'debt') d.debtId = null; else if (!d.debtId && db.debt.length) throw new Error('Elige a qué deuda corresponde el pago.'); } });
}
const bill = (rec, { init, onSaved } = {}) => { const d = draftOf('bill', rec, { due: A.today(), amount: null, ...init }); return form('bill', rec ? 'Editar pago programado' : 'Programar pago o ingreso', rec, d, [field('Nombre', inp(d, 'name', { maxlength: 120, placeholder: 'Ej: Arriendo' })), h('div.field', h('span.lbl', 'Tipo'), seg([['expense', 'Pago'], ['income', 'Ingreso']], d.kind, v => { d.kind = v; }, 'Tipo')), h('div.frow', field('Valor', inp(d, 'amount', { type: 'number', min: 0, step: 'any' }, nv)), field('Primer vencimiento', inp(d, 'due', { type: 'date' })), field('Se repite', sel(d, 'repeat', [['none', 'No'], ['week', 'Cada semana'], ['month', 'Cada mes'], ['year', 'Cada año']]))), field('Categoría', sel(d, 'category', [['', 'Sin categoría'], ...CATS.map(c => [c, c])], v => v))], { onSaved, label: 'Pago programado', clean: d => { d.name = d.name.trim(); if (d.amount === null) d.amount = 0; } }); };
const debt = (rec, { onSaved } = {}) => { const d = draftOf('debt', rec, { total: null }); return form('debt', rec ? 'Editar deuda' : 'Registrar deuda', rec, d, [field('Nombre', inp(d, 'name', { maxlength: 120, placeholder: 'Ej: Tarjeta de crédito' })), h('div.frow', field('Valor total', inp(d, 'total', { type: 'number', min: 0, step: 'any' }, nv)), field('Tasa anual % (opcional)', inp(d, 'rate', { type: 'number', min: 0, step: 'any' }, nv)), field('Cuota mínima (opcional)', inp(d, 'minPay', { type: 'number', min: 0, step: 'any' }, nv)))], { onSaved, label: 'Deuda registrada', clean: d => { d.name = d.name.trim(); } }); };
const budget = (rec, { onSaved } = {}) => { const d = draftOf('budget', rec, { category: CATS.find(c => !db.budget.some(b => b.category === c)) || '', amount: null }); return form('budget', rec ? 'Editar presupuesto' : 'Nuevo presupuesto mensual', rec, d, [field('Categoría', h('input', { type: 'text', list: 'cats', value: d.category, maxlength: 60, oninput: e => { d.category = e.target.value; } })), h('datalist', { id: 'cats' }, CATS.map(c => h('option', { value: c }))), field('Límite mensual', inp(d, 'amount', { type: 'number', min: 0, step: 'any' }, nv))], { onSaved, label: 'Presupuesto creado', clean: d => { d.category = d.category.trim(); if (!rec && db.budget.some(b => b.category.toLowerCase() === d.category.toLowerCase())) throw new Error('Ya tienes un presupuesto para esa categoría.'); } }); };
export const editors = { task, goal, habit, project, area, note, tx, bill, debt, budget };
setEditors(editors);

const KINDS = [['idea', 'Idea'], ['task', 'Pendiente'], ['worry', 'Preocupación'], ['reminder', 'Recordatorio'], ['note', 'Nota'], ['chance', 'Oportunidad'], ['buy', 'Compra'], ['project', 'Proyecto futuro']];
export { KINDS };
/** Creación rápida desde cualquier pantalla. `ctx` precarga fecha u otros vínculos. */
export function createSheet(ctx = {}) {
  let mode = ctx.mode || 'task', kind = 'idea', sh; const t = A.today(), input = h('input', { type: 'text', maxlength: 300, 'aria-label': 'Escribe aquí', autocomplete: 'off' }), tags = h('div.parse'), kbox = h('div');
  const parsed = () => ({ ...ctx.init, ...parseQuick(input.value, t, db.area.filter(a => a.active !== false)) });
  const draw = () => { input.placeholder = mode === 'task' ? 'Ej: Llamar a Ana mañana 3pm 30min #trabajo !!' : 'Suéltalo aquí; lo organizas después'; kbox.replaceChildren(mode === 'inbox' ? chips(KINDS, kind, v => { kind = v; }, { label: 'Tipo de captura' }) : ''); preview(); };
  const preview = () => { if (mode !== 'task' || !input.value.trim()) return tags.replaceChildren(mode === 'task' ? h('span.tiny', 'Entiende fechas («mañana», «el viernes», «15 de marzo»), horas, duración, #área, repeticiones («cada lunes») y !, !!, !!! para la importancia.') : ''); const p = parsed();
    tags.replaceChildren(...[h('span.tag.acc', icon('calendar', 13), p.date ? fmt.rel(p.date, t) : 'Sin fecha'), p.time && h('span.tag.acc', icon('clock', 13), fmt.time(p.time)), p.duration && h('span.tag.acc', fmt.dur(p.duration)), p.areaId && h('span.tag.acc', byId(db, 'area', p.areaId)?.name), p.importance && h('span.tag.acc', icon('flag', 13), IMPORTANCE[p.importance]), p.repeat && h('span.tag.acc', icon('repeat', 13), 'Se repite')].filter(Boolean)); };
  const submit = safe(() => { const v = input.value.trim(); if (!v) throw new Error('Escribe algo primero.'); if (mode === 'task') { const p = parsed(); if (ctx.date && !p.date) p.date = ctx.date; store.create('task', p); toast(p.date ? `Creada para ${fmt.rel(p.date, t)}` : 'Creada sin fecha'); } else { store.create('inbox', { text: v, kind, date: t }); toast('Capturado en tu bandeja'); } input.value = ''; preview(); input.focus(); });
  input.addEventListener('input', preview); input.addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); submit(); } });
  const open = (type, init) => { sh.close(); editors[type](null, { init }); };
  sh = sheet({ title: 'Crear', body: h('div.form', seg([['task', 'Actividad', 'check'], ['inbox', 'Captura rápida', 'inbox']], mode, v => { mode = v; draw(); input.focus(); }, 'Qué crear'), h('div.quick', input, h('button.btn.primary', { type: 'button', onclick: submit }, 'Añadir')), tags, kbox,
    h('button.linkish', { type: 'button', onclick: () => { const p = mode === 'task' && input.value.trim() ? parsed() : { ...ctx.init, date: ctx.date ?? t }; if (ctx.date && !p.date) p.date = ctx.date; open('task', p); } }, 'Abrir el formulario completo de actividad'),
    h('div.field', h('span.lbl', 'O crea otra cosa'), h('div.chips', [on('habits') && ['habit', 'Hábito', 'repeat'], on('goals') && ['goal', 'Objetivo', 'target'], on('projects') && ['project', 'Proyecto', 'folder'], on('journal') && ['note', 'Nota', 'note'], on('finance') && ['tx', 'Movimiento', 'wallet']].filter(Boolean).map(([ty, l, ic]) => h('button.chip', { type: 'button', onclick: () => open(ty) }, icon(ic, 15), l))))) });
  draw(); setTimeout(() => input.focus(), 60);
}
export { go };
