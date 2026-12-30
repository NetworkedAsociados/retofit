// Copia a Cénit lo que la persona tiene en RETOFIT. Solo lee allá, solo sus filas, y se puede repetir sin duplicar.
import { h, icon, sheet, safe, toast } from '../ui.js';
import * as store from '../store.js';
import { db } from '../store.js';
import * as api from '../api.js';
import * as A from '../actions.js';
import { fromRetofit, same, mealKeys } from '../domain/fisico.js';
import { fmt } from '../domain/dates.js';

export const canBring = api.mode === 'supabase';
async function all(table, select = '*', extra = '') { const out = []; for (let n = 0; n < 50; n++) { const l = await api.retofit(table, select, `${extra}&order=id&limit=500&offset=${n * 500}`); out.push(...l); if (l.length < 500) break; } return out; }
async function readAll() {
  const [retos, dias, medidas, rutinas, alimentacion, fotos, habitos_plan] = await Promise.all([all('retos', '*', '&activo=eq.true'), all('dias'), all('medidas'), all('rutinas'), all('alimentacion'), all('fotos', 'id,slot,angulo,fecha'), api.retofit('habitos_plan')]);
  return fromRetofit({ retos, dias, medidas, rutinas, alimentacion, fotos, habitos_plan });
}
const ROWS = [['reto', 'Reto activo'], ['habits', 'Hábitos'], ['fday', 'Días registrados'], ['medida', 'Tomas de medidas'], ['frut', 'Rutinas'], ['fcom', 'Planes de comida'], ['foto', 'Fotos']];
const size = (d, k) => k === 'reto' ? (d.reto ? 1 : 0) : d[k].length;
function toBlob(data) {
  const m = /^data:image\/[\w.+-]+;base64,([\s\S]+)$/.exec(String(data || '')); if (!m) throw new Error('Una foto de RETOFIT tiene un formato que no reconozco.');
  return new Blob([Uint8Array.from(atob(m[1].replace(/\s/g, '')), c => c.charCodeAt(0))], { type: 'image/jpeg' });
}
/** Copia y devuelve, por tipo, cuántos quedaron en Cénit, cuántos se copiaron ahora y cuántos se dejaron como estaban. */
async function copy(d, say) {
  const R = Object.fromEntries(ROWS.map(([k]) => [k, { found: size(d, k), copied: 0, had: 0, kept: 0 }]));
  if (d.reto) { if (db.idx('reto', 'actual')) R.reto.had++; else { store.put('reto', 'actual', d.reto); R.reto.copied++; } }
  for (const x of d.habits) {
    const was = db.habit.find(y => same(y.name, x.name) && !y.archived) || db.habit.find(y => same(y.name, x.name));
    if (was?.reto || was?.archived) R.habits.had++; else { if (was) store.put('habit', was.id, { reto: 'link', ...(was.detail ? {} : { detail: x.detail }) }); else store.create('habit', { ...x, start: A.today(), reto: 'own' }); R.habits.copied++; }
  }
  for (const [id, x] of d.fday) if (db.idx('fday', id)) R.fday[db.idx('fday', id).imp ? 'had' : 'kept']++; else { store.put('fday', id, x); R.fday.copied++; }
  const full = { frut: x => x.items.length > 0, fcom: x => mealKeys(x).length > 0 || !!x.notas.trim() };
  for (const k of ['frut', 'fcom']) for (const [id, x] of d[k]) { // un día que ya tiene plan en Cénit no se reemplaza
    const cur = db.idx(k, id); if (cur && full[k](cur)) R[k][Object.keys(x).every(f => JSON.stringify(cur[f]) === JSON.stringify(x[f])) ? 'had' : 'kept']++; else { store.put(k, id, x); R[k].copied++; }
  }
  for (const [id, x] of d.medida) if (db.idx('medida', id)) R.medida.had++; else if (await store.wasRemoved('medida', id)) R.medida.kept++; else { store.put('medida', id, x); R.medida.copied++; }
  let n = 0;
  for (const [id, x, rid] of d.foto) {
    say(`Copiando la foto ${++n} de ${d.foto.length}…`);
    if (db.idx('foto', id)) { R.foto.had++; continue; } if (await store.wasRemoved('foto', id)) { R.foto.kept++; continue; }
    const [row] = await api.retofit('fotos', 'datos', `&id=eq.${rid}`), blob = toBlob(row?.datos), file = await api.upload(Object.assign(blob, { name: `${x.angle}.jpg` }));
    const back = await api.fileBlob(file).catch(() => null); if (back?.size !== blob.size) { await api.removeFile(file.id).catch(() => {}); throw new Error('Una foto no llegó completa. Vuelve a intentarlo: lo ya copiado no se repite.'); } // se comprueba lo guardado, no solo que se envió
    store.put('foto', id, { ...x, file }); R.foto.copied++;
  }
  A.planChanged(); return R;
}
export async function bringSheet() {
  if (!navigator.onLine) throw new Error('Necesitas conexión para traer tus datos.');
  const body = h('div.form', h('p.muted', 'Buscando tus datos en RETOFIT…')), foot = h('div.row', { style: 'width:100%;justify-content:flex-end' }), sh = sheet({ title: 'Traer mis datos de RETOFIT', guard: true, body, foot });
  const close = text => h('button.btn', { type: 'button', onclick: () => sh.close() }, text); foot.replaceChildren(close('Cancelar'));
  const table = (cols, rows) => h('table.tbl', h('thead', h('tr', h('th', 'Dato'), cols.map(c => h('th.n', c)))), h('tbody', rows));
  const wrong = e => { console.error(e); body.replaceChildren(h('p', e.message), h('p.small.muted', 'Tus datos de RETOFIT siguen intactos.')); foot.replaceChildren(close('Cerrar'), h('button.btn.primary', { type: 'button', onclick: () => { sh.close(); safe(bringSheet)(); } }, 'Reintentar')); };
  let d; try { d = await readAll(); } catch (e) { return wrong(e); }
  if (!ROWS.some(([k]) => size(d, k))) { body.replaceChildren(h('p', 'Tu cuenta no tiene datos en RETOFIT.')); foot.replaceChildren(close('Cerrar')); return; }
  body.replaceChildren(h('p.muted', 'Esto es lo que encontré en tu cuenta. Se copia a Cénit; en RETOFIT no se borra ni se cambia nada.'), table(['En RETOFIT'], ROWS.map(([k, n]) => h('tr', h('td', n), h('td.n', size(d, k))))), h('p.tiny', icon('info', 13), ' Si un día ya tiene rutina, comida o registro en Cénit, se conserva el de Cénit. Las calificaciones y los comentarios del entrenador no se traen.'));
  const run = async e => {
    e.currentTarget.disabled = true; const say = h('p', { role: 'status' }, 'Copiando…'); body.replaceChildren(say); foot.replaceChildren();
    try {
      const R = await copy(d, t => { say.textContent = t; }); store.setSettings({ retofit: A.today() }); await store.sync();
      const kept = ROWS.filter(([k]) => R[k].kept), left = store.info().pending;
      body.replaceChildren(h('p', h('b', 'Listo. '), 'Compara las cantidades:'), table(['En RETOFIT', 'En Cénit'], ROWS.map(([k, n]) => h('tr', h('td', n), h('td.n', R[k].found), h('td.n', h('span.' + (R[k].copied + R[k].had === R[k].found ? 'bien' : 'neu'), R[k].copied + R[k].had))))),
        ...(kept.length ? [h('p.small', `No se tocaron: ${kept.map(([k, n]) => `${n.toLowerCase()} (${R[k].kept})`).join(', ')}. En Cénit ya tenías otra cosa ahí o lo habías eliminado.`)] : []), h('p.small.muted', left ? 'Falta terminar de sincronizar. Deja Cénit abierto un momento.' : `Guardado en tu cuenta el ${fmt.full(A.today())}. RETOFIT sigue igual.`));
      foot.replaceChildren(h('button.btn.primary', { type: 'button', onclick: () => sh.close() }, 'Entendido')); if (!sh.isConnected) toast('Tus datos de RETOFIT ya están en Cénit');
    } catch (e) { wrong(e); }
  };
  foot.replaceChildren(close('Cancelar'), h('button.btn.primary', { type: 'button', onclick: run }, 'Traer a Cénit'));
}
