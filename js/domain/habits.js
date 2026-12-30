import { addDays, dow, weekStart, range, diffDays } from './dates.js';
import { byId } from './tasks.js';
export const logOf = (db, h, d) => byId(db, 'hlog', `${h.id}@${d}`);
export const isScheduled = (h, d) => d >= h.start && (h.freq === 'weekly' || h.days.includes(dow(d)));
export const active = db => db.habit.filter(h => !h.archived).sort((a, b) => (a.time || '99') < (b.time || '99') ? -1 : 1);
/** 1 = cumplido, 0.5 = avance parcial (≥50 %), 0 = no, null = descanso o no tocaba */
export function mark(db, h, d) {
  const l = logOf(db, h, d);
  if (l?.rest) return null;
  const r = l ? l.value / (h.kind === 'binary' ? 1 : h.target) : 0;
  if (r >= 1) return 1;
  if (!isScheduled(h, d)) return null;
  return r >= .5 ? .5 : 0;
}
export const doneOn = (db, h, d) => mark(db, h, d) === 1;
/** Constancia: cumplido / esperado. Hoy no cuenta en contra hasta que termine. */
export function consistency(db, h, a, b, today) {
  a = a < h.start ? h.start : a; if (b > today) b = today;
  if (a > b) return { pct: null, done: 0, expected: 0 };
  let done = 0, exp = 0;
  if (h.freq === 'weekly') {
    for (let w = weekStart(a); w <= b; w = addDays(w, 7)) {
      const from = w < a ? a : w, to = addDays(w, 6) > b ? b : addDays(w, 6), n = diffDays(from, to) + 1;
      let k = 0, rest = 0; for (const d of range(from, to)) { if (logOf(db, h, d)?.rest) rest++; k += mark(db, h, d) || 0; }
      const partial = to === today && to < addDays(w, 6);
      const e = partial ? Math.floor(h.times * (n - 1) / 7) : h.times * (n - rest) / 7;
      k = Math.min(k, h.times); done += k; exp += Math.max(e, k);
    }
  } else for (const d of range(a, b)) { const m = mark(db, h, d); if (m === null || (d === today && m === 0)) continue; done += m; exp++; }
  return { pct: exp > 0 ? Math.min(100, Math.round(done / exp * 100)) : null, done, expected: exp };
}
/** Racha flexible: un fallo aislado la pausa, dos seguidos la terminan. */
export function streaks(db, h, today) {
  let cur = 0, best = 0, miss = 0, lastGap = 0, recovered = false, sinceGap = 0;
  if (h.freq === 'weekly') {
    for (let w = weekStart(h.start); w <= today; w = addDays(w, 7)) {
      const k = range(w, addDays(w, 6)).filter(d => d <= today && doneOn(db, h, d)).length;
      if (k >= h.times) { cur++; miss = 0; best = Math.max(best, cur); } else if (addDays(w, 6) < today && ++miss >= 2) cur = 0;
    }
    return { cur, best, unit: cur === 1 ? 'semana' : 'semanas', recovered: false, frozen: miss === 1 };
  }
  for (const d of range(h.start, today)) {
    const m = mark(db, h, d); if (m === null) continue;
    if (m > 0) { if (lastGap >= 5) sinceGap++; if (m === 1) cur++; if (sinceGap >= 3) recovered = true; miss = 0; best = Math.max(best, cur); }
    else if (d < today) { miss++; if (miss >= 2) cur = 0; if (miss >= 5 && best > 0) { lastGap = miss; sinceGap = 0; } }
  }
  return { cur, best, unit: cur === 1 ? 'día' : 'días', recovered, frozen: miss === 1 };
}
/** Días de la semana en que falla claramente más que en el resto (mínimo 4 muestras). */
export function weakDays(db, h, today) {
  if (h.freq !== 'days') return [];
  const n = Array(8).fill(0), miss = Array(8).fill(0);
  for (const d of range(addDays(today, -56), addDays(today, -1))) { const m = mark(db, h, d); if (m === null) continue; n[dow(d)]++; if (m === 0) miss[dow(d)]++; }
  const N = n.reduce((a, b) => a + b, 0), M = miss.reduce((a, b) => a + b, 0); if (N < 14) return [];
  return [1, 2, 3, 4, 5, 6, 7].filter(i => n[i] >= 4 && miss[i] / n[i] >= .5 && miss[i] / n[i] - M / N >= .2).map(i => ({ dow: i, rate: Math.round(miss[i] / n[i] * 100) }));
}
export const freqLabel = h => h.freq === 'weekly' ? `${h.times} ${h.times === 1 ? 'vez' : 'veces'} por semana` : h.days.length === 7 ? 'Todos los días' : h.days.length === 5 && !h.days.includes(6) && !h.days.includes(7) ? 'Lunes a viernes' : [...h.days].sort().map(d => ['L', 'M', 'X', 'J', 'V', 'S', 'D'][d - 1]).join(' · ');
