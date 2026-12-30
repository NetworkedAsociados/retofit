// Cambio físico: cálculos puros (sin pantalla ni red). Los hábitos del reto son hábitos normales de Cénit con la marca `reto`.
import { addDays, diffDays, dow, isDate, monthEnd, monthStart, range } from './dates.js';
import { active, doneOn, isScheduled, logOf } from './habits.js';
import { DEFAULTS, FIELDS, MEALS } from './schema.js';

export { FIELDS, MEALS };
export const MEAL_NAMES = Object.fromEntries(MEALS);
export const ANGLES = [['frente', 'Frente', 'de frente'], ['espalda', 'Espalda', 'de espaldas'], ['perfil', 'Perfil', 'de perfil']];
const by = (db, type, id) => db.idx ? db.idx(type, id) : db[type].find(x => x.id === id);
/** Base en memoria con los registros de otra persona, para que el entrenador use los mismos cálculos. */
export function dbOf(records) {
  const out = {}, maps = {}; for (const t of ['reto', 'frut', 'fcom', 'fday', 'habit', 'hlog', 'medida', 'foto']) { out[t] = []; maps[t] = new Map(); }
  for (const r of records) if (out[r.type]) { const x = { ...structuredClone(DEFAULTS[r.type] || {}), ...r.data, id: r.id }; out[r.type].push(x); maps[r.type].set(r.id, x); }
  out.idx = (t, id) => maps[t]?.get(id); return out;
}
const clean = s => String(s || '').trim();
export const same = (a, b) => clean(a).toLocaleLowerCase('es') === clean(b).toLocaleLowerCase('es');
export const tone = p => p >= 80 ? 'v' : p >= 50 ? 'n' : 'r';

// ── Plan vigente (el que está escrito ahora)
export const challenge = db => by(db, 'reto', 'actual') || null;
export const routineOf = (db, n) => by(db, 'frut', String(n)) || { dow: n, title: '', items: [] };
export const mealsOf = (db, n) => by(db, 'fcom', String(n)) || { dow: n };
export const mealKeys = m => MEALS.map(([k]) => k).filter(k => clean(m[k]));
/** Hábitos del reto que tocan ese día (sin los archivados ni los marcados como descanso). */
export const habitsOf = (db, d) => active(db).filter(h => h.reto && isScheduled(h, d) && !logOf(db, h, d)?.rest).sort((a, b) => a.order - b.order || (String(a.createdAt) < String(b.createdAt) ? -1 : 1));
// Un hábito de «n veces por semana» solo entra en la cuenta los días que se cumple: los demás no son una falta.
const counted = (db, d) => habitsOf(db, d).filter(h => h.freq !== 'weekly' || doneOn(db, h, d));
/** Copia del plan que se guarda con el día, para que cambiarlo mañana no altere lo de hoy. `t` es la meta de los hábitos con cantidad. */
export const snapshot = (db, d) => ({ hab: counted(db, d).slice(0, 100).map(h => ({ id: h.id, n: h.name, ...(h.kind === 'quant' ? { t: h.target } : {}) })), ej: [...routineOf(db, dow(d)).items], com: mealKeys(mealsOf(db, dow(d))) });

/** ¿Dicen lo mismo dos copias del plan? El servidor puede devolver los campos en otro orden. */
export const samePlan = (a, b) => { const k = p => JSON.stringify([(p?.hab || []).map(x => [x.id || null, x.n, x.t || null]), p?.ej || [], p?.com || []]); return k(a) === k(b); };

