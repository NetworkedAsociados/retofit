// Intercambio con Google Calendar, Outlook y Apple por el estándar iCalendar (.ics)
import { toMin, toTime, addDays, isDate, isTime, dow, now } from './dates.js';
const WD = ['MO', 'TU', 'WE', 'TH', 'FR', 'SA', 'SU'];
const esc = s => String(s).replace(/([\\;,])/g, '\\$1').replace(/\r?\n/g, '\\n');
const un = s => s.replace(/\\n/gi, '\n').replace(/\\([\\;,])/g, '$1');
const enc = new TextEncoder(), dec = new TextDecoder();
const fold = l => { const b = enc.encode(l); if (b.length <= 73) return l; const out = []; let i = 0; while (i < b.length) { let e = Math.min(b.length, i + 72); while (e < b.length && (b[e] & 0xc0) === 0x80) e--; out.push(dec.decode(b.slice(i, e))); i = e; } return out.join('\r\n '); };
export function toICS(db) {
  const stamp = new Date().toISOString().replace(/[-:]|\.\d+/g, ''), L = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Cenit//ES', 'CALSCALE:GREGORIAN', 'X-WR-CALNAME:Reto Diario Net'];
  for (const t of db.task) {
    if (!t.date || t.status === 'cancelled') continue;
    const d = t.date.replace(/-/g, ''); L.push('BEGIN:VEVENT', `UID:${t.id}@cenit`, `DTSTAMP:${stamp}`);
    if (t.time) L.push(`DTSTART:${d}T${t.time.replace(':', '')}00`, `DURATION:PT${t.duration}M`); else L.push(`DTSTART;VALUE=DATE:${d}`, `DTEND;VALUE=DATE:${addDays(t.date, 1).replace(/-/g, '')}`);
    L.push(`SUMMARY:${esc(t.title)}`); if (t.desc) L.push(`DESCRIPTION:${esc(t.desc)}`);
    if (t.repeat) { const r = t.repeat; L.push(`RRULE:FREQ=${{ day: 'DAILY', week: 'WEEKLY', month: 'MONTHLY', year: 'YEARLY' }[r.f]};INTERVAL=${r.every || 1}${r.f === 'week' && r.days?.length ? ';BYDAY=' + r.days.map(x => WD[x - 1]).join(',') : ''}${r.until ? ';UNTIL=' + r.until.replace(/-/g, '') + (t.time ? 'T235959' : '') : ''}`); for (const o of db.occ) if (o.taskId === t.id && o.status === 'skipped') L.push(t.time ? `EXDATE:${o.date.replace(/-/g, '')}T${t.time.replace(':', '')}00` : `EXDATE;VALUE=DATE:${o.date.replace(/-/g, '')}`); }
    if (t.reminder !== null && t.reminder !== undefined && t.time) L.push('BEGIN:VALARM', 'ACTION:DISPLAY', `DESCRIPTION:${esc(t.title)}`, `TRIGGER:-PT${t.reminder}M`, 'END:VALARM');
    L.push('END:VEVENT');
  }
  L.push('END:VCALENDAR'); return L.map(fold).join('\r\n') + '\r\n';
}
export function fromICS(text, tz) {
  const lines = text.replace(/\r?\n[ \t]/g, '').split(/\r?\n/), out = []; let e = null, depth = 0;
  const dt = (v, p) => { const m = /^(\d{4})(\d\d)(\d\d)(?:T(\d\d)(\d\d)(\d\d)?(Z)?)?/.exec(v); if (!m) return {}; if (m[7]) { const n = now(tz, new Date(Date.UTC(m[1], m[2] - 1, m[3], m[4], m[5]))); return { date: n.date, time: n.time }; } return { date: `${m[1]}-${m[2]}-${m[3]}`, time: m[4] && !/VALUE=DATE(?!-)/.test(p) ? `${m[4]}:${m[5]}` : null }; };
  for (const l of lines) {
    if (l === 'BEGIN:VEVENT') { e = {}; depth = 0; continue; }
    if (!e) continue;
    if (l.startsWith('BEGIN:')) { depth++; continue; } if (l === 'END:VEVENT') { if (e.date && isDate(e.date) && e.title) { if (e.time && !isTime(e.time)) e.time = null; if (e.end && e.time && !e.duration) { const n = (e.end.date > e.date ? 1440 : 0) + toMin(e.end.time) - toMin(e.time); if (n > 0) e.duration = Math.min(1440, n); } delete e.end; out.push(e); } e = null; continue; }
    if (l.startsWith('END:')) { depth--; continue; } if (depth) continue;
    const i = l.indexOf(':'); if (i < 0) continue; const [k] = l.slice(0, i).split(';'), p = l.slice(0, i), v = l.slice(i + 1);
    if (k === 'SUMMARY') e.title = un(v).slice(0, 300); else if (k === 'DESCRIPTION') e.desc = un(v).slice(0, 5000); else if (k === 'UID') e.uid = v; else if (k === 'DTSTART') Object.assign(e, dt(v, p)); else if (k === 'DTEND') e.end = dt(v, p);
    else if (k === 'DURATION') { const m = /P(?:(\d+)D)?(?:T(?:(\d+)H)?(?:(\d+)M)?)?/.exec(v); if (m) e.duration = Math.min(1440, (+m[1] || 0) * 1440 + (+m[2] || 0) * 60 + (+m[3] || 0)) || undefined; }
    else if (k === 'RRULE') { const r = Object.fromEntries(v.split(';').map(x => x.split('='))), f = { DAILY: 'day', WEEKLY: 'week', MONTHLY: 'month', YEARLY: 'year' }[r.FREQ]; if (f && !r.COUNT && !/\d/.test(r.BYDAY || '')) e.repeat = { f, every: Math.min(99, +r.INTERVAL || 1), days: f === 'week' && r.BYDAY ? r.BYDAY.split(',').map(x => WD.indexOf(x) + 1).filter(Boolean) : [], until: r.UNTIL ? dt(r.UNTIL, '').date : null }; else e.norepeat = true; }
  }
  return out;
}
export { toTime, dow };
