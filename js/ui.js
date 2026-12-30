// Utilidades de interfaz: creación de DOM sin innerHTML (todo texto del usuario entra como texto), hojas, avisos y gráficos SVG.
const SVG = 'http://www.w3.org/2000/svg';
function add(el, kids) { for (const k of kids) { if (k === null || k === undefined || k === false || k === true) continue; if (Array.isArray(k)) add(el, k); else el.append(k instanceof Node ? k : String(k)); } }
function make(el, props, kids, svg) {
  let value;
  for (const [k, v] of Object.entries(props)) {
    if (v === null || v === undefined || v === false) continue;
    if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
    else if (k === 'class') { if (svg) el.setAttribute('class', v); else el.className = (el.className + ' ' + v).trim(); }
    else if (k === 'style') { if (typeof v === 'string') el.style.cssText = v; else for (const [p, x] of Object.entries(v)) if (x !== null && x !== undefined) el.style.setProperty(p, x); }
    else if (k === 'value') value = v;
    else if (!svg && ['checked', 'selected', 'disabled', 'open', 'indeterminate'].includes(k)) el[k] = v;
    else if (k === 'data') Object.assign(el.dataset, v);
    else el.setAttribute(k, v === true ? '' : v);
  }
  add(el, kids); if (value !== undefined) el.value = value; return el;
}
const plain = p => p && typeof p === 'object' && !Array.isArray(p) && !(p instanceof Node);
export function h(sel, props, ...kids) { if (!plain(props)) { kids.unshift(props); props = {}; } const [tag, ...cls] = sel.split('.'); const el = document.createElement(tag || 'div'); if (cls.length) el.className = cls.join(' '); return make(el, props, kids); }
export function s(tag, props, ...kids) { if (!plain(props)) { kids.unshift(props); props = {}; } return make(document.createElementNS(SVG, tag), props, kids, true); }

