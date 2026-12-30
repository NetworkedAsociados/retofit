import { addDays, addMonths, monthStart, monthEnd } from './dates.js';
const step = (b, n) => b.repeat === 'week' ? addDays(b.due, 7 * n) : b.repeat === 'month' ? addMonths(b.due, n) : b.repeat === 'year' ? addMonths(b.due, 12 * n) : n ? null : b.due;
/** Vencimientos de un pago programado; cada uno se marca pagado con un movimiento (billId + billDate). */
export function dues(db, b, to) {
  const paid = new Set(db.tx.filter(t => t.billId === b.id).map(t => t.billDate)), out = [];
  for (let n = 0; n < 600; n++) { const d = step(b, n); if (!d || d > to || (b.until && d > b.until)) break; out.push({ bill: b, date: d, paid: paid.has(d) }); }
  return out;
}
export const upcoming = (db, today, days = 30) => db.bill.filter(b => b.active !== false).flatMap(b => dues(db, b, addDays(today, days))).filter(x => !x.paid).sort((a, b) => a.date < b.date ? -1 : 1);
export function month(db, d) {
  const a = monthStart(d), b = monthEnd(d), r = { income: 0, expense: 0, saving: 0, debt: 0, cats: {}, tx: [] };
  for (const t of db.tx) if (t.date >= a && t.date <= b) { r[t.kind] += t.amount; r.tx.push(t); if (t.kind === 'expense') { const c = t.category || 'Sin categoría'; r.cats[c] = (r.cats[c] || 0) + t.amount; } }
  r.balance = r.income - r.expense - r.saving - r.debt;
  r.budgets = db.budget.map(x => ({ ...x, spent: r.cats[x.category] || 0 }));
  r.tx.sort((x, y) => x.date < y.date ? 1 : x.date > y.date ? -1 : (y.createdAt || '') < (x.createdAt || '') ? -1 : 1);
  return r;
}
export const flow = (db, d, n = 6) => Array.from({ length: n }, (_, i) => { const m = addMonths(monthStart(d), i - n + 1); return { m, ...month(db, m) }; });
export function debtState(db, d) { const paid = db.tx.filter(t => t.debtId === d.id).reduce((s, t) => s + t.amount, 0); return { paid, left: Math.max(0, d.total - paid), pct: Math.min(100, Math.round(paid / d.total * 100)) }; }
/** Gastos parecidos en ≥3 meses distintos que aún no están programados */
export function recurring(db, today) {
  const g = {}; const from = addMonths(monthStart(today), -5);
  for (const t of db.tx) if (t.kind === 'expense' && !t.billId && t.date >= from && (t.note || t.category)) (g[(t.note || t.category).trim().toLowerCase()] ||= []).push(t);
  return Object.values(g).filter(l => new Set(l.map(t => t.date.slice(0, 7))).size >= 3).map(l => { const v = l.map(t => t.amount).sort((a, b) => a - b), med = v[v.length >> 1]; return v.every(x => Math.abs(x - med) <= med * .2) ? { name: l[0].note || l[0].category, category: l[0].category, amount: med, day: +l.at(-1).date.slice(8) } : null; })
    .filter(x => x && !db.bill.some(b => b.name.trim().toLowerCase() === x.name.trim().toLowerCase()));
}
export const CATS = ['Mercado', 'Vivienda', 'Transporte', 'Servicios', 'Salud', 'Educación', 'Restaurantes', 'Entretenimiento', 'Ropa', 'Familia', 'Otros'];
export const INCOME = ['Salario', 'Negocio', 'Honorarios', 'Otros ingresos'];
