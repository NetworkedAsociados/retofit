// Fechas como 'YYYY-MM-DD' y horas como 'HH:MM' locales ("hora de pared"): si viajas, tu rutina de las 7:00 sigue siendo a las 7:00.
const LOC = 'es-CO';
const u = s => { const [y, m, d] = s.split('-').map(Number); return new Date(Date.UTC(y, m - 1, d)); };
const f = d => d.toISOString().slice(0, 10);
export const isDate = s => typeof s === 'string' && /^\d{4}-\d\d-\d\d$/.test(s) && !isNaN(u(s)) && f(u(s)) === s;
export const isTime = s => typeof s === 'string' && /^([01]\d|2[0-3]):[0-5]\d$/.test(s);
export const addDays = (s, n) => { const d = u(s); d.setUTCDate(d.getUTCDate() + n); return f(d); };
export const addMonths = (s, n) => { const d = u(s), day = d.getUTCDate(); d.setUTCDate(1); d.setUTCMonth(d.getUTCMonth() + n); d.setUTCDate(Math.min(day, daysInMonth(f(d)))); return f(d); };
export const diffDays = (a, b) => Math.round((u(b) - u(a)) / 864e5); // b - a
export const dow = s => u(s).getUTCDay() || 7; // 1 = lunes … 7 = domingo
export const weekStart = s => addDays(s, 1 - dow(s));
export const weekEnd = s => addDays(weekStart(s), 6);
export const monthStart = s => s.slice(0, 7) + '-01';
export const daysInMonth = s => { const [y, m] = s.split('-').map(Number); return new Date(Date.UTC(y, m, 0)).getUTCDate(); };
export const monthEnd = s => s.slice(0, 8) + String(daysInMonth(s)).padStart(2, '0');
export const range = (a, b) => { const out = []; for (let d = a; d <= b && out.length < 4000; d = addDays(d, 1)) out.push(d); return out; };
export const toMin = t => t ? +t.slice(0, 2) * 60 + +t.slice(3, 5) : 0;
export const toTime = m => { m = Math.max(0, Math.min(1439, Math.round(m))); return `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`; };
const cache = {};
const intl = (k, o) => cache[k] ||= new Intl.DateTimeFormat(LOC, { timeZone: 'UTC', ...o });
export const fmt = {
  long: s => intl('l', { weekday: 'long', day: 'numeric', month: 'long' }).format(u(s)).replace(',', ''),
  day: s => intl('d', { weekday: 'short', day: 'numeric', month: 'short' }).format(u(s)).replace(/[.,]/g, '').replace(' de ', ' '),
  short: s => intl('s', { day: 'numeric', month: 'short' }).format(u(s)).replace(/\./g, '').replace(' de ', ' '),
  full: s => intl('f', { day: 'numeric', month: 'long', year: 'numeric' }).format(u(s)),
  month: s => intl('m', { month: 'long', year: 'numeric' }).format(u(s)),
  monthName: s => intl('mn', { month: 'long' }).format(u(s)),
  time: t => { if (!t) return ''; const h = +t.slice(0, 2); return `${h % 12 || 12}:${t.slice(3)} ${h < 12 ? 'a. m.' : 'p. m.'}`; },
  dur: m => { m = Math.round(m || 0); const h = Math.floor(m / 60), r = m % 60; return h ? (r ? `${h} h ${r} min` : `${h} h`) : `${r} min`; },
  rel(s, today) {
    const n = diffDays(today, s);
    return n === 0 ? 'hoy' : n === 1 ? 'mañana' : n === -1 ? 'ayer' : n > 1 && n < 7 ? fmt.day(s) : n < 0 && n > -14 ? `hace ${-n} días` : s.slice(0, 4) === today.slice(0, 4) ? fmt.short(s) : fmt.full(s);
  }
};
export const DAYS = ['Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado', 'Domingo'];
export const D1 = ['L', 'M', 'X', 'J', 'V', 'S', 'D'];
/** Momento actual en la zona horaria del usuario ('auto' = la del dispositivo). */
export function now(tz, at = new Date()) {
  const o = { year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' };
  if (tz && tz !== 'auto') o.timeZone = tz;
  let p; try { p = new Intl.DateTimeFormat('en-CA', o).formatToParts(at); } catch { delete o.timeZone; p = new Intl.DateTimeFormat('en-CA', o).formatToParts(at); }
  const g = Object.fromEntries(p.map(x => [x.type, x.value]));
  const time = `${g.hour}:${g.minute}`;
  return { date: `${g.year}-${g.month}-${g.day}`, time, min: toMin(time) };
}