const I = {
  sun: 'M12 3v2M12 19v2M3 12h2M19 12h2M5.6 5.6 7 7M17 17l1.4 1.4M5.6 18.4 7 17M17 7l1.4-1.4|c12 12 4', calendar: 'M4 6h16v14H4zM4 10h16M8 3v4M16 3v4', plus: 'M12 5v14M5 12h14', target: 'c12 12 9|c12 12 5|c12 12 1', chart: 'M4 20V10M10 20V4M16 20v-7M21 20H3',
  check: 'M5 12.5 10 17 19 7', inbox: 'M4 13 6.5 5h11L20 13v6H4zM4 13h5l1 2h4l1-2h5', repeat: 'M17 3l3 3-3 3M4 11V9a3 3 0 0 1 3-3h13M7 21l-3-3 3-3M20 13v2a3 3 0 0 1-3 3H4', folder: 'M3 6h6l2 2h10v11H3z', wheel: 'c12 12 9|M12 3v18M3 12h18M5.6 5.6l12.8 12.8M18.4 5.6 5.6 18.4',
  timer: 'c12 13 8|M12 9v4l2.5 2M9 2h6', book: 'M5 4h11a3 3 0 0 1 3 3v13H8a3 3 0 0 1-3-3zM5 17a3 3 0 0 1 3-3h11', wallet: 'M4 7h14a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H4zM4 7V5h12v2M16 13.5h1', settings: 'c12 12 3|M12 2v3M12 19v3M2 12h3M19 12h3M4.9 4.9 7 7M17 17l2.1 2.1M4.9 19.1 7 17M17 7l2.1-2.1', sparkle: 'M12 3l1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8zM19 16l.7 2.3L22 19l-2.3.7L19 22l-.7-2.3L16 19l2.3-.7z',
  flame: 'M12 3c1 3 5 5 5 10a5 5 0 0 1-10 0c0-2 1-3 2-4 .5 1.5 1 2 2 2 0-3 0-5 1-8z', clock: 'c12 12 9|M12 7v5l3 2', split: 'M4 12h5l4-6h7M13 18h7M9 12l4 6M17 3l3 3-3 3M17 15l3 3-3 3', scale: 'M12 4v16M7 20h10M5 8h14M5 8l-2.5 6a2.7 2.7 0 0 0 5 0zM19 8l-2.5 6a2.7 2.7 0 0 0 5 0z', cup: 'M5 9h12v5a5 5 0 0 1-5 5h-2a5 5 0 0 1-5-5zM17 10h1.5a2.5 2.5 0 0 1 0 5H17M8 3v2M12 3v2',
  star: 'M12 3.5l2.6 5.4 5.9.8-4.3 4.1 1 5.9L12 16.9 6.8 19.7l1-5.9L3.5 9.7l5.9-.8z', heart: 'M12 20s-7.5-4.6-7.5-10A4.3 4.3 0 0 1 12 7.5 4.3 4.3 0 0 1 19.5 10c0 5.4-7.5 10-7.5 10z', smile: 'c12 12 9|M8.5 14.5a4.5 4.5 0 0 0 7 0M9 9.5v.5M15 9.5v.5', briefcase: 'M3 8h18v11H3zM9 8V5h6v3M3 13h18', rocket: 'M12 15l-3-3c1-5 4-8 9-9-1 5-4 8-9 9zM9 12l-4 1 2-4M12 15l-1 4 4-2M6 18l-2 2',
  users: 'c9 8 3.5|M2.5 20a6.5 6.5 0 0 1 13 0M16 4.6a3.5 3.5 0 0 1 0 6.8M18 14a6.5 6.5 0 0 1 3.5 6', sprout: 'M12 21v-9M12 12c0-4-3-6-7-6 0 4 3 6 7 6zM12 15c0-3 3-5 7-5 0 3-3 5-7 5z', moon: 'M20 14.5A8 8 0 0 1 9.5 4a8 8 0 1 0 10.5 10.5z', refresh: 'M20 11a8 8 0 0 0-14.5-4M4 4v4h4M4 13a8 8 0 0 0 14.5 4M20 20v-4h-4', trash: 'M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13M10 11v6M14 11v6',
  edit: 'M4 20h4L19 9l-4-4L4 16zM13.5 6.5l4 4', left: 'M15 5l-7 7 7 7', right: 'M9 5l7 7-7 7', down: 'M5 9l7 7 7-7', x: 'M6 6l12 12M18 6 6 18', more: 'c5 12 1.3|c12 12 1.3|c19 12 1.3', play: 'M7 4.5v15l12-7.5z', pause: 'M8 5v14M16 5v14', stop: 'M6 6h12v12H6z',
  bell: 'M6 16V11a6 6 0 0 1 12 0v5l2 2H4zM10 20a2 2 0 0 0 4 0', download: 'M12 4v11M7 11l5 5 5-5M4 20h16', upload: 'M12 16V5M7 9l5-5 5 5M4 20h16', link: 'M10 14a4 4 0 0 0 5.7 0l3-3A4 4 0 0 0 13 5.300l-1 1M14 10a4 4 0 0 0-5.700 0l-3 3A4 4 0 0 0 11 18.700l1-1', flag: 'M5 21V4M5 4h12l-2 4 2 4H5', grid: 'M4 4h7v7H4zM13 4h7v7h-7zM4 13h7v7H4zM13 13h7v7h-7z',
  list: 'M9 6h11M9 12h11M9 18h11M4.5 6h.01M4.5 12h.01M4.5 18h.01', kanban: 'M4 4h4v16H4zM10 4h4v10h-4zM16 4h4v13h-4z', user: 'c12 8 4|M4 21a8 8 0 0 1 16 0', logout: 'M10 4H5v16h5M14 8l4 4-4 4M18 12H9', search: 'c11 11 6.5|M16 16l4.5 4.5', copy: 'M8 8h12v12H8zM4 16V4h12', arrow: 'M5 12h14M13 6l6 6-6 6',
  alert: 'M12 3 2.5 20h19zM12 10v4.5M12 17.5v.01', info: 'c12 12 9|M12 11v6M12 7.5v.01', lock: 'M6 11h12v9H6zM8.5 11V8a3.5 3.5 0 0 1 7 0v3', clip: 'M19 11.5l-7.5 7.5a4.5 4.5 0 0 1-6.400-6.400L13 4.800a3 3 0 0 1 4.200 4.200l-7.800 7.800a1.5 1.5 0 0 1-2.100-2.100l7-7', cloud: 'M7 18a4.5 4.5 0 0 1-.5-9 6 6 0 0 1 11.5 1.5A3.800 3.800 0 0 1 17.5 18z', offline: 'M7 18a4.5 4.5 0 0 1-.5-9 6 6 0 0 1 11.5 1.5A3.800 3.800 0 0 1 17.5 18zM4 4l16 16',
  bolt: 'M13 3 5 13.5h6L10 21l8-10.5h-6z', menu: 'M4 7h16M4 12h16M4 17h16', trophy: 'M8 4h8v6a4 4 0 0 1-8 0zM8 6H4.5a3.5 3.5 0 0 0 3.5 4M16 6h3.5a3.5 3.5 0 0 1-3.5 4M12 14v4M8.5 20h7', undo: 'M8 5 4 9l4 4M4 9h10a6 6 0 0 1 0 12h-3', home: 'M4 11l8-7 8 7v9h-5v-6H9v6H4z', note: 'M6 3h9l4 4v14H6zM14 3v5h5M9 13h7M9 17h5',
  eye: 'M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12z|c12 12 2.800', minus: 'M5 12h14', zap: 'M13 3 5 13.5h6L10 21l8-10.5h-6z'
};
export function icon(name, size = 20) {
  const el = s('svg', { viewBox: '0 0 24 24', width: size, height: size, fill: 'none', stroke: 'currentColor', 'stroke-width': 1.7, 'stroke-linecap': 'round', 'stroke-linejoin': 'round', 'aria-hidden': 'true', class: 'ic' });
  for (const p of (I[name] || I.star).split('|')) { if (p[0] === 'c') { const [cx, cy, r] = p.slice(1).split(' '); el.append(s('circle', { cx, cy, r })); } else el.append(s('path', { d: p })); }
  return el;
}
export const ICONS = Object.keys(I);
const top = () => [...document.querySelectorAll('dialog[open]')].at(-1) || document.body;

