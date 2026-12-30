// Entrenador opcional: invitar a uno, decidir qué ve, y llevar el reto de otras personas. Queda detrás del mismo PIN que el resto del módulo.
// Los datos de la otra persona solo están en memoria mientras la pantalla está abierta: nunca se guardan en este dispositivo.
import { h, icon, sheet, toast, safe, field, seg, bar, head, empty, line, num, confirmBox } from '../ui.js';
import * as api from '../api.js';
import * as F from '../domain/fisico.js';
import { uid } from '../store.js';
import { diffDays, dow, fmt, D1, DAYS } from '../domain/dates.js';
import { go } from '../common.js';
import * as lock from '../lock.js';
import { btn, calendar, copier, dayPicker, drawWith, onEnter, pctText, photo, stars, streakText, top } from './fisico.js';

const { FIELDS, MEALS, ANGLES } = F, MK = [...MEALS.map(([k]) => k), 'notas'];
const blank = () => ({ data: null, err: '', busy: false, code: null, share: { measures: false, photos: false }, pcts: {}, id: null, who: null, tab: 'res', day: null, month: null, sel: null, cmp: null, copy: {}, angle: 'frente', d: {} });
let E = blank(), draw = () => {};
/** Se olvida todo al bloquear o salir. Lo que estaba en camino se descarta porque pertenece al estado anterior. */
export const leave = () => { E = blank(); };
lock.whenLocked(leave);
const text = (tag, k, saved, p = {}) => h(tag, { value: E.d[k] ?? saved ?? '', data: { fk: 'e-' + k }, ...p, oninput: e => { E.d[k] = e.target.value; } });
/** Trabajo con el servidor: mientras dura no se repite, y si la persona salió de la pantalla no hace nada más. */
async function work(fn) { const me = E; if (me.busy) return; me.busy = true; draw(); try { await fn(() => me === E); } finally { me.busy = false; if (me === E) draw(); } }
async function fetchState() {
  const me = E; me.busy = true; me.err = '';
  try { const d = await api.coach.state(); if (me !== E) return; me.data = d; if (d.mine) me.share = { measures: d.mine.measures, photos: d.mine.photos }; } catch (e) { me.err = e.message; } finally { me.busy = false; }
  if (me !== E) return; draw();
  for (const c of me.data?.clients || []) if (c.open) api.coach.read(c.id).then(r => { if (me !== E) return; me.pcts[c.id] = F.dayInfo(F.dbOf(r.records), me.today, me.today); draw(); }, () => {});
}
async function fetchPerson(id) {
  const me = E; me.busy = true; me.err = '';
  try { const r = await api.coach.read(id); if (me !== E || me.id !== id) return; me.who = { ...r, db: F.dbOf(r.records) }; } catch (e) { me.err = e.message; } finally { me.busy = false; }
  if (me === E) draw();
}
const again = fn => h('section.card', empty('offline', 'No se pudo cargar', E.err, btn('.primary', 'Intentar de nuevo', () => { E.err = ''; fn(); }, 'refresh')));
const wait = () => h('p.muted', { role: 'status' }, 'Cargando…');
const check = (on, title, sub, fn) => h('label.row', h('input', { type: 'checkbox', checked: on, disabled: E.busy, onchange: e => fn(e.target.checked) }), h('div.grow', h('b', title), h('div.small.muted', sub)));

