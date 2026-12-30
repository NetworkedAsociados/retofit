// Almacén offline-first: todo se guarda primero en IndexedDB (instantáneo, funciona sin red) y una cola lo sincroniza con el servidor.
import { TYPES, DEFAULTS, validatePatch } from './domain/schema.js';
import * as api from './api.js';

const REQ = { task: ['title'], area: ['name'], goal: ['name'], project: ['name'], habit: ['name', 'start'], inbox: ['text'], budget: ['category', 'amount'], bill: ['name', 'due', 'amount'], debt: ['name', 'total'], tx: ['amount', 'date'], measure: ['goalId', 'date', 'delta'], reto: ['name', 'days', 'start'], medida: ['date'], foto: ['kind', 'angle', 'date', 'file'] };
// Qué tipos de dato conoce esta versión. Si aparecen tipos nuevos, se vuelve a pedir todo al servidor: la versión anterior los ignoraba al recibirlos.
const KNOWN = Object.keys(TYPES).sort().join(',');
const listeners = new Set();
let idb, user, maps = {}, since = 0, pending = 0, held = 0, syncing = false, timer, backoff = 2000, chan, lastTs = 0;
export const db = { v: 0, idx: (type, id) => maps[type]?.get(id) };
export const state = { online: navigator.onLine, status: 'idle', ready: false, firstSync: false, error: null };
const emit = () => { db.v++; for (const fn of listeners) fn(); };
export const subscribe = fn => { listeners.add(fn); return () => listeners.delete(fn); };
export const uid = () => crypto.randomUUID ? crypto.randomUUID() : [...crypto.getRandomValues(new Uint8Array(16))].map(b => b.toString(16).padStart(2, '0')).join('');
const fresh = (type, id, data) => ({ ...structuredClone(DEFAULTS[type] || {}), ...data, id });
const p = r => new Promise((ok, no) => { r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error); });
const done = t => new Promise((ok, no) => { t.oncomplete = ok; t.onerror = t.onabort = () => no(t.error || new Error('No se pudo guardar en este dispositivo.')); });

function setMem(type, id, data, deleted) {
  const m = maps[type]; if (!m) return; const old = m.get(id);
  if (deleted) { if (old) { m.delete(id); db[type].splice(db[type].indexOf(old), 1); } return; }
  const rec = fresh(type, id, data);
  if (old) db[type][db[type].indexOf(old)] = rec; else db[type].push(rec);
  m.set(id, rec);
}
async function load() {
  for (const t in TYPES) { db[t] = []; maps[t] = new Map(); }
  const tx = idb.transaction(['rec', 'out', 'meta'], 'readwrite'), mt = tx.objectStore('meta');
  let [recs, queue, meta, known] = await Promise.all([p(tx.objectStore('rec').getAll()), p(tx.objectStore('out').getAll()), p(mt.get('since')), p(mt.get('known'))]);
  if (known !== KNOWN) { mt.put(0, 'since'); mt.put(KNOWN, 'known'); meta = 0; }
  for (const r of recs) if (!r.del && TYPES[r.type]) setMem(r.type, r.id, r.data);
  pending = queue.length; held = queue.filter(o => o.held).length; since = meta || 0;
}
export async function open(u) {
  user = u;
  idb = await new Promise((ok, no) => { const r = indexedDB.open(`cenit-${u.id}`, 1); r.onupgradeneeded = () => { const d = r.result; d.createObjectStore('rec', { keyPath: ['type', 'id'] }); d.createObjectStore('out', { autoIncrement: true }); d.createObjectStore('meta'); }; r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error); });
  await load(); state.ready = true; state.firstSync = since > 0;
  navigator.storage?.persist?.().catch(() => {});
  try { chan = new BroadcastChannel(`cenit-${u.id}`); chan.onmessage = async () => { await load(); emit(); }; } catch {}
  addEventListener('online', () => { state.online = true; sync(); }); addEventListener('offline', () => { state.online = false; state.status = 'offline'; emit(); });
  document.addEventListener('visibilitychange', () => { if (!document.hidden) sync(); });
  setInterval(() => sync(), 60000);
  emit(); sync();
}
/** Escribe un cambio: memoria → IndexedDB (registro + cola) → servidor en segundo plano. */
function write(type, id, patch, del) {
  const cur = maps[type].get(id), ts = lastTs = Math.max(Date.now(), lastTs + 1);
  const data = del === true ? cur : { ...(cur || {}), ...patch };
  const stored = { ...data }; delete stored.id;
  setMem(type, id, stored, del === true);
  const tx = idb.transaction(['rec', 'out'], 'readwrite');
  tx.objectStore('rec').put({ type, id, data: stored, del: del === true });
  tx.objectStore('out').add({ type, id, patch, ts, ...(del === undefined ? {} : { del }) });
  pending++; done(tx).then(() => { chan?.postMessage(1); schedule(); }).catch(e => { state.error = 'No se pudo guardar en este dispositivo. Revisa el espacio disponible.'; emit(); console.error(e); });
  emit();
}
function check(type, patch, creating) {
  if (!TYPES[type]) throw new Error('Tipo de dato desconocido.');
  const { value, errors } = validatePatch(type, patch);
  if (creating) for (const k of REQ[type] || []) if (value[k] === undefined || value[k] === null || value[k] === '') { if (!errors.some(e => e.toLowerCase().startsWith(k) )) errors.push(`${{ title: 'El nombre', name: 'El nombre', text: 'El texto', amount: 'El valor', total: 'El valor', date: 'La fecha', due: 'La fecha', start: 'La fecha de inicio', category: 'La categoría' }[k] || k} es obligatorio`); }
  if (errors.length) throw new Error(errors[0].replace(/^(\w+): es obligatorio$/, '$1 es obligatorio') + '.');
  return value;
}
export function create(type, data, id = uid()) { const v = check(type, { ...data, createdAt: new Date().toISOString() }, true); write(type, id, v); return maps[type].get(id); }
/** Crea o actualiza (ids deterministas: día, registro de hábito, ocurrencia…) */
export function put(type, id, patch) { const cur = maps[type]?.get(id); const v = check(type, cur ? patch : { ...patch, createdAt: new Date().toISOString() }, !cur); if (!Object.keys(v).length) return cur; write(type, id, v); return maps[type].get(id); }
/** ¿Existió y se eliminó? (para no revivirlo al repetir una importación) */
export const wasRemoved = async (type, id) => !!(await p(idb.transaction('rec').objectStore('rec').get([type, id])))?.del;
export function remove(type, id) { if (maps[type]?.get(id)) write(type, id, {}, true); }
/** Recupera lo eliminado. Envía el contenido completo: el servidor pudo haberlo vaciado para liberar espacio. */
export async function restore(type, id) { const r = await p(idb.transaction('rec').objectStore('rec').get([type, id])); if (r) { setMem(type, id, r.data); write(type, id, r.data, false); } }
export const settings = () => maps.settings?.get('me') || fresh('settings', 'me', {});
export const setSettings = patch => put('settings', 'me', patch);
export const info = () => ({ ...state, pending, held, user });