/** Hoja modal: inferior en móvil, centrada en escritorio. `guard` evita cerrarla tocando fuera (formularios). */
export function sheet({ title, body, foot, wide, guard, onClose, cls }) {
  const d = h('dialog.sheet' + (wide ? '.wide' : '') + (cls ? '.' + cls : ''), { 'aria-label': title, onclose: () => { d.remove(); onClose?.(); }, onpointerdown: e => { d._out = e.target === d; }, onclick: e => { if (e.target === d && d._out && !guard) d.close(); } },
    h('div.sheet-box', h('header.sheet-head', h('h2', title), h('button.icon-btn', { type: 'button', 'aria-label': 'Cerrar', onclick: () => d.close() }, icon('x'))), h('div.sheet-body', body), foot && h('footer.sheet-foot', foot)));
  document.body.append(d); d.showModal(); return d;
}
export function toast(msg, { action, kind, ms = 4500 } = {}) {
  let box = top().querySelector(':scope > .toasts'); if (!box) top().append(box = h('div.toasts', { role: 'status', 'aria-live': 'polite' }));
  const t = h('div.toast' + (kind ? '.' + kind : ''), kind === 'win' && icon('trophy', 18), h('span', msg), action && h('button', { type: 'button', onclick: () => { t.remove(); action[1](); } }, action[0]));
  box.append(t); setTimeout(() => { t.classList.add('out'); setTimeout(() => t.remove(), 250); }, action ? 7000 : ms); return t;
}
export const fail = e => { console.error(e); toast(e?.message || 'No se pudo completar la acción.', { kind: 'bad' }); };
/** Envuelve un manejador: cualquier error se muestra al usuario en vez de perderse. */
export const safe = fn => async (...a) => { try { return await fn(...a); } catch (e) { fail(e); } };
export function confirmBox(title, text, ok = 'Confirmar', danger) {
  return new Promise(res => { let r = false; const d = sheet({ title, guard: true, body: h('p.muted', text), onClose: () => res(r), foot: [h('button.btn', { type: 'button', onclick: () => d.close() }, 'Cancelar'), h('button.btn.' + (danger ? 'danger' : 'primary'), { type: 'button', onclick: () => { r = true; d.close(); } }, ok)] }); });
}
/** Menú contextual. items: [texto, icono, acción, peligro?] */
export function menu(anchor, items) {
  document.querySelector('.menu')?.remove();
  const m = h('div.menu', { role: 'menu' }, items.filter(Boolean).map(([label, ic, fn, danger]) => h('button' + (danger ? '.danger' : ''), { type: 'button', role: 'menuitem', onclick: e => { e.stopPropagation(); m.remove(); safe(fn)(); } }, icon(ic, 17), label)));
  top().append(m); const r = anchor.getBoundingClientRect(), w = m.offsetWidth, ht = m.offsetHeight;
  m.style.left = Math.max(8, Math.min(innerWidth - w - 8, r.right - w)) + 'px'; m.style.top = (r.bottom + ht + 8 > innerHeight ? Math.max(8, r.top - ht - 4) : r.bottom + 4) + 'px';
  const off = e => { if (e.type === 'keydown' ? e.key === 'Escape' : !m.contains(e.target)) { m.remove(); removeEventListener('pointerdown', off, true); removeEventListener('keydown', off, true); } };
  setTimeout(() => { addEventListener('pointerdown', off, true); addEventListener('keydown', off, true); m.querySelector('button')?.focus(); });
}
let uid = 0;
export function field(label, control, hint) { const id = control.id || (control.id = 'f' + ++uid); return h('div.field', h('label', { for: id }, label), control, hint && h('small.hint', hint)); }
export function seg(options, value, onChange, label) {
  const g = h('div.seg', { role: 'radiogroup', 'aria-label': label });
  const draw = () => g.replaceChildren(...options.map(([v, text, ic]) => h('button', { type: 'button', role: 'radio', 'aria-checked': String(v === value), class: v === value ? 'on' : '', onclick: () => { if (v === value) return; value = v; draw(); onChange(v); } }, ic && icon(ic, 16), text)));
  draw(); return g;
}
/** Chips seleccionables. multi → arreglo; si no, un valor (permite deseleccionar si `clear`). */
export function chips(options, value, onChange, { multi, clear, label } = {}) {
  const g = h('div.chips', { role: 'group', 'aria-label': label }); let val = multi ? [...(value || [])] : value;
  const draw = () => g.replaceChildren(...options.map(o => { const [v, text, ic] = Array.isArray(o) ? o : [o, o]; const on = multi ? val.includes(v) : val === v; return h('button.chip' + (on ? '.on' : ''), { type: 'button', 'aria-pressed': String(on), onclick: () => { if (multi) val = on ? val.filter(x => x !== v) : [...val, v]; else val = on && clear ? null : v; draw(); onChange(val); } }, ic && icon(ic, 15), text); }));
  draw(); return g;
}
export const bar = (pct, { mark, tone, label } = {}) => h('div.bar' + (tone ? '.' + tone : ''), { role: 'progressbar', 'aria-valuenow': Math.round(pct || 0), 'aria-valuemin': 0, 'aria-valuemax': 100, 'aria-label': label || 'Progreso' }, h('i', { style: { width: Math.max(0, Math.min(100, pct || 0)) + '%' } }), mark !== null && mark !== undefined && h('b', { style: { left: Math.min(100, mark) + '%' }, title: `Esperado a la fecha: ${mark} %` }));
export function ring(pct, size = 44, text) {
  const r = size / 2 - 4, c = 2 * Math.PI * r, p = Math.max(0, Math.min(100, pct || 0));
  return s('svg', { class: 'ring', width: size, height: size, viewBox: `0 0 ${size} ${size}`, role: 'img', 'aria-label': `${Math.round(p)} %` }, s('circle', { cx: size / 2, cy: size / 2, r, class: 'ring-bg' }), s('circle', { cx: size / 2, cy: size / 2, r, class: 'ring-fg', 'stroke-dasharray': `${c * p / 100} ${c}`, transform: `rotate(-90 ${size / 2} ${size / 2})` }), text !== undefined && s('text', { x: size / 2, y: size / 2, 'text-anchor': 'middle', 'dominant-baseline': 'central', class: 'ring-tx', 'font-size': size * .28 }, text));
}
export const empty = (ic, title, text, action) => h('div.empty', h('div.empty-ic', icon(ic, 26)), h('h3', title), text && h('p', text), action);
export const head = (title, ...right) => h('div.sec-head', h('h2', title), h('div.row', right));
export const money = (v, cur = 'COP') => { try { return new Intl.NumberFormat('es-CO', { style: 'currency', currency: cur, maximumFractionDigits: Math.abs(v) < 100 && v % 1 ? 2 : 0 }).format(v); } catch { return '$ ' + Math.round(v).toLocaleString('es-CO'); } };
export const num = v => Number.isInteger(v) ? v.toLocaleString('es-CO') : v.toLocaleString('es-CO', { maximumFractionDigits: 1 });
export function download(name, text, type = 'text/plain') { const a = h('a', { href: URL.createObjectURL(new Blob([text], { type })), download: name }); document.body.append(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1000); }
export const debounce = (fn, ms) => { let t; return (...a) => { clearTimeout(t); t = setTimeout(() => fn(...a), ms); }; };