// ── Mi entrenador
const inviteText = code => `Te invito a ser mi entrenador en Reto Diario Net.\n1. Entra a ${location.origin}/#/entrenador con tu cuenta.\n2. En «Personas que entreno» escribe este código: ${code}\nSirve una sola vez y vence en 7 días.`;
function mine() {
  const m = E.data.mine, linked = m?.linked, set = p => { const next = { ...E.share, ...p }; if (!m) { E.share = next; return draw(); } safe(() => work(async on => { try { await api.coach.share(next.measures, next.photos); if (on()) { E.share = next; toast(Object.values(p)[0] ? 'Ahora tu entrenador puede verlo' : 'Tu entrenador ya no puede verlo'); } } catch (e) { draw(); throw e; } }))(); };
  const what = h('div.col', { style: 'gap:10px' }, h('span.lbl', 'Qué puede ver'), h('p.small.muted', 'Tu nombre, tu reto, los hábitos que pusiste en él, rutina, comida y lo que registras cada día. Nada más de la aplicación.'), check(E.share.measures, 'También mis medidas', 'Peso y medidas del cuerpo', v => set({ measures: v })), check(E.share.photos, 'También mis fotos', 'Solo las de esta sección; no puede borrarlas', v => set({ photos: v })));
  const make = () => work(async on => { const r = await api.coach.code(E.share.measures, E.share.photos), d = await api.coach.state(); if (on()) { E.code = r.code; E.data = d; } });
  const end = async () => { if (!await confirmBox(linked ? 'Terminar con tu entrenador' : 'Anular el código', linked ? `${m.name} deja de ver tu reto en este momento. Tus datos y el plan que te escribió se quedan contigo.` : 'El código que creaste deja de servir.', linked ? 'Terminar' : 'Anular', true)) return; await work(async on => { await api.coach.end(); const d = await api.coach.state(); if (on()) { E.code = null; E.data = d; toast(linked ? 'Ya no tienes entrenador' : 'Código anulado'); } }); };
  if (linked) return h('section.card.form', head('Mi entrenador'), h('div.row', h('span.more-ic', icon('user')), h('div.grow', { style: 'min-width:0;overflow-wrap:anywhere' }, h('b', m.name), h('div.small.muted', `${m.email} · desde el ${fmt.full(m.since.slice(0, 10))}`))), h('p.small.muted', 'Puede escribirte hábitos, rutina y comidas, y calificar tus días. Tú también puedes cambiarlos.'), what, btn('.ghost.danger', 'Terminar con mi entrenador', end, 'x', { style: 'align-self:flex-start', disabled: E.busy }));
  if (m) return h('section.card.form', head('Mi entrenador', h('span.tag.warn', 'Falta que acepte')), E.code ? [h('p.small.muted', 'Envíale este código solo a tu entrenador. Cópialo ahora: al salir de aquí no se vuelve a mostrar.'), h('p.ecode', E.code),
    h('div.row.wrap', navigator.share && btn('.primary', 'Compartir', async () => { lock.pickStart(); try { await navigator.share({ text: inviteText(E.code) }); } catch (e) { if (e.name !== 'AbortError') throw new Error('No se pudo compartir. Usa «Copiar».'); } finally { lock.pickEnd(); } }, 'arrow'), btn(navigator.share ? '' : '.primary', 'Copiar mensaje', async () => { await navigator.clipboard.writeText(inviteText(E.code)); toast('Mensaje copiado. Pégalo en WhatsApp o donde prefieras'); }, 'copy'))]
    : h('p.small.muted', 'Creaste un código que todavía no se ha usado. Si no lo guardaste, crea otro: el anterior deja de servir.'), h('p.tiny', `Vence el ${fmt.full(m.expires.slice(0, 10))}.`), what, h('div.row.wrap', !E.code && btn('', 'Crear otro código', make, 'refresh', { disabled: E.busy }), btn('.ghost.danger', 'Anular el código', end, 'x', { disabled: E.busy })));
  return h('section.card.form', head('Mi entrenador', h('span.tag', 'Opcional')), h('p.small.muted', 'Tú llevas tu propio reto y no necesitas a nadie. Si quieres, invita a una persona: verá tu avance, podrá escribirte el plan y calificar tus días. Lo terminas cuando quieras.'), what, btn('.primary', 'Crear código para mi entrenador', make, 'plus', { style: 'align-self:flex-start', disabled: E.busy }), h('p.tiny', 'Tu entrenador necesita su propia cuenta en esta aplicación.'));
}
// ── Personas que entreno
function people() {
  const l = E.data.clients, join = () => { const v = (E.d.code || '').trim(); if (!v) throw new Error('Escribe el código que te enviaron.'); return work(async on => { const r = await api.coach.accept(v); if (!on()) return; delete E.d.code; toast(`Ahora entrenas a ${r.name}`, { kind: 'win' }); await fetchState(); }); };
  return h('section.card.form', head('Personas que entreno', l.length > 0 && h('span.tag', l.length)), l.length ? h('div', l.map(c => { const i = E.pcts[c.id]; return h('button.do', { type: 'button', disabled: !c.open, onclick: () => go('entrenador/' + c.id) }, h('span.more-ic', icon('user')), h('span.grow', h('b', c.name), h('small', !c.open ? 'Tiene apagado Cambio físico' : !i ? 'Cargando…' : i.reg ? 'Ya registró hoy' : 'Sin registro hoy')), i?.reg && i.pct !== null && h('span.tag.' + { v: 'good', n: 'warn', r: 'bad' }[F.tone(i.pct)], i.pct + ' %'), icon('right', 16)); })) : h('p.small.muted', 'Todavía no entrenas a nadie. Cuando alguien te invite, escribe aquí su código.'),
    h('div.addrow', text('input', 'code', '', { type: 'text', maxlength: 40, autocomplete: 'off', autocapitalize: 'characters', spellcheck: false, placeholder: 'XXXXX-XXXXX-XXXXX-XXXXX', 'aria-label': 'Código de la persona', onkeydown: onEnter(join) }), btn('.soft', 'Aceptar', join, 'check', { disabled: E.busy })));
}