function schedule(ms = 600) { clearTimeout(timer); timer = setTimeout(sync, ms); }
export async function sync() {
  if (syncing || !idb || !user) return; if (!navigator.onLine) { state.status = 'offline'; return; }
  syncing = true; state.status = 'syncing';
  try {
    for (let more = true; more;) {
      const tx = idb.transaction('out'), st = tx.objectStore('out');
      const [keys, ops] = await Promise.all([p(st.getAllKeys(null, 300)), p(st.getAll(null, 300))]);
      const res = await api.sync({ since, ops });
      // Cuenta sin espacio: lo rechazado NO se pierde. Vuelve al final de la cola (marcado) y se reintenta más tarde.
      const key = o => `${o.type}/${o.id}`, full = new Set((res.rejected || []).filter(r => r.code === 'quota').map(key));
      const w = idb.transaction(['rec', 'out', 'meta'], 'readwrite'), rec = w.objectStore('rec'), out = w.objectStore('out');
      for (const k of keys) out.delete(k);
      // si después se eliminó, no hay nada que guardar: se olvidan sus cambios anteriores
      const gone = new Map(ops.filter(o => o.del === true && full.has(key(o))).map(o => [key(o), o.ts])), drop = o => o.ts <= (gone.get(key(o)) ?? -1);
      if (gone.size) { const ks = await p(out.getAllKeys()), vs = await p(out.getAll()); ks.forEach((k, i) => { if (drop(vs[i])) out.delete(k); }); }
      for (const o of ops) if (full.has(key(o)) && !drop(o)) out.add({ ...o, held: true });
      const kept = new Set((await p(out.getAll())).filter(o => o.held).map(key)); // la copia de este dispositivo es la completa
      const changes = res.changes.filter(c => TYPES[c.type] && !kept.has(key(c)));
      for (const c of changes) { if (c.deleted) { const old = await p(rec.get([c.type, c.id])); rec.put({ type: c.type, id: c.id, data: old?.data || {}, del: true }); } else rec.put({ type: c.type, id: c.id, data: c.data, del: false }); }
      w.objectStore('meta').put(res.rev, 'since'); await done(w);
      for (const c of changes) setMem(c.type, c.id, c.data, c.deleted);
      const rest = (await p(idb.transaction('out').objectStore('out').getAll())).sort((x, y) => x.ts - y.ts); // lo editado mientras se sincronizaba va encima
      for (const o of rest) { if (o.del === true) setMem(o.type, o.id, null, true); else { const cur = maps[o.type].get(o.id); if (cur || o.del === false) { const d = { ...(cur || {}), ...o.patch }; delete d.id; setMem(o.type, o.id, d); } } }
      since = res.rev; pending = rest.length; held = rest.filter(o => o.held).length; more = res.more || (keys.length === 300 && !full.size);
      if (res.rejected?.length > full.size) console.warn('Cambios rechazados por el servidor', res.rejected);
      if (res.changes.length) { emit(); chan?.postMessage(1); }
    }
    state.status = 'ok'; state.firstSync = true; state.error = null; backoff = 2000; emit();
    if (pending > held) schedule(); // lo retenido por falta de espacio se reintenta con el ciclo de cada minuto
  } catch (e) {
    if (e.status === 401) { state.status = 'auth'; emit(); }
    else { state.status = navigator.onLine ? 'retry' : 'offline'; emit(); backoff = Math.min(backoff * 2, 120000); schedule(backoff); }
  } finally { syncing = false; }
}
/** Borra los datos locales de este dispositivo (al cerrar sesión). */
export async function wipeLocal() { clearTimeout(timer); chan?.close(); idb?.close(); const id = user?.id; idb = user = null; if (id) await new Promise(r => { const q = indexedDB.deleteDatabase(`cenit-${id}`); q.onsuccess = q.onerror = q.onblocked = r; }); }
export const snapshot = () => Object.fromEntries(Object.keys(TYPES).map(t => [t, db[t].map(r => ({ ...r }))]));
for (const t in TYPES) { db[t] = []; maps[t] = new Map(); }