// ── Un día
const cap = x => Math.max(0, Math.min(1, x));
/** Promedio de las partes que existen, cada una topada: nunca pasa de 100. Sin partes, null. */
export function average(parts) { const l = parts.filter(p => p[1] > 0).map(([a, b]) => cap(a / b)); return l.length ? Math.round(cap(l.reduce((a, b) => a + b, 0) / l.length) * 100) : null; }
const registered = r => !!r && (r.imp || r.saved || !!clean(r.res) || r.ej.length > 0 || r.com.length > 0 || (r.plan?.hab || []).some(x => x.ok));
/** Todo lo de un día. Hoy usa el plan vigente; los días pasados, el plan que se guardó con ellos. */
export function dayInfo(db, d, today) {
  const rec = by(db, 'fday', d) || null, past = d < today;
  if (past && !rec) return null;
  if (past && rec.imp) return { date: d, reg: true, pct: rec.pct, hab: (rec.plan?.hab || []).map(x => ({ ...x, ok: !!x.ok })), ej: rec.ej, com: rec.com, res: rec.res, parts: null };
  const plan = past ? rec.plan || { hab: [], ej: [], com: [] } : snapshot(db, d), marks = rec || { ej: [], com: [] };
  const hab = plan.hab.filter(x => !x.id || !logOf(db, x, d)?.rest).map(x => ({ ...x, ok: x.id ? doneOn(db, { id: x.id, start: d, kind: x.t ? 'quant' : 'binary', target: x.t || 1, freq: 'days', days: [] }, d) : !!x.ok }));
  const ej = plan.ej.filter(x => marks.ej.includes(x)), com = plan.com.filter(k => marks.com.includes(k)); // solo cuenta lo que está en el plan de ese día
  const parts = { hab: [hab.filter(x => x.ok).length, hab.length], ej: [ej.length, plan.ej.length], com: [com.length, plan.com.length] };
  const reg = registered(rec) || (!!rec || !past) && hab.some(x => x.ok);
  return { date: d, reg, pct: average(Object.values(parts)), hab, ej, com, res: rec?.res || '', parts, plan };
}
const pctOn = (db, d, today) => { const i = dayInfo(db, d, today); return i?.reg ? i.pct : null; };
/** Días seguidos con 80 % o más. Hoy suma si ya llegó, pero no la rompe mientras no termine. */
export function streak(db, today) { let n = 0, d = pctOn(db, today, today) >= 80 ? today : addDays(today, -1); while (n < 4000 && (pctOn(db, d, today) ?? -1) >= 80) { n++; d = addDays(d, -1); } return n; }
export function month(db, anchor, today) {
  const a = monthStart(anchor), days = range(a, monthEnd(a)).map(d => { const i = d > today ? null : dayInfo(db, d, today); return { date: d, pct: i?.reg ? i.pct : null, reg: !!i?.reg }; });
  const reg = days.filter(x => x.reg), p = reg.map(x => x.pct).filter(x => x !== null);
  return { days, reg: reg.length, avg: p.length ? Math.round(p.reduce((x, y) => x + y, 0) / p.length) : null, green: p.filter(x => x >= 80).length };
}
/** Día X de Y. Antes de arrancar es 0; al terminar se queda en el último. */
export function challengeDay(r, today) {
  const n = diffDays(r.start, today) + 1, last = addDays(r.start, r.days - 1);
  return { n: Math.max(0, Math.min(r.days, n)), future: n < 1, over: n > r.days, wait: Math.max(0, 1 - n), left: n < 1 ? r.days : Math.max(0, r.days - n), last };
}

// ── Medidas
const DIR = { peso: 'down', abAlto: 'down', abBajo: 'down', brazo: 'up', pierna: 'up', pantorrilla: 'up', gluteos: null };
export const takes = db => [...db.medida].sort((a, b) => a.date < b.date ? -1 : a.date > b.date ? 1 : String(a.createdAt) < String(b.createdAt) ? -1 : 1);
/** Primera y última vez que se tomó cada medida, y si el cambio va en la dirección buena. */
export function change(list, k) {
  const l = list.filter(x => typeof x[k] === 'number'), a = l[0]?.[k] ?? null, b = l.at(-1)?.[k] ?? null;
  if (l.length < 2) return { a, b, d: null, tone: null };
  const d = Math.round((b - a) * 10) / 10; return { a, b, d, tone: !d || !DIR[k] ? 'neu' : (DIR[k] === 'down') === d < 0 ? 'bien' : 'mal' };
}
/** Lee una medida escrita a mano: admite coma o punto. */
export function readMeasure(text, name) { const t = clean(text).replace(',', '.'); if (!t) return null; const v = Number(t); if (!(v > 0 && v < 500)) throw new Error(`Revisa «${name}»: escribe un número entre 1 y 499.`); return Math.round(v * 10) / 10; }

