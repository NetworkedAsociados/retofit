import { h, icon, toast, sheet, safe, fail } from './ui.js';
import * as store from './store.js';
import { db } from './store.js';
import * as api from './api.js';
import * as A from './actions.js';
import { toMin, addDays, fmt } from './domain/dates.js';
import { onDay } from './domain/tasks.js';
import { active as activeHabits, doneOn, isScheduled } from './domain/habits.js';
import { newUnlocks } from './domain/game.js';
import { upcoming } from './domain/finance.js';
import { MODULES } from './domain/schema.js';
import { FOOT, LEAD, MENU, SHORT, TAB, entries, entryOf, mobileMenu } from './domain/menu.js';
import { on, go } from './common.js';
import { createSheet } from './forms.js';
import authView from './views/auth.js';
import onboarding from './views/onboarding.js';
import today from './views/today.js';
import agenda, { leave as leaveAgenda } from './views/agenda.js';
import tasks from './views/tasks.js';
import inbox from './views/inbox.js';
import goals from './views/goals.js';
import habits from './views/habits.js';
import projects from './views/projects.js';
import areas from './views/areas.js';
import focus from './views/focus.js';
import review from './views/review.js';
import progress from './views/progress.js';
import journal from './views/journal.js';
import finance from './views/finance.js';
import assistant from './views/assistant.js';
import settingsView from './views/settings.js';
import { fisico, rutina, comida, medidas, fotos, leave as leaveFisico } from './views/fisico.js';
import { entrenador, leave as leaveCoach } from './views/entrenador.js';
import * as lock from './lock.js';

