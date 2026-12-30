// Cerradura del módulo Cambio físico. El PIN se guarda como huella (PBKDF2 con sal) en los ajustes de la cuenta: vale en todos los dispositivos.
// Es una cerradura de pantalla: no cifra los datos. Quien tenga la contraseña de la cuenta puede crear otro PIN.
import { h, icon, sheet, field, toast, safe } from './ui.js';
import * as store from './store.js';
import * as api from './api.js';

const LIMIT = 5 * 60000, TRIES = 5, WAIT = 60000, ITER = 250000, KEY = 'cenit.pin';
let open = false, last = 0, turn = 0, // `turn` cambia cada vez que se sale: lo que estaba a medio comprobar ya no abre
  picking = false, redraw = () => {}, busy = false, tick;
let P = { v: '', first: null, err: '', reset: false };
const clean = (err = '') => { P = { v: '', first: null, err, reset: false }; };
const hex = b => [...new Uint8Array(b)].map(x => x.toString(16).padStart(2, '0')).join('');
const bytes = s => Uint8Array.from(s.match(/../g), x => parseInt(x, 16));
async function digest(pin, salt, iter) {
  if (!globalThis.crypto?.subtle) throw new Error('Abre Reto Diario Net con https para poder usar el PIN.');
  const k = await crypto.subtle.importKey('raw', new TextEncoder().encode(pin), 'PBKDF2', false, ['deriveBits']);
  return hex(await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt: bytes(salt), iterations: iter }, k, 256));
}
export const hasPin = () => !!store.settings().pin;
export const isOpen = () => open;
async function savePin(pin) { const salt = hex(crypto.getRandomValues(new Uint8Array(16))); store.setSettings({ pin: { salt, hash: await digest(pin, salt, ITER), iter: ITER } }); fails(0); }
// Los intentos fallidos se cuentan en el dispositivo, para que recargar la página no los borre.
const readFails = () => { try { return JSON.parse(localStorage.getItem(KEY)) || {}; } catch { return {}; } };
const fails = (n, until = 0) => { try { n || until ? localStorage.setItem(KEY, JSON.stringify({ n, until })) : localStorage.removeItem(KEY); } catch {} };
export const waiting = () => { const w = (readFails().until || 0) - Date.now(); return w > 0 ? Math.min(w, WAIT) : 0; };
/** Comprueba el PIN y lleva la cuenta de fallos. Lanza un error con el texto para la persona. */
async function check(pin) {
  if (waiting()) throw new Error(`Demasiados intentos. Espera ${Math.ceil(waiting() / 1000)} segundos.`);
  const s = store.settings().pin; if (!s) return;
  if (await digest(pin, s.salt, s.iter) === s.hash) return fails(0);
  const n = (readFails().n || 0) + 1;
  if (n >= TRIES) { fails(0, Date.now() + WAIT); throw new Error('Demasiados intentos. Espera 1 minuto.'); }
  fails(n); throw new Error(`PIN incorrecto. Te ${TRIES - n === 1 ? 'queda 1 intento' : `quedan ${TRIES - n} intentos`}.`);
}

const onLock = new Set(); export const whenLocked = fn => onLock.add(fn);
export function lock() {
  turn++;
  if (!open) { if (P.v || P.first || P.reset) { clean(); redraw(); } return; } // un PIN a medio crear también se olvida al salir
  open = false; clean(); for (const fn of onLock) fn(); document.querySelectorAll('dialog[open]').forEach(d => d.close()); redraw();
}
const enter = () => { open = true; last = Date.now(); clean(); redraw(); };
const alive = () => { if (open) last = Date.now(); };
const expired = () => open && Date.now() - last > LIMIT;
/** Elegir o tomar una foto saca a la persona de Cénit un momento: esa salida no bloquea. */
export const pickStart = () => { picking = true; alive(); };
export const pickEnd = () => { picking = false; alive(); };
export function init(render) {
  redraw = render;
  for (const e of ['pointerdown', 'keydown', 'scroll']) addEventListener(e, () => expired() ? lock() : alive(), { passive: true, capture: true });
  document.addEventListener('visibilitychange', () => { if (document.hidden) { if (!picking) lock(); } else if (expired()) lock(); });
  addEventListener('pagehide', () => { if (!picking) lock(); });
  setInterval(() => { if (expired()) lock(); }, 10000);
}

