// Entrada rápida en español: "Llamar a Ana mañana 3pm 30min #trabajo !!" → actividad completa.
import { addDays, dow, daysInMonth, toTime, isDate } from './dates.js';
const MES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
const DIA = ['lunes', 'martes', 'mi[eé]rcoles', 'jueves', 'viernes', 's[aá]bado', 'domingo'];
const norm = s => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
const p2 = n => String(n).padStart(2, '0');
export function parseQuick(input, today, areas = []) {
  let s = ` ${input.trim()} `; const out = {};
  const take = (re, fn) => { const m = s.match(re); if (m && fn(m) !== false) s = s.replace(m[0], ' '); };
  take(/(?:^|\s)#([\p{L}\d_-]+)/u, m => { const q = norm(m[1]).replace(/[_-]/g, ' '), a = areas.find(a => norm(a.name).startsWith(q)) || areas.find(a => norm(a.name).includes(q)); if (!a) return false; out.areaId = a.id; });
  take(/\s(!{1,3})(?=\s)/, m => { out.importance = m[1].length + 1; });
  take(/\s(?:cada|todos los) d[ií]as?(?=\s)/i, () => { out.repeat = { f: 'day', every: 1, days: [], until: null }; out.date = today; });
  take(/\s(?:cada|todas las|todos los) (semanas?|mes(?:es)?|años?)(?=\s)/i, m => { out.repeat = { f: /^s/i.test(m[1]) ? 'week' : /^m/i.test(m[1]) ? 'month' : 'year', every: 1, days: [], until: null }; out.date ||= today; });
  DIA.forEach((d, i) => take(new RegExp(`\\s(?:cada|todos los) ${d}s?(?=\\s)`, 'i'), () => { out.repeat = { f: 'week', every: 1, days: [i + 1], until: null }; out.date = addDays(today, (i + 1 - dow(today) + 7) % 7); }));
  take(/\s(?:por|en|de) la (mañana|tarde|noche)(?=\s)/i, m => { out.part = m[1].toLowerCase(); });
  const h12 = (h, ap) => ap ? (/^p/i.test(ap) ? h % 12 + 12 : h % 12) : h;
  take(/\s(?:a las? )?(\d{1,2})(?::(\d\d))?\s?([ap])\.?\s?m\.?(?=\s)/i, m => { if (+m[1] > 12 || +(m[2] || 0) > 59) return false; out.time = toTime(h12(+m[1], m[3]) * 60 + +(m[2] || 0)); });
  if (!out.time) take(/\s(?:a las? )?([01]?\d|2[0-3]):([0-5]\d)(?=\s)/i, m => { out.time = toTime(+m[1] * 60 + +m[2]); });
  if (!out.time) take(/\sa las? (\d{1,2})(?=\s)/i, m => { let h = +m[1]; if (h > 23) return false; if (h < 7 && out.part !== 'mañana') h += 12; else if (h < 12 && (out.part === 'tarde' || out.part === 'noche')) h += 12; out.time = p2(h % 24) + ':00'; });
  if (!out.time && out.part) out.time = { mañana: '09:00', tarde: '15:00', noche: '19:00' }[out.part];
  delete out.part;
  take(/\s(?:por |durante )?(\d+(?:[.,]\d+)?)\s?h(?:oras?|rs?)?(?:\s?(\d{1,2})(?:\s?min\w*)?)?(?=\s)/i, m => { const v = Math.round(+m[1].replace(',', '.') * 60 + +(m[2] || 0)); if (v < 1 || v > 1440) return false; out.duration = v; });
  if (!out.duration) take(/\s(?:por |durante )?(\d{1,3})\s?min(?:utos?)?\.?(?=\s)/i, m => { if (+m[1] < 1) return false; out.duration = +m[1]; });
  if (!out.date) take(/\spasado mañana(?=\s)/i, () => { out.date = addDays(today, 2); });
  if (!out.date) take(/\smañana(?=\s)/i, () => { out.date = addDays(today, 1); });
  if (!out.date) take(/\shoy(?=\s)/i, () => { out.date = today; });
  if (!out.date) take(/\sen (\d{1,2}) d[ií]as(?=\s)/i, m => { out.date = addDays(today, +m[1]); });
  const future = (d, m, y) => { const mk = Y => `${Y}-${p2(m)}-${p2(d)}`; let r = mk(y || today.slice(0, 4)); if (!y && r < today) r = mk(+today.slice(0, 4) + 1); return isDate(r) ? r : null; };
  if (!out.date) take(new RegExp(`\\s(?:el )?(\\d{1,2}) de (${MES.join('|')})(?: de (\\d{4}))?(?=\\s)`, 'i'), m => { const r = future(+m[1], MES.indexOf(m[2].toLowerCase()) + 1, m[3]); if (!r) return false; out.date = r; });
  if (!out.date) take(/\s(?:el )?(\d{1,2})\/(\d{1,2})(?:\/(\d{4}))?(?=\s)/i, m => { const r = future(+m[1], +m[2], m[3]); if (!r) return false; out.date = r; });
  if (!out.date) DIA.forEach((d, i) => { if (!out.date) take(new RegExp(`\\s(?:el |este |pr[oó]ximo )?${d}(?=\\s)`, 'i'), () => { out.date = addDays(today, (i + 1 - dow(today) + 7) % 7 || 7); }); });
  if (!out.date) take(/\sel (?:d[ií]a )?(\d{1,2})(?=\s)/i, m => { const n = +m[1]; if (n < 1 || n > daysInMonth(today)) return false; let r = today.slice(0, 8) + p2(n); if (r < today) { const nx = addDays(today.slice(0, 8) + p2(daysInMonth(today)), 1); if (n > daysInMonth(nx)) return false; r = nx.slice(0, 8) + p2(n); } out.date = r; });
  if (out.time && !out.date) out.date = today;
  const title = s.replace(/\s+/g, ' ').trim();
  out.title = title ? title[0].toUpperCase() + title.slice(1) : input.trim();
  return out;
}