const R = { // ruta → [título, icono, vista, módulo, descripción]
  today: ['Hoy', 'sun', today], agenda: ['Agenda', 'calendar', agenda], tasks: ['Actividades', 'check', tasks], inbox: ['Bandeja', 'inbox', inbox],
  fisico: ['Cambio físico', 'flame', fisico, 'fisico', 'Tu reto, medidas y fotos'], rutina: ['Rutina', 'bolt', rutina, 'fisico'], comida: ['Comida', 'cup', comida, 'fisico'], medidas: ['Medidas', 'scale', medidas, 'fisico'], fotos: ['Fotos', 'eye', fotos, 'fisico'], entrenador: ['Entrenador', 'users', entrenador, 'fisico'],
  goals: ['Objetivos', 'target', goals, 'goals'], habits: ['Hábitos', 'repeat', habits, 'habits', 'Tus rutinas y su constancia'], projects: ['Proyectos', 'folder', projects, 'projects'], areas: ['Áreas de vida', 'wheel', areas, 'wheel'],
  focus: ['Concentración', 'timer', focus, 'focus'], review: ['Cerrar el día', 'moon', review], progress: ['Progreso', 'chart', progress, null, 'Resumen, informes y logros'], journal: ['Diario y notas', 'book', journal, 'journal', 'Lo que piensas y aprendes'], finance: ['Finanzas', 'wallet', finance, 'finance', 'Lo que entra, sale y vence'],
  assistant: ['Asistente', 'sparkle', assistant, null, 'Propuestas para tu día'], settings: ['Ajustes', 'settings', settingsView, null, 'Cuenta, módulos y apariencia']
};
const visible = k => (!R[k][3] || on(R[k][3])) && (k !== 'entrenador' || !!api.coach); // el entrenador necesita el servidor de la versión publicada
const PRIVATE = MENU.find(g => g[0] === 'fisico'); // pantallas detrás del PIN
const root = document.getElementById('app');
let shell, mainEl, lastMin = -1, dev = false, booted = false, lastRoute = '', lastDay = '', enterT;
const parse = () => { const [path, q] = location.hash.replace(/^#\/?/, '').split('?'); const [name, id] = path.split('/'); return { name: R[name] ? name : 'today', id: id ? decodeURIComponent(id) : null, q: new URLSearchParams(q || '') }; };

function theme() {
  const s = store.settings(), t = s.theme === 'auto' ? (matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light') : s.theme, d = document.documentElement;
  d.dataset.theme = t; d.dataset.accent = s.accent || 'networked'; document.querySelector('meta[name=theme-color]').content = t === 'dark' ? '#050912' : '#f3f4f8';
  try { localStorage.setItem('cenit.look', JSON.stringify([t, d.dataset.accent])); } catch {}
}
function syncBadge() {
  const i = store.info(), off = i.status === 'offline' || !navigator.onLine;
  const [ic, text, warn] = i.error ? ['alert', i.error, 1] : i.status === 'auth' ? ['lock', 'Sesión vencida', 1] : off ? ['offline', i.pending ? `Sin conexión · ${i.pending} ${i.pending === 1 ? 'cambio guardado' : 'cambios guardados'} aquí` : 'Sin conexión · todo guardado aquí', 1] : i.status === 'retry' ? ['offline', i.pending ? `Sin respuesta del servidor · ${i.pending} ${i.pending === 1 ? 'cambio guardado' : 'cambios guardados'} aquí; se reintenta solo` : 'Sin respuesta del servidor · se reintenta solo', 1] : i.held ? ['alert', `Cuenta sin espacio · ${i.held} ${i.held === 1 ? 'cambio guardado' : 'cambios guardados'} solo aquí`, 1] : i.pending || i.status === 'syncing' ? ['refresh', 'Sincronizando…'] : ['cloud', 'Sincronizado'];
  return h('span.sync' + (warn ? '.warn' : ''), { role: 'status', title: text }, icon(ic, 15), h('span', text));
}
const pendingInbox = () => db.inbox.filter(x => x.status === 'open').length;
const count = n => n > 0 && h('span.count', { 'aria-label': `${n} por procesar` }, n);
const sectionName = (g, k) => k === g[0] && LEAD[k] || R[k][0];
// Entradas que la persona dejó desplegadas en este dispositivo (la sección donde está siempre se ve abierta).
const opened = () => { try { return JSON.parse(localStorage.getItem('cenit.menu') || '[]'); } catch { return []; } };
function navEntry(g, cur) {
  const [lead] = g, [title, ic] = R[lead], here = g.includes(cur), n = g.includes('inbox') ? pendingInbox() : 0;
  if (g.length === 1) return h('a' + (here ? '.on' : ''), { href: '#/' + lead, 'aria-current': here ? 'page' : null }, icon(ic), title, count(n));
  const open = here || opened().includes(lead), id = 'nav-' + lead;
  const box = h('div.nav-group' + (open ? '.open' : '') + (here ? '.here' : ''),
    h('div.nav-top', h('a', { href: '#/' + lead }, icon(ic), title, count(n)),
      !here && h('button.nav-tog', { type: 'button', 'aria-expanded': String(open), 'aria-controls': id, 'aria-label': `Secciones de ${title}`, title: 'Ver secciones', onclick: e => { const o = box.classList.toggle('open'); e.currentTarget.setAttribute('aria-expanded', String(o)); try { localStorage.setItem('cenit.menu', JSON.stringify(o ? [...opened(), lead] : opened().filter(k => k !== lead))); } catch {} } }, icon('down', 14))),
    h('div.nav-sub', { id }, g.map(k => h('a' + (k === cur ? '.on' : ''), { href: '#/' + k, 'aria-current': k === cur ? 'page' : null }, sectionName(g, k), k === 'inbox' && count(n)))));
  return box;
}
function nav(cur) {
  return h('nav.side', { 'aria-label': 'Principal' }, h('div.brand', icon('sun', 26), h('span.grow', 'Reto Diario Net')), h('button.btn.primary.new', { type: 'button', onclick: () => createSheet() }, icon('plus', 18), 'Crear'),
    entries(visible).map(g => navEntry(g, cur)), h('div.side-foot', FOOT.map(k => navEntry([k], cur)), syncBadge()));
}
/** En el celular, las secciones hermanas van como pestañas arriba de la pantalla. */
function tabs(cur) {
  const g = entryOf(entries(visible), cur); if (!g || g.length < 2 || (g[0] === 'fisico' && !lock.isOpen())) return null;
  return h('nav.tabs.only-m' + (g.length > 4 ? '.many' : ''), { 'aria-label': `Secciones de ${R[g[0]][0]}` }, g.map(k => h('a' + (k === cur ? '.on' : ''), { href: '#/' + k, 'aria-current': k === cur ? 'page' : null, 'aria-label': g.length > 5 && k === 'entrenador' ? R[k][0] : null }, g.length > 5 && k === 'entrenador' ? icon(R[k][1], 19) : TAB[k] || sectionName(g, k), k === 'inbox' && count(pendingInbox()))));
}
function moreSheet() {
  let sh; const cur = parse().name, row = g => { const k = g[0], [title, ic, , , d] = R[k], here = g.includes(cur); return h('a.more-row' + (here ? '.on' : ''), { href: '#/' + k, 'aria-current': here ? 'page' : null, onclick: () => sh.close() }, h('span.more-ic', icon(ic)), h('span.grow', h('b', title), h('small', d)), icon('right', 16)); };
  sh = sheet({ title: 'Más', body: h('div', mobileMenu(visible).more.map(row), h('div.more-foot', FOOT.map(k => row([k]))), syncBadge()) });
}
function render() {
  if (!store.state.ready) return;
  const s = store.settings(), info = store.info(); theme();
  if (!s.onboarded) { shell = null; if (!info.firstSync && navigator.onLine && info.status !== 'retry') return root.replaceChildren(h('div.auth', h('p.muted', 'Preparando tu espacio…'))); if (!root.querySelector('.onb')) root.replaceChildren(onboarding(render)); return; }
  const r = parse(), c = A.clock(), [title, , view] = R[r.name];
  if (!shell) { mainEl = h('main', { id: 'main', tabindex: -1 }); shell = h('div.shell'); root.replaceChildren(shell); }
  const act = document.activeElement, fk = act?.dataset?.fk, pos = fk && 'selectionStart' in act ? [act.selectionStart, act.selectionEnd] : null, y = scrollY;
  let body; try { body = view({ today: c.date, now: c.min, settings: s, id: r.id, q: r.q, render }); } catch (e) { console.error(e); body = h('div.card', h('h2', 'Esta pantalla tuvo un problema'), h('p.muted', 'Tus datos están a salvo. Detalle técnico: ' + e.message), h('button.btn', { type: 'button', style: 'margin-top:10px', onclick: () => location.reload() }, 'Recargar')); }
  mainEl.replaceChildren(...[info.status === 'auth' && h('div.banner', icon('lock', 18), h('span.grow', 'Tu sesión venció. Tus cambios siguen guardados en este dispositivo; entra de nuevo para sincronizarlos.'), h('button.btn.sm', { type: 'button', onclick: () => location.reload() }, 'Entrar')), body].filter(Boolean));
  const { bar, more } = mobileMenu(visible), inMore = FOOT.includes(r.name) || !!entryOf(more, r.name), inb = pendingInbox();
  const mob = g => { const k = g[0], here = g.includes(r.name); return h('a' + (here ? '.on' : ''), { href: '#/' + k, 'aria-current': here ? 'page' : null }, h('span.bic', icon(R[k][1], 22), g.includes('inbox') && inb > 0 && h('i.bdot', { role: 'img', 'aria-label': `${inb} en la bandeja` })), SHORT[k] || R[k][0]); };
  const side = shell.querySelector('.side')?.scrollTop || 0;
  shell.replaceChildren(nav(r.name), h('div', { style: 'min-width:0' }, h('header.topbar', h('div.brand', icon('sun', 22), R[entryOf(entries(visible), r.name)?.[0] || r.name][0]), h('a.icon-btn', { href: '#/assistant', 'aria-label': 'Asistente' }, icon('sparkle'))), tabs(r.name), mainEl),
    h('nav.bottom', { 'aria-label': 'Navegación' }, mob(bar[0]), mob(bar[1]), h('button', { type: 'button', 'aria-label': 'Crear', onclick: () => createSheet() }, h('span.fab', { style: 'display:grid;place-items:center' }, icon('plus', 26))), mob(bar[2]), h('button' + (inMore ? '.on' : ''), { type: 'button', 'aria-haspopup': 'dialog', onclick: moreSheet }, h('span.bic', icon('menu', 22)), 'Más')));
  shell.querySelector('.side').scrollTop = side;
  document.title = `${title} · Reto Diario Net`;
  const rk = r.name + '/' + (r.id || ''); if (rk !== lastRoute) { lastRoute = rk; mainEl.classList.add('enter'); clearTimeout(enterT); enterT = setTimeout(() => mainEl.classList.remove('enter'), 450); }
  if (fk) { const el = mainEl.querySelector(`[data-fk="${CSS.escape(fk)}"]`); if (el) { el.focus({ preventScroll: true }); if (pos) try { el.setSelectionRange(...pos); } catch {} } }
  if (scrollY !== y) scrollTo(0, y);
}
let raf; const queue = () => { cancelAnimationFrame(raf); raf = requestAnimationFrame(() => { render(); unlockSoon(); }); };

// ── Recordatorios (mientras la app está abierta o instalada en segundo plano)
async function notify(title, body, to) {
  toast(`${title}${body ? ' · ' + body : ''}`, { action: ['Ver', () => go(to)], ms: 9000 });
  if (globalThis.Notification?.permission !== 'granted') return;
  try { const reg = await navigator.serviceWorker?.getRegistration(); if (reg) await reg.showNotification(title, { body, icon: '/icons/icon-192.png', badge: '/icons/aviso.png', tag: title, data: { to } }); else new Notification(title, { body, icon: '/icons/icon-192.png' }); } catch {}
}
function reminders() {
  const s = store.settings(); if (!s.onboarded || !s.notify) return; const c = A.clock(), key = `cenit.fired.${c.date}`;
  let fired; try { fired = new Set(JSON.parse(localStorage.getItem(key) || '[]')); } catch { fired = new Set(); }
  const due = (id, at, title, body, to) => { if (c.min >= at && c.min < at + 45 && !fired.has(id)) { fired.add(id); notify(title, body, to); } };
  for (const i of onDay(db, c.date)) if (i.time && !i.done && i.task.reminder !== null && i.task.reminder < 1440) due('t' + i.key, toMin(i.time) - i.task.reminder, i.task.title, i.task.reminder ? `Empieza a las ${fmt.time(i.time)}` : 'Es ahora', 'today');
  for (const i of onDay(db, addDays(c.date, 1))) if (i.time && !i.done && i.task.reminder === 1440) due('d' + i.key, toMin(i.time), i.task.title, `Mañana a las ${fmt.time(i.time)}`, 'agenda');
  if (on('habits')) for (const hb of activeHabits(db)) if (hb.reminder && hb.time && isScheduled(hb, c.date) && !doneOn(db, hb, c.date)) due('h' + hb.id, toMin(hb.time), hb.name, 'Tu hábito de hoy', 'habits');
  const day = db.idx('day', c.date);
  if (s.planAt && !day?.startedAt) due('plan', toMin(s.planAt), 'Planifica tu día', 'Cinco minutos para elegir lo importante', 'today');
  if (s.reviewAt && !day?.endedAt) due('review', toMin(s.reviewAt), 'Cierra tu día', 'Una evaluación breve antes de descansar', 'review');
  if (on('finance')) for (const b of upcoming(db, c.date, 0).filter(x => x.bill.kind === 'expense' && x.date === c.date)) due('b' + b.bill.id, toMin(s.dayStart) + 60, `Vence hoy: ${b.bill.name}`, '', 'finance');
  try { localStorage.setItem(key, JSON.stringify([...fired])); for (const k of Object.keys(localStorage)) if (k.startsWith('cenit.fired.') && k !== key) localStorage.removeItem(k); } catch {}
}
// ── Logros: solo tras la primera sincronización, para no celebrar dos veces en un dispositivo nuevo
let ut; function unlockSoon() { clearTimeout(ut); ut = setTimeout(() => { const s = store.settings(), i = store.info(); if (!s.onboarded || !on('game') || !(i.firstSync || !navigator.onLine)) return; try { const l = newUnlocks(db, A.today(), s); if (!l.length) return; for (const u of l) store.put('unlock', u.id, { kind: u.kind, date: u.date, title: u.title, xp: u.xp }); const b = l.find(u => u.kind === 'badge') || l[0]; toast(`${b.kind === 'badge' ? 'Logro' : 'Misión cumplida'}: ${b.title} · +${l.reduce((x, u) => x + u.xp, 0)} XP${l.length > 1 ? ` (${l.length} en total)` : ''}`, { kind: 'win', action: ['Ver', () => go('progress?tab=logros')] }); } catch (e) { console.error(e); } }, 900); }

/** Esta dirección cambió. Primero guarda en la cuenta lo que falte por sincronizar y luego lleva a la nueva. Si no se puede (sin conexión, sin espacio), se sigue usando aquí. */
async function moveOut() {
  root.replaceChildren(h('div.auth', h('div.auth-box.card', h('h2', 'Cénit y Reto Fit ahora son Reto Diario Net'), h('p.muted', { role: 'status' }, 'Guardando tus cambios y abriendo la dirección nueva…'))));
  for (let n = 0; n < 40; n++) { const i = store.info(); if (i.status === 'ok' && !i.pending) break; if (['offline', 'retry', 'auth'].includes(i.status) || (i.status === 'ok' && i.held === i.pending)) break; await new Promise(r => setTimeout(r, 250)); }
  const i = store.info(); if (i.status !== 'ok' || i.pending) return false;
  try { await api.logout(); } catch {} await store.wipeLocal(); localStorage.removeItem('cenit.user');
  location.replace(`${api.moved}?desde=cenit`); return true;
}
async function start(user) {
  try { localStorage.setItem('cenit.user', JSON.stringify(user)); } catch {}
  await store.open(user); if (api.moved && await moveOut()) return;
  store.subscribe(queue); store.subscribe(() => { if (on('fisico')) A.planChanged(); });
  lock.init(() => { if (PRIVATE.includes(parse().name)) render(); });
  addEventListener('hashchange', () => { leaveAgenda(); leaveFisico(); if (parse().name !== 'entrenador') leaveCoach(); if (!PRIVATE.includes(parse().name)) lock.lock(); render(); scrollTo(0, 0); mainEl?.focus({ preventScroll: true }); });
  matchMedia('(prefers-color-scheme: dark)').addEventListener('change', theme);
  setInterval(() => { const c = A.clock(); reminders(); if (c.min !== lastMin) { lastMin = c.min; const next = lastDay && lastDay !== c.date; if ((['today', 'agenda'].includes(parse().name) || (next && PRIVATE.includes(parse().name))) && !document.querySelector('dialog[open]') && !['INPUT', 'TEXTAREA', 'SELECT'].includes(document.activeElement?.tagName)) { lastDay = c.date; render(); } else lastDay ||= c.date; } }, 20000);
  navigator.serviceWorker?.addEventListener('message', e => { if (e.data?.go) go(e.data.go); });
  booted = true; render(); reminders();
  if (parse().q.get('crear')) { history.replaceState(null, '', '#/today'); createSheet(); }
}
export async function signOut() {
  const i = store.info(); if (i.pending && !confirm(`Hay ${i.pending} cambios sin sincronizar que se perderán si sales ahora. ¿Salir de todos modos?`)) return;
  try { await api.logout(); } catch {} await store.wipeLocal(); try { localStorage.removeItem('cenit.user'); } catch {} location.hash = ''; location.reload();
}
async function boot() {
  // Publicada en internet, Cénit solo se usa por https: así la contraseña nunca viaja sin cifrar.
  if (api.mode === 'supabase' && location.protocol === 'http:' && !/^(localhost|127\.0\.0\.1|\[::1\])$|\.localhost$|\.test$/.test(location.hostname)) return location.replace('https:' + location.href.slice(5));
  // Nadie puede mostrar Cénit dentro de otra página (hay hospedajes que no envían la cabecera que lo impide).
  try { if (top !== self && top.location.origin !== location.origin) throw 0; } catch { return root.replaceChildren(h('div.auth', h('div.auth-box.card', h('h2', 'Abre Reto Diario Net en su propia pestaña'), h('p.muted', 'Por seguridad, Reto Diario Net no funciona incrustado dentro de otra página.'), h('a.btn.primary', { href: location.href, target: '_blank', rel: 'noopener', style: 'margin-top:12px;text-decoration:none' }, 'Abrir Reto Diario Net')))); }
  try { const [t, a] = JSON.parse(localStorage.getItem('cenit.look') || '[]'); if (t) { document.documentElement.dataset.theme = t; document.documentElement.dataset.accent = a; } } catch {}
  let health = {}; try { health = await api.health(); } catch {}
  dev = !!health.dev;
  // Instalada puede pasar días sin recargarse: al volver, busca una versión nueva (como mucho una vez por hora).
  if ('serviceWorker' in navigator) { if (dev) navigator.serviceWorker.getRegistrations().then(l => l.forEach(r => r.unregister())); else { const had = !!navigator.serviceWorker.controller; let seen = Date.now(); navigator.serviceWorker.register('/sw.js').then(r => document.addEventListener('visibilitychange', () => { if (!document.hidden && Date.now() - seen > 36e5) { seen = Date.now(); r.update().catch(() => {}); } })).catch(() => {}); navigator.serviceWorker.addEventListener('controllerchange', () => { if (had) toast('Hay una versión nueva de Reto Diario Net', { action: ['Actualizar', () => location.reload()], ms: 20000 }); }); } }
  const from = new URLSearchParams(location.search), merged = from.has('desde') || !!localStorage.getItem('retofit-sesion'); // viene de una dirección anterior, o aquí usaba Reto Fit
  if (from.has('desde') || from.has('elegir') || from.has('entrar')) history.replaceState(null, '', location.pathname + location.hash);
  if (api.moved && !localStorage.getItem('cenit.user')) return location.replace(`${api.moved}?desde=cenit${location.hash}`);
  // Enlace de invitación: #invitacion=CÓDIGO. Va tras «#» para que el código no llegue a ningún servidor de páginas.
  const inviteCode = /^#invitacion=([\w-]{10,60})$/.exec(location.hash)?.[1] || '';
  if (inviteCode) history.replaceState(null, '', location.pathname);
  let user = null;
  try { user = (await api.me()).user; } catch (e) { if (e.network) { try { user = JSON.parse(localStorage.getItem('cenit.user')); } catch {} if (!user) return root.replaceChildren(h('div.auth', h('div.auth-box.card', h('h2', 'Sin conexión'), h('p.muted', 'Necesitas conexión la primera vez que entras en este dispositivo. Después, Reto Diario Net funciona sin red.'), h('button.btn.primary', { type: 'button', style: 'margin-top:12px', onclick: () => location.reload() }, 'Reintentar')))); } }
  if (user) return start(user);
  const auth = authView({ signup: health.signup !== false, invite: !!health.invite, inviteCode, done: u => start(u) });
  if (merged && !api.moved) auth.append(h('p.merged', h('b', 'Cénit y Reto Fit ahora son Reto Diario Net.'), ' Entra con tu correo y tu contraseña de siempre.'));
  root.replaceChildren(auth);
}
addEventListener('unhandledrejection', e => { if (booted && e.reason?.message && !e.reason.network) fail(e.reason); });
boot().catch(e => { console.error(e); root.replaceChildren(h('div.auth', h('div.auth-box.card', h('h2', 'No se pudo iniciar'), h('p.muted', e.message || 'Error desconocido'), h('button.btn', { type: 'button', style: 'margin-top:12px', onclick: () => location.reload() }, 'Reintentar')))); });
export { MODULES, safe };