// ── Tooltip compartido (ratón y teclado)
let tipEl;
export function tip(el, text) {
  const show = () => { tipEl ||= document.body.appendChild(h('div.tip', { role: 'tooltip' })); top().append(tipEl); tipEl.textContent = typeof text === 'function' ? text() : text; tipEl.hidden = false; const r = el.getBoundingClientRect(); tipEl.style.left = Math.max(6, Math.min(innerWidth - tipEl.offsetWidth - 6, r.left + r.width / 2 - tipEl.offsetWidth / 2)) + 'px'; tipEl.style.top = (r.top - tipEl.offsetHeight - 6 < 4 ? r.bottom + 6 : r.top - tipEl.offsetHeight - 6) + 'px'; };
  const hide = () => { if (tipEl) tipEl.hidden = true; };
  el.addEventListener('pointerenter', show); el.addEventListener('pointerleave', hide); el.addEventListener('focus', show); el.addEventListener('blur', hide); el.addEventListener('pointerdown', hide); return el;
}
// ── Gráficos. Una sola escala por gráfico; el color lleva identidad, el texto va en tinta.
/** Barras verticales. data: [{label, v, v2?, tip}] ; v2 = periodo anterior (gris) */
export function bars(data, { height = 140, fmtV = num, legend } = {}) {
  const max = Math.max(1, ...data.flatMap(d => [d.v || 0, d.v2 || 0])), two = data.some(d => d.v2 !== undefined), W = 100 / data.length;
  const g = h('div.chart', legend && h('div.legend', legend.map((l, i) => h('span', h('i.sw.s' + (i + 1)), l))),
    h('div.bars', { style: { height: height + 'px' }, role: 'img', 'aria-label': data.map(d => `${d.label}: ${fmtV(d.v || 0)}`).join(', ') }, h('span.axis-max', fmtV(max)),
      data.map(d => tip(h('div.bcol', { tabindex: 0, style: { width: W + '%' } }, h('div.bpair', two && h('i.b2', { style: { height: (d.v2 || 0) / max * 100 + '%' } }), h('i.b1', { style: { height: (d.v || 0) / max * 100 + '%' } })), h('small', d.label)), d.tip || `${d.label}: ${fmtV(d.v || 0)}`))));
  return g;
}
/** Barras horizontales con etiqueta directa (magnitud por categoría) */
export const hbars = (data, fmtV = num) => { const max = Math.max(1, ...data.map(d => d.v)); return h('div.hbars', data.map(d => h('div.hbar', h('span.hl', d.dot && h('i.dot', { style: { background: d.dot } }), d.label), h('div.ht', h('i', { style: { width: d.v / max * 100 + '%' } })), h('span.hv', fmtV(d.v))))); };
/** Línea con puntos; data: [{label, v|null, tip}] en escala [min,max] */
export function line(data, { min = 0, max, height = 120 } = {}) {
  const pts = data.map((d, i) => ({ ...d, i })).filter(d => d.v !== null && d.v !== undefined); max ??= Math.max(1, ...pts.map(d => d.v));
  const W = 600, H = height, px = i => data.length < 2 ? W / 2 : 14 + i * (W - 28) / (data.length - 1), py = v => H - 14 - (v - min) / (max - min || 1) * (H - 28);
  const svg = s('svg', { class: 'line', viewBox: `0 0 ${W} ${H}`, preserveAspectRatio: 'none', role: 'img', 'aria-label': pts.map(p => `${p.label}: ${num(p.v)}`).join(', ') }, [0, .5, 1].map(f => s('line', { x1: 0, x2: W, y1: py(min + (max - min) * f), y2: py(min + (max - min) * f), class: 'gridl' })), pts.length > 1 && s('path', { d: pts.map((p, k) => `${k ? 'L' : 'M'}${px(p.i).toFixed(1)} ${py(p.v).toFixed(1)}`).join(' '), class: 'ln' }));
  const wrap = h('div.chart.linewrap', { style: { height: H + 'px' } }, svg, pts.map(p => tip(h('i.pt', { tabindex: 0, style: { left: px(p.i) / W * 100 + '%', top: py(p.v) / H * 100 + '%' } }), p.tip || `${p.label}: ${num(p.v)}`)));
  return h('div', wrap, h('div.xlabels', h('span', data[0]?.label), h('span', data.at(-1)?.label)));
}
/** Calendario de calor. cells: [{date, v (0..1|null), tip, on?}] en columnas por semana (lunes arriba) */
export function heat(cells, onPick) {
  return h('div.heat', { role: 'img', 'aria-label': 'Calendario de actividad' }, cells.map(c => c ? tip(h((onPick ? 'button' : 'i') + '.hc' + (c.cls ? '.' + c.cls : ''), { type: onPick ? 'button' : null, tabindex: 0, 'aria-label': c.tip, style: c.v ? { '--a': Math.max(.18, Math.min(1, c.v)) } : null, class: c.v ? 'on' : c.v === null ? 'na' : '', onclick: onPick && (e => onPick(c, e.currentTarget)) }), c.tip) : h('i.hc.blank')));
}
/** Radar (rueda de la vida / dimensiones). axes: [{label, v, v2?}] escala 0..max; onSet permite fijar valores tocando el eje. */
export function radar(axes, { max = 10, size = 300, onSet } = {}) {
  const n = axes.length, c = size / 2, R = c - 46, ang = i => -Math.PI / 2 + i * 2 * Math.PI / n, pt = (i, v) => [c + Math.cos(ang(i)) * R * v / max, c + Math.sin(ang(i)) * R * v / max];
  const poly = k => axes.map((a, i) => pt(i, a[k] || 0).map(x => x.toFixed(1)).join(',')).join(' ');
  const svg = s('svg', { class: 'radar', viewBox: `-44 0 ${size + 88} ${size}`, role: 'img', 'aria-label': axes.map(a => `${a.label}: ${a.v ?? 'sin dato'}`).join(', ') },
    [.25, .5, .75, 1].map(f => s('polygon', { points: axes.map((_, i) => pt(i, max * f).join(',')).join(' '), class: 'rg' })), axes.map((_, i) => s('line', { x1: c, y1: c, x2: pt(i, max)[0], y2: pt(i, max)[1], class: 'rg' })),
    axes.some(a => a.v2) && s('polygon', { points: poly('v2'), class: 'r2' }), axes.some(a => a.v) && s('polygon', { points: poly('v'), class: 'r1' }), axes.map((a, i) => a.v ? s('circle', { cx: pt(i, a.v)[0], cy: pt(i, a.v)[1], r: 3.5, class: 'rp' }) : null),
    axes.map((a, i) => { const [x, y] = pt(i, max * 1.17), co = Math.cos(ang(i)); const words = a.label.split(' '), l1 = words.length > 1 ? words.slice(0, Math.ceil(words.length / 2)).join(' ') : a.label, l2 = words.length > 1 ? words.slice(Math.ceil(words.length / 2)).join(' ') : ''; return s('text', { x, y, class: 'rl', 'text-anchor': Math.abs(co) < .3 ? 'middle' : co > 0 ? 'start' : 'end' }, s('tspan', { x, dy: l2 ? '-0.3em' : '0.35em' }, l1), l2 && s('tspan', { x, dy: '1.15em' }, l2)); }));
  if (onSet) { svg.classList.add('pick'); svg.addEventListener('click', e => { const r = svg.getBoundingClientRect(), x = (e.clientX - r.left) / r.width * (size + 88) - 44 - c, y = (e.clientY - r.top) / r.height * size - c, d = Math.hypot(x, y); if (d > R * 1.12) return; let a = Math.atan2(y, x) + Math.PI / 2; if (a < 0) a += 2 * Math.PI; onSet(Math.round(a / (2 * Math.PI / n)) % n, Math.max(1, Math.min(max, Math.round(d / R * max)))); }); }
  return svg;
}
/** Arco del día: el relleno es el progreso; el sol marca la hora dentro de tu jornada. */
/** Anillo del día (la firma de Cénit): el trazo es el progreso; el punto, por dónde va el día. */
export function dayRing(pct, dayFrac) {
  const S = 116, c = S / 2, r = 50, L = 2 * Math.PI * r, p = Math.max(0, Math.min(100, pct || 0)), f = Math.max(0, Math.min(1, dayFrac)), a = 2 * Math.PI * f - Math.PI / 2;
  return s('svg', { viewBox: `0 0 ${S} ${S}`, role: 'img', 'aria-label': `Progreso de hoy: ${Math.round(p)} %. El punto marca por dónde va tu día: ${Math.round(f * 100)} %.` }, s('defs', s('linearGradient', { id: 'ring-g', x1: 0, y1: 0, x2: 1, y2: 1 }, s('stop', { offset: 0, class: 'g1' }), s('stop', { offset: 1, class: 'g2' }))), s('circle', { cx: c, cy: c, r, class: 'arc-bg' }), p > 0 && s('circle', { cx: c, cy: c, r, class: 'arc-fg', stroke: 'url(#ring-g)', 'stroke-dasharray': `${L * p / 100} ${L}`, transform: `rotate(-90 ${c} ${c})` }), s('circle', { cx: c + Math.cos(a) * r, cy: c + Math.sin(a) * r, r: 6, class: 'arc-sun' }));
}