/** Pantalla del PIN: lo crea la primera vez y después lo pide. */
export function pinView() {
  const create = !hasPin() || P.reset, box = h('div.pin', { tabindex: -1, role: 'group', 'aria-label': create ? 'Crear PIN' : 'Escribir PIN' });
  const done = async () => {
    const v = P.v, t = turn; busy = true; paint();
    try {
      if (!create) { await check(v); if (t === turn) enter(); }
      else if (!P.first) { P.first = v; P.v = ''; }
      else if (P.first !== v) { const r = P.reset; clean('No coinciden. Empieza de nuevo.'); P.reset = r; }
      else { await savePin(v); if (t === turn) enter(); toast('PIN guardado'); }
    } catch (e) { P.v = ''; P.err = e.message; } finally { busy = false; }
    if (!open && box.isConnected) paint();
  };
  const key = k => { if (busy || waiting()) return; P.err = ''; if (k === 'b') P.v = P.v.slice(0, -1); else if (P.v.length < 4) P.v += k; paint(); if (k !== 'b' && P.v.length === 4) done(); };
  const paint = () => {
    const w = !create && waiting(), msg = w ? `Demasiados intentos. Espera ${Math.ceil(w / 1000)} segundos.` : P.err;
    clearTimeout(tick); if (w) tick = setTimeout(() => { if (box.isConnected) { P.err = ''; paint(); } }, Math.min(1000, w));
    box.className = 'pin' + (msg ? ' bad' : '');
    box.replaceChildren(h('div.pin-ic', icon('lock', 28)), h('h1', create ? (P.first ? 'Repite tu PIN' : P.reset ? 'Crea un PIN nuevo' : 'Crea tu PIN') : 'Cambio físico'),
      h('p', create ? 'Cuatro números. Protege tus fotos y medidas si alguien toma tu celular con Reto Diario Net abierto.' : 'Escribe tu PIN para entrar.'),
      h('div.pts', { role: 'img', 'aria-label': `${P.v.length} de 4 números` }, [0, 1, 2, 3].map(i => h('i' + (i < P.v.length ? '.on' : '')))), h('div.err', { role: 'alert' }, msg || (busy ? h('span.muted', 'Comprobando…') : '')),
      h('div.keys', [1, 2, 3, 4, 5, 6, 7, 8, 9].map(k => h('button', { type: 'button', disabled: !!w, onclick: () => key(String(k)) }, k)), h('span'), h('button', { type: 'button', disabled: !!w, onclick: () => key('0') }, '0'), h('button.del', { type: 'button', 'aria-label': 'Borrar', onclick: () => key('b') }, icon('left'))),
      ...(create ? [] : [h('button.linkish', { type: 'button', onclick: forgot }, 'Olvidé mi PIN')]));
  };
  box.addEventListener('keydown', e => { if (/^\d$/.test(e.key)) { e.preventDefault(); key(e.key); } else if (e.key === 'Backspace') { e.preventDefault(); key('b'); } });
  paint(); setTimeout(() => { if (box.isConnected && !document.querySelector('dialog[open]')) box.focus({ preventScroll: true }); }); return box;
}
function forgot() {
  const a = h('input', { type: 'password', autocomplete: 'current-password' });
  const ok = safe(async () => { if (!a.value) throw new Error('Escribe tu contraseña.'); const t = turn; await api.checkPassword(a.value); if (t !== turn) return; sh.close(); fails(0); clean(); P.reset = true; redraw(); });
  a.onkeydown = e => { if (e.key === 'Enter') ok(); };
  const sh = sheet({ title: '¿Olvidaste tu PIN?', guard: true, body: h('div.form', h('p.muted', 'Confirma la contraseña de tu cuenta y crea un PIN nuevo. Tus datos no cambian. Necesitas conexión.'), field('Contraseña de tu cuenta', a)), foot: [h('button.btn', { type: 'button', onclick: () => sh.close() }, 'Cancelar'), h('button.btn.primary', { type: 'button', onclick: ok }, 'Continuar')] });
}
const pinInput = () => h('input', { type: 'password', inputmode: 'numeric', maxlength: 4, autocomplete: 'off', class: 'pin-in' });
/** Pide el PIN antes de algo delicado fuera del módulo (por ejemplo, descargar el respaldo). */
export function ask(why, fn) {
  if (!hasPin()) return safe(fn)();
  const a = pinInput(), ok = safe(async () => { const t = turn; await check(a.value).catch(e => { a.value = ''; throw e; }); if (t !== turn) return; sh.close(); await fn(); }); a.onkeydown = e => { if (e.key === 'Enter') ok(); };
  const sh = sheet({ title: 'Escribe tu PIN', guard: true, body: h('div.form', h('p.muted', why), field('PIN de Cambio físico', a)), foot: [h('button.btn', { type: 'button', onclick: () => sh.close() }, 'Cancelar'), h('button.btn.primary', { type: 'button', onclick: ok }, 'Continuar')] });
}
export function changePin() {
  const a = pinInput(), b = pinInput(), c = pinInput();
  const sh = sheet({ title: 'Cambiar el PIN', guard: true, body: h('div.form', field('PIN actual', a), field('PIN nuevo', b, 'Cuatro números'), field('Repite el PIN nuevo', c)), foot: [h('button.btn', { type: 'button', onclick: () => sh.close() }, 'Cancelar'), h('button.btn.primary', { type: 'button', onclick: safe(async () => {
    if (!/^\d{4}$/.test(b.value)) throw new Error('El PIN nuevo debe tener cuatro números.'); if (b.value !== c.value) throw new Error('El PIN nuevo no coincide en las dos casillas.');
    await check(a.value); await savePin(b.value); sh.close(); toast('PIN actualizado'); }) }, 'Guardar')] });
}