// ── Fotos
const older = (a, b) => a.date < b.date ? -1 : a.date > b.date ? 1 : String(a.createdAt) < String(b.createdAt) ? -1 : 1;
export const before = (db, angle) => db.foto.filter(f => f.angle === angle && f.kind === 'antes').sort(older)[0] || null;
export const progress = (db, angle) => { const b = before(db, angle); return db.foto.filter(f => f.angle === angle && f !== b).sort(older); };

// ── Traspaso desde RETOFIT: convierte sus filas en registros de Cénit. No decide qué se guarda: eso lo hace la pantalla.
const texts = (v, max) => [...new Set((Array.isArray(v) ? v : []).map(x => clean(typeof x === 'object' && x ? x.n ?? x.nombre : x).slice(0, max)).filter(Boolean))].slice(0, 100);
const n1 = v => v === null || v === undefined || v === '' || !(Number(v) > 0 && Number(v) < 500) ? null : Math.round(Number(v) * 10) / 10;
const MK = { media_manana: 'media' }, day = v => String(v || '').slice(0, 10);
export function fromRetofit(rows) {
  const out = { reto: null, habits: [], fday: [], frut: [], fcom: [], medida: [], foto: [] };
  const r = (rows.retos || []).filter(x => x.activo && isDate(day(x.inicio)))[0];
  if (r) out.reto = { name: clean(r.nombre).slice(0, 80) || 'Mi reto', days: Math.max(1, Math.min(3650, Math.round(Number(r.dias)) || 30)), start: day(r.inicio) };
  for (const x of rows.habitos_plan?.[0]?.items || []) if (clean(x?.n) && !out.habits.some(y => same(y.name, x.n))) out.habits.push({ name: clean(x.n).slice(0, 200), detail: clean(x.d).slice(0, 200) });
  for (const x of rows.dias || []) if (isDate(day(x.fecha))) out.fday.push([day(x.fecha), {
    date: day(x.fecha), imp: true, pct: Math.max(0, Math.min(100, Math.round(Number(x.cumplimiento)) || 0)), res: clean(x.resumen).slice(0, 5000), ej: texts(x.rutina_hecha, 200),
    com: texts(x.comida_hecha, 40).map(k => MK[k] || k).filter(k => MEAL_NAMES[k]), plan: { hab: (Array.isArray(x.habitos) ? x.habitos : []).filter(y => clean(y?.n)).slice(0, 100).map(y => ({ n: clean(y.n).slice(0, 200), ok: !!y.ok })), ej: [], com: [] } }]);
  for (const x of rows.rutinas || []) if (x.dia_semana >= 0 && x.dia_semana <= 6) out.frut.push([String(x.dia_semana + 1), { dow: x.dia_semana + 1, title: clean(x.titulo).slice(0, 80), items: texts(x.ejercicios, 200) }]);
  for (const x of rows.alimentacion || []) if (x.dia_semana >= 0 && x.dia_semana <= 6) out.fcom.push([String(x.dia_semana + 1), { dow: x.dia_semana + 1, desayuno: clean(x.desayuno).slice(0, 2000), media: clean(x.media_manana).slice(0, 2000), almuerzo: clean(x.almuerzo).slice(0, 2000), onces: clean(x.onces).slice(0, 2000), cena: clean(x.cena).slice(0, 2000), notas: clean(x.notas).slice(0, 2000) }]);
  for (const x of rows.medidas || []) if (isDate(day(x.fecha))) out.medida.push([`rf-${x.id}`, { date: day(x.fecha), peso: n1(x.peso), abAlto: n1(x.abdomen_alto), abBajo: n1(x.abdomen_bajo), brazo: n1(x.brazo), gluteos: n1(x.gluteos), pierna: n1(x.pierna), pantorrilla: n1(x.pantorrilla),
    note: [['Cintura', x.cintura], ['Pecho', x.pecho], ['Cadera', x.cadera]].filter(([, v]) => n1(v)).map(([n, v]) => `${n}: ${n1(v)} cm`).join(' · ') }]);
  for (const x of rows.fotos || []) if (isDate(day(x.fecha))) out.foto.push([`rf-${x.id}`, { kind: x.slot === 'antes' ? 'antes' : 'prog', angle: ANGLES.some(([k]) => k === x.angulo) ? x.angulo : 'frente', date: day(x.fecha) }, x.id]);
  return out;
}