// ── El reto de una persona
const refresh = async () => { const r = await api.coach.read(E.id); return { ...r, db: F.dbOf(r.records) }; };
/** Envía los cambios y vuelve a leer: la pantalla muestra lo que de verdad quedó guardado. */
const send = (ops, msg, after) => work(async on => { try { await api.coach.write(E.id, ops); } catch (e) { if (on() && /Ya no eres|apagado/.test(e.message)) { E.who = null; E.err = e.message; } throw e; } if (!on()) return; after?.(); const w = await refresh(); if (on()) { E.who = w; toast(msg); } });
function challengeForm(r, t) {
  const over = r && F.challengeDay(r, t).over, n = h('input', { type: 'text', value: over ? '' : r?.name || '', maxlength: 80 }), d = h('input', { type: 'number', min: 1, max: 3650, inputmode: 'numeric', value: r?.days || 30 }), f = h('input', { type: 'date', value: over || !r ? t : r.start });
  const save = async () => { const days = Number(d.value); if (!n.value.trim()) throw new Error('Ponle un nombre al reto.'); if (!Number.isInteger(days) || days < 1 || days > 3650) throw new Error('La duración debe ser un número entero de días, desde 1.'); if (!f.value) throw new Error('Elige la fecha de inicio.'); await send([{ type: 'reto', id: 'actual', patch: { name: n.value.trim(), days, start: f.value } }], 'Reto guardado'); sh.close(); };
  const sh = sheet({ title: `Reto de ${E.who.name}`, guard: true, body: h('div.form', field('Nombre del reto', n), h('div.frow', field('Duración (días)', d), field('Fecha de inicio', f))), foot: [btn('', 'Cancelar', () => sh.close()), btn('.primary', 'Guardar', save)] });
}
function summary(D, t) {
  const r = F.challenge(D), c = r && F.challengeDay(r, t), i = F.dayInfo(D, t, t), p = ([a, b], label) => b > 0 && h('div.part', h('b', `${a}/${b}`), h('span', label), bar(a / b * 100, { label }));
  const rate = (info, d) => { const rec = D.idx('fday', d); if (!rec) return null; const k = 'c' + d, patch = x => send([{ type: 'fday', id: d, patch: x }], 'coment' in x ? 'Comentario guardado' : 'Calificación guardada', () => { if ('coment' in x) delete E.d[k]; }); return h('div.col', { style: 'gap:10px' }, h('div', h('span.lbl', 'Tu calificación'), stars(rec.nota, n => patch({ nota: n }), 'Calificar el día')), field('Tu comentario', text('textarea', k, rec.coment, { rows: 2, maxlength: 1000, placeholder: 'Qué hizo bien, qué mejorar mañana…' })), btn('.soft', 'Guardar comentario', () => patch({ coment: (E.d[k] ?? rec.coment).trim() }), 'check', { style: 'align-self:flex-start', disabled: E.busy })); };
  return h('div.grid.fgrid', h('div.col', { style: 'gap:16px' }, h('section.card.hero', r ? [h('div.row.between', h('p.eyebrow', r.name), btn('.sm', c.over ? 'Nuevo reto' : 'Cambiar', () => challengeForm(r, t), 'edit')), h('div.reto-n', `Día ${c.n} `, h('small', `de ${r.days}`)), bar(c.n / r.days * 100, { label: 'Avance del reto' }), h('div.row.wrap', h('span.tag.acc', icon('flame', 14), streakText(F.streak(D, t))))] : empty('flag', 'Todavía no tiene un reto', 'Puedes creárselo tú.', btn('.primary', 'Crear el reto', () => challengeForm(null, t), 'plus'))),
    h('section.card', head('Hoy', h('b.num', { style: 'font-size:22px' }, i.reg ? pctText(i.pct) : '—')), i.reg ? h('div.parts', p(i.parts.hab, 'Hábitos'), p(i.parts.ej, 'Ejercicios'), p(i.parts.com, 'Comidas')) : h('p.small.muted', 'Todavía no registra nada hoy.'))),
    h('div', calendar(t, { D, st: E, hint: 'Toca un día para ver qué hizo y dejarle un comentario.', extra: rate })));
}
function plan(D, t) {
  E.day ||= dow(t); const n = E.day, r = F.routineOf(D, n), m = F.mealsOf(D, n), kt = 't' + n, km = (x, d = n) => x + d, day = d => DAYS[d - 1].toLowerCase(), W = (type, d, patch) => ({ type, id: String(d), patch }), del = (...ks) => () => ks.forEach(k => delete E.d[k]);
  const habit = () => { const name = (E.d.hab || '').trim(), detail = (E.d.det || '').trim(); if (!name) throw new Error('Escribe el hábito.'); if (D.habit.some(x => !x.archived && F.same(x.name, name))) throw new Error('Ese hábito ya está en el reto.'); const old = D.habit.find(x => x.reto === 'own' && F.same(x.name, name)); return send([{ type: 'habit', id: old?.id || uid(), patch: old ? { archived: false, ...(detail ? { detail } : {}) } : { name, detail } }], 'Hábito agregado', del('hab', 'det')); };
  const title = () => (E.d[kt] ?? r.title).trim(), items = (l, msg, after) => send([W('frut', n, { title: title(), items: l })], msg, () => { delete E.d[kt]; after?.(); });
  const add = () => { const v = (E.d.ej || '').trim(); if (!v) throw new Error('Escribe el ejercicio.'); if (r.items.some(x => F.same(x, v))) throw new Error('Ese ejercicio ya está en la lista.'); if (r.items.length >= 100) throw new Error('Llegaste al máximo de ejercicios por día.'); return items([...r.items, v], 'Ejercicio agregado', del('ej')); };
  const meals = () => Object.fromEntries(MK.map(x => [x, (E.d[km(x)] ?? m[x] ?? '').trim()])), list = D.habit.filter(x => !x.archived), has = d => F.routineOf(D, d).items.length > 0 || F.mealKeys(F.mealsOf(D, d)).length > 0, dirty = MK.some(x => E.d[km(x)] !== undefined && E.d[km(x)].trim() !== (m[x] || ''));
  const copyTo = (what, full, read, ops) => copier(what, full, { st: E, read, run: (days, src) => send(days.map(d => ops(d, src)), `Copiado a ${days.length} ${days.length === 1 ? 'día' : 'días'}`) });
  return h('div.grid.fgrid', h('div.col', { style: 'gap:16px' }, h('section.card.form', head('Hábitos diarios'), list.length ? h('div', list.map(x => h('div.do', h('span.grow', h('b', x.name), x.detail && h('small', x.detail)), x.reto === 'own' ? h('button.icon-btn', { type: 'button', disabled: E.busy, 'aria-label': `Quitar ${x.name}`, onclick: safe(async () => { if (await confirmBox('Quitar hábito', `«${x.name}» sale del reto de ${E.who.name}. Su historial se conserva.`, 'Quitar', true)) await send([{ type: 'habit', id: x.id, patch: { archived: true } }], 'Hábito quitado'); }) }, icon('x', 18)) : h('span.tag', 'Suyo')))) : h('p.small.muted', 'Sin hábitos en el reto.'),
      h('div.addrow', text('input', 'hab', '', { type: 'text', maxlength: 200, placeholder: 'Hábito nuevo', 'aria-label': 'Hábito nuevo', onkeydown: onEnter(habit) }), text('input', 'det', '', { type: 'text', maxlength: 200, placeholder: 'Detalle (opcional)', 'aria-label': 'Detalle', onkeydown: onEnter(habit) }), btn('.soft', 'Agregar', habit, 'plus', { disabled: E.busy }))),
    h('section.card.form', head('Rutina'), dayPicker(has, E), field('Título', text('input', kt, r.title, { type: 'text', maxlength: 80, placeholder: 'Pecho y tríceps' })), h('div.addrow', { style: 'flex-wrap:nowrap' }, text('input', 'ej', '', { type: 'text', maxlength: 200, placeholder: 'Press banca 4x10', 'aria-label': 'Ejercicio nuevo', onkeydown: onEnter(add) }), btn('.soft', 'Agregar', add, 'plus', { disabled: E.busy })),
      r.items.length ? h('div', r.items.map((x, k) => h('div.do', h('span.n', k + 1), h('b.grow', x), h('button.icon-btn', { type: 'button', disabled: E.busy, 'aria-label': `Quitar ${x}`, onclick: safe(() => items(r.items.filter(y => y !== x), 'Ejercicio quitado')) }, icon('x', 18))))) : h('p.small.muted', `Sin ejercicios el ${day(n)}.`), E.d[kt] !== undefined && E.d[kt].trim() !== r.title && btn('', 'Guardar título', () => items(r.items, 'Título guardado'), 'check', { style: 'align-self:flex-start', disabled: E.busy }),
      copyTo('esta rutina', d => F.routineOf(D, d).items.length > 0, () => { if (!r.items.length) throw new Error('Agrega los ejercicios primero.'); return { title: title(), items: r.items }; }, (d, x) => W('frut', d, x)))),
    h('section.card.form', head('Comida'), dayPicker(has, E), [...MEALS, ['notas', 'Notas']].map(([x, l]) => field(l, text('textarea', km(x), m[x], { rows: 2, maxlength: 2000, style: 'min-height:58px' }))), dirty && h('p.small', { style: 'color:var(--warn)' }, `Tienes cambios sin guardar en el ${day(n)}.`),
      btn('.primary', `Guardar el ${day(n)}`, () => send([W('fcom', n, meals())], `Comida del ${day(n)} guardada`, del(...MK.map(x => km(x)))), 'check', { style: 'align-self:flex-start', disabled: E.busy }),
      copyTo('este plan', d => MK.some(x => (F.mealsOf(D, d)[x] || '').trim()), () => { const x = meals(); if (!MK.some(y => x[y])) throw new Error('Escribe el plan primero.'); return x; }, (d, x) => W('fcom', d, x))));
}
const off = (what, ic) => h('section.card', empty(ic, `${E.who.name} no comparte sus ${what}`, 'Puede activarlo cuando quiera en su pantalla «Entrenador».'));
function measures(D) {
  if (!E.who.measures) return off('medidas', 'scale'); const M = F.takes(D), W = M.filter(x => x.peso !== null), ps = W.map(x => x.peso); if (!M.length) return h('section.card', empty('scale', 'Todavía no hay medidas', 'Aparecerán aquí cuando las registre.'));
  return h('div.grid.fgrid', h('section.card', head('Evolución del peso', ps.length > 0 && h('b.num', `${num(ps.at(-1))} kg`)), ps.length > 1 ? line(W.map(x => ({ label: fmt.short(x.date), v: x.peso, tip: `${fmt.full(x.date)}: ${num(x.peso)} kg` })), { min: Math.min(...ps) - .5, max: Math.max(...ps) + .5, height: 150 }) : h('p.muted.small', 'Hacen falta dos registros de peso para ver la gráfica.')),
    h('section.card', head('Cambio desde el inicio', h('span.tiny', `Última: ${fmt.full(M.at(-1).date)}`)), h('table.tbl', h('thead', h('tr', h('th', 'Medida'), h('th.n', 'Inicio'), h('th.n', 'Última'), h('th.n', 'Cambio'))), h('tbody', FIELDS.map(([k, n, un]) => { const c = F.change(M, k); return h('tr', h('td', n), h('td.n', c.a === null ? '—' : num(c.a)), h('td.n', c.b === null ? '—' : num(c.b)), h('td.n', c.d === null ? '—' : h('span.' + c.tone, `${c.d > 0 ? '+' : c.d < 0 ? '−' : ''}${num(Math.abs(c.d))} ${un}`))); })))));
}
function pictures(D) {
  if (!E.who.photos) return off('fotos', 'eye'); const a = E.angle, b = F.before(D, a), P = F.progress(D, a), c = P.find(f => f.id === E.cmp) || P.at(-1), put = (f, label, none) => f ? photo(f, label, E.id) : h('span.foto.none', h('span', none));
  return [h('div', { style: 'margin-bottom:16px' }, seg(ANGLES.map(([k, n]) => [k, n]), a, v => { E.angle = v; E.cmp = null; draw(); }, 'Ángulo')), h('section.card.form', { style: 'max-width:760px' }, h('div.duo', put(b, b && `Antes · ${fmt.short(b.date)}`, 'Sin foto de Antes'), put(c, c && fmt.short(c.date), 'Sin fotos de progreso')), b && c && h('p.small', h('b', `${diffDays(b.date, c.date)} días`), ' de diferencia'), P.length > 1 && h('div.chips', P.map(f => h('button.chip' + (f === c ? '.on' : ''), { type: 'button', 'aria-pressed': String(f === c), onclick: () => { E.cmp = f.id; draw(); } }, fmt.short(f.date)))))];
}
function person(t) {
  if (E.err) return [top('Entrenador', ''), again(() => fetchPerson(E.id))]; if (!E.who) return [top('Entrenador', ''), wait()];
  const D = E.who.db, stop = async () => { if (await confirmBox(`Dejar de entrenar a ${E.who.name}`, 'Dejas de ver su reto. Su plan y sus registros se quedan con esa persona.', 'Dejar de entrenar', true)) await work(async on => { await api.coach.end(E.id); if (on()) { toast('Ya no entrenas a esta persona'); go('entrenador'); } }); };
  return [h('a.linkish.eback', { href: '#/entrenador' }, icon('left', 15), 'Volver'), top(E.who.name, 'Su reto. Lo que cambies aquí le llega a su aplicación.'), h('div', { style: 'margin-bottom:16px' }, seg([['res', 'Avance'], ['plan', 'Plan'], ['med', 'Medidas'], ['fot', 'Fotos']], E.tab, v => { E.tab = v; draw(); }, 'Sección')),
    { res: summary, plan, med: measures, fot: pictures }[E.tab](D, t), h('div', { style: 'margin-top:20px' }, btn('.ghost.danger', 'Dejar de entrenar', stop, 'x', { disabled: E.busy }))];
}
export const entrenador = ctx => {
  draw = ctx.render; drawWith(draw); if (!lock.isOpen()) return lock.pinView();
  if ((ctx.id || null) !== E.id) { leave(); E.id = ctx.id || null; } E.today = ctx.today;
  if (E.id) { if (!E.who && !E.err && !E.busy) fetchPerson(E.id); return h('div', person(ctx.today)); }
  if (!E.data && !E.err && !E.busy) fetchState();
  return h('div', top('Entrenador', 'Opcional: tú decides si alguien te acompaña.'), E.err ? again(fetchState) : !E.data ? wait() : h('div.grid.fgrid', mine(), people()));
};
