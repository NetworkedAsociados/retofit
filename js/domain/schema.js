// Única definición de los datos. La usan el cliente (antes de guardar) y el servidor (antes de aceptar).
import { isDate, isTime } from './dates.js';
const ok = v => ({ v }), bad = e => ({ e });
const nul = fn => v => v === null || v === undefined || v === '' ? ok(null) : fn(v);
const str = (max = 200) => v => typeof v === 'string' ? (v.length <= max ? ok(v) : bad(`máximo ${max} caracteres`)) : v === null ? ok('') : bad('debe ser texto');
const req = (max = 200) => v => typeof v === 'string' && v.trim() ? str(max)(v.trim()) : bad('es obligatorio');
const num = (min = -1e12, max = 1e12) => v => typeof v === 'number' && Number.isFinite(v) && v >= min && v <= max ? ok(v) : bad(typeof v === 'number' && Number.isFinite(v) ? `debe estar entre ${min} y ${max}` : 'escribe un número');
const int = (a, b) => v => Number.isInteger(v) ? num(a, b)(v) : bad('debe ser un número entero');
const bool = v => typeof v === 'boolean' ? ok(v) : bad('debe ser sí o no');
const date = v => isDate(v) ? ok(v) : bad('no es una fecha válida');
const time = v => isTime(v) ? ok(v) : bad('no es una hora válida');
const one = (...o) => v => o.includes(v) ? ok(v) : bad('no es una opción válida');
const id = v => typeof v === 'string' && /^[\w@.:-]{1,120}$/.test(v) ? ok(v) : bad('referencia no válida');
const arr = (fn, max = 200) => v => {
  if (!Array.isArray(v) || v.length > max) return bad('lista no válida');
  const out = []; for (const x of v) { const r = fn(x); if (r.e) return r; out.push(r.v); } return ok(out);
};
const obj = spec => v => {
  if (!v || typeof v !== 'object' || Array.isArray(v)) return bad('formato no válido');
  const out = {}; for (const [k, fn] of Object.entries(spec)) if (Object.hasOwn(v, k)) { const r = fn(v[k]); if (r.e) return bad(`${k}: ${r.e}`); out[k] = r.v; } return ok(out);
};
const map = (fn, max = 60) => v => {
  if (!v || typeof v !== 'object' || Array.isArray(v)) return bad('formato no válido');
  const e = Object.entries(v); if (e.length > max) return bad('demasiados elementos');
  const out = {}; for (const [k, x] of e) { if (!/^[\w@.:-]{1,120}$/.test(k) || k === '__proto__') return bad('clave no válida'); const r = fn(x); if (r.e) return r; out[k] = r.v; } return ok(out);
};
const ref = nul(id), D = nul(date), T = nul(time), ts = nul(str(40));
const check = arr(obj({ id, text: str(300), done: bool, date: D }), 100);
const repeat = nul(obj({ f: one('day', 'week', 'month', 'year'), every: int(1, 99), days: arr(int(1, 7), 7), until: D }));
const base = { createdAt: ts };
// Cambio físico: comidas del día y medidas del cuerpo [campo, nombre, unidad, cómo tomarla]
export const MEALS = [['desayuno', 'Desayuno'], ['media', 'Media mañana'], ['almuerzo', 'Almuerzo'], ['onces', 'Onces'], ['cena', 'Cena']];
export const FIELDS = [['peso', 'Peso', 'kg', 'En ayunas'], ['abAlto', 'Abdomen alto', 'cm', '2 dedos arriba del ombligo'], ['abBajo', 'Abdomen bajo', 'cm', '2 dedos debajo del ombligo'], ['brazo', 'Brazo', 'cm', 'En flexión'], ['gluteos', 'Glúteos', 'cm', 'La parte más protuberante'], ['pierna', 'Pierna', 'cm', 'Muslo, la parte más protuberante'], ['pantorrilla', 'Pantorrilla', 'cm', 'La parte más protuberante']];
const meals = arr(one(...MEALS.map(([k]) => k)), 5), names = arr(str(200), 100);
export const TASK_STATUS = ['pending', 'doing', 'review', 'done', 'paused', 'delegated', 'cancelled'];

export const TYPES = {
  settings: {
    name: str(60), onboarded: bool, timezone: str(60), theme: one('auto', 'light', 'dark'), accent: str(20), currency: str(3),
    modules: map(bool), capacity: arr(int(0, 1440), 7), dayStart: time, dayEnd: time, peak: one('morning', 'afternoon', 'evening'),
    notify: bool, reminderLead: int(0, 1440), planAt: T, reviewAt: T,
    pomodoro: obj({ work: int(1, 180), rest: int(1, 60), long: int(1, 90), cycles: int(1, 12) }),
    scoreWeights: map(num(0, 10)), prioWeights: map(num(0, 100)), improve: arr(str(60), 20), struggles: arr(str(60), 20), game: bool,
    pin: nul(obj({ salt: str(64), hash: str(128), iter: int(10000, 5000000) })), retofit: D
  },
  area: { name: req(60), icon: str(30), hue: int(0, 11), active: bool, order: num(), weight: int(1, 5) },
  task: {
    title: req(300), desc: str(5000), date: D, time: T, duration: int(1, 1440), areaId: ref, importance: int(1, 4), urgent: nul(bool),
    difficulty: int(1, 3), energy: int(1, 3), impact: int(1, 3), status: one(...TASK_STATUS), due: D, reminder: nul(int(0, 20160)), repeat,
    projectId: ref, goalId: ref, contribution: nul(num()), subtasks: check, files: arr(obj({ id, name: str(200), size: num() }), 30), notes: str(10000),
    deps: arr(id, 50), delegatedTo: str(120), postponed: int(0, 9999), history: arr(obj({ from: D, to: D, reason: str(60), at: ts, late: bool }), 200),
    doneAt: ts, doneDate: D, parentId: ref, order: num()
  },
  occ: { taskId: id, date, status: one('pending', 'done', 'skipped'), doneAt: ts, doneDate: D, time: T, duration: nul(int(1, 1440)) },
  goal: {
    name: req(200), motivation: str(2000), expected: str(2000), horizon: one('annual', 'quarterly', 'monthly', 'weekly', 'custom'), start: D, end: D,
    areaId: ref, parentId: ref, rollup: bool, unit: str(30), initial: nul(num()), target: nul(num()), plan: str(5000), milestones: check,
    obstacles: str(3000), nextAction: str(300), status: one('active', 'done', 'paused', 'dropped'), doneDate: D
  },
  measure: { goalId: id, date, delta: num(), note: str(300) },
  project: {
    name: req(200), desc: str(5000), goalId: ref, areaId: ref, start: D, due: D, status: one('pending', 'doing', 'review', 'done', 'paused'),
    priority: int(1, 4), budget: nul(num(0)), resources: str(3000), milestones: check, deps: arr(id, 50), obstacles: str(3000), nextAction: str(300), doneDate: D
  },
  habit: {
    name: req(200), motivation: str(1000), areaId: ref, goalId: ref, feeds: bool, kind: one('binary', 'quant'), target: num(0.01), unit: str(30),
    freq: one('days', 'weekly'), days: arr(int(1, 7), 7), times: int(1, 7), time: T, reminder: bool, start: date, difficulty: int(1, 3), archived: bool, order: num(),
    reto: nul(one('own', 'link')), detail: str(200) // hábito del reto: creado en él o uno que ya existía
  },
  hlog: { habitId: id, date, value: num(0), rest: bool },
  inbox: { text: req(2000), kind: one('idea', 'task', 'worry', 'reminder', 'note', 'chance', 'buy', 'project'), status: one('open', 'done'), to: nul(obj({ type: str(20), id })), date: D },
  note: { title: str(200), body: str(50000), areaId: ref, projectId: ref, goalId: ref, date: D, pinned: bool },
  session: { taskId: ref, title: str(300), areaId: ref, date, time: T, planned: nul(num(0, 1440)), minutes: num(0, 1440), mode: one('pomodoro', 'timer', 'watch'), interruptions: arr(obj({ at: num(), note: str(200) }), 200), done: bool },
  day: {
    date, top: arr(id, 3), startedAt: ts, endedAt: ts, intention: str(300),
    mood: nul(int(1, 5)), energy: nul(int(1, 5)), rating: nul(int(1, 10)), emotions: arr(str(30), 12), reasons: map(str(60)),
    impact: str(500), closer: str(1000), learned: str(2000), improve: str(2000), grateful: str(2000), achieved: str(2000), notes: str(20000)
  },
  rating: { date, values: map(int(1, 10)) },
  tx: { kind: one('income', 'expense', 'saving', 'debt'), amount: num(0.01), date, category: str(60), note: str(300), goalId: ref, debtId: ref, billId: ref, billDate: D },
  budget: { category: req(60), amount: num(0) },
  bill: { name: req(120), amount: num(0), kind: one('income', 'expense'), due: date, repeat: one('none', 'week', 'month', 'year'), category: str(60), active: bool, until: D },
  debt: { name: req(120), total: num(0.01), rate: nul(num(0, 1000)), minPay: nul(num(0)), dueDay: nul(int(1, 31)) },
  unlock: { kind: one('badge', 'mission'), date, title: str(120), xp: int(0, 5000) },
  dismiss: { until: date },
  // Cambio físico. `reto` tiene un solo registro ('actual'); rutina y comida, uno por día de la semana ('1' a '7'); `fday`, uno por fecha.
  reto: { name: req(80), days: int(1, 3650), start: date },
  frut: { dow: int(1, 7), title: str(80), items: names },
  fcom: { dow: int(1, 7), ...Object.fromEntries([...MEALS.map(([k]) => k), 'notas'].map(k => [k, str(2000)])) },
  fday: { date, plan: obj({ hab: arr(obj({ id: ref, n: str(200), ok: bool, t: num(0.01) }), 100), ej: names, com: meals }), ej: names, com: meals, res: str(5000), saved: bool, imp: bool, pct: nul(int(0, 100)), mia: int(0, 5), nota: int(0, 5), coment: str(1000) },
  medida: { date, ...Object.fromEntries(FIELDS.map(([k]) => [k, nul(num(0.1, 500))])), note: str(500) },
  foto: { kind: one('antes', 'prog'), angle: one('frente', 'espalda', 'perfil'), date, file: obj({ id, name: str(200), size: num() }) }
};
for (const k in TYPES) Object.assign(TYPES[k], base);

export function validatePatch(type, patch) {
  const spec = TYPES[type], value = {}, errors = [];
  if (!spec) return { value, errors: ['tipo desconocido'] };
  for (const [k, v] of Object.entries(patch)) {
    if (!Object.hasOwn(spec, k)) continue;
    const r = spec[k](v);
    if (r.e) errors.push(`${LABELS[k] || k}: ${r.e}`); else value[k] = r.v;
  }
  return { value, errors };
}
const LABELS = { title: 'Nombre', name: 'Nombre', date: 'Fecha', time: 'Hora', duration: 'Duración', target: 'Meta', amount: 'Valor', due: 'Fecha límite', text: 'Texto', category: 'Categoría', total: 'Valor total' };

export const DEFAULTS = {
  settings: { name: '', onboarded: false, timezone: 'auto', theme: 'dark', accent: 'networked', currency: 'COP', modules: {}, capacity: [360, 360, 360, 360, 360, 180, 120], dayStart: '06:00', dayEnd: '22:00', peak: 'morning', notify: false, reminderLead: 10, planAt: '07:00', reviewAt: '20:30', pomodoro: { work: 25, rest: 5, long: 15, cycles: 4 }, scoreWeights: {}, prioWeights: {}, improve: [], struggles: [], game: true, pin: null, retofit: null },
  area: { name: '', icon: 'star', hue: 0, active: true, order: 99, weight: 3 },
  task: { title: '', desc: '', date: null, time: null, duration: 30, areaId: null, importance: 2, urgent: null, difficulty: 2, energy: 2, impact: 2, status: 'pending', due: null, reminder: null, repeat: null, projectId: null, goalId: null, contribution: null, subtasks: [], files: [], notes: '', deps: [], delegatedTo: '', postponed: 0, history: [], doneAt: null, doneDate: null, parentId: null },
  occ: { status: 'pending', time: null, duration: null, doneAt: null, doneDate: null },
  goal: { name: '', motivation: '', expected: '', horizon: 'monthly', start: null, end: null, areaId: null, parentId: null, rollup: true, unit: '', initial: null, target: null, plan: '', milestones: [], obstacles: '', nextAction: '', status: 'active', doneDate: null },
  measure: { note: '' },
  project: { name: '', desc: '', goalId: null, areaId: null, start: null, due: null, status: 'pending', priority: 2, budget: null, resources: '', milestones: [], deps: [], obstacles: '', nextAction: '', doneDate: null },
  habit: { name: '', motivation: '', areaId: null, goalId: null, feeds: false, kind: 'binary', target: 1, unit: '', freq: 'days', days: [1, 2, 3, 4, 5, 6, 7], times: 3, time: null, reminder: false, difficulty: 2, archived: false, order: 0, reto: null, detail: '' },
  hlog: { value: 0, rest: false }, inbox: { text: '', kind: 'idea', status: 'open', to: null }, note: { title: '', body: '', areaId: null, projectId: null, goalId: null, pinned: false },
  session: { taskId: null, areaId: null, planned: null, interruptions: [], done: false },
  day: { top: [], startedAt: null, endedAt: null, intention: '', mood: null, energy: null, rating: null, emotions: [], reasons: {}, impact: '', closer: '', learned: '', improve: '', grateful: '', achieved: '', notes: '' },
  rating: { values: {} }, tx: { kind: 'expense', category: '', note: '', goalId: null, debtId: null, billId: null, billDate: null }, budget: {}, bill: { kind: 'expense', repeat: 'month', category: '', active: true, until: null }, debt: { rate: null, minPay: null, dueDay: null }, unlock: {}, dismiss: {},
  reto: { days: 30 }, frut: { title: '', items: [] }, fcom: { desayuno: '', media: '', almuerzo: '', onces: '', cena: '', notas: '' }, fday: { ej: [], com: [], res: '', saved: false, imp: false, pct: null, mia: 0, nota: 0, coment: '' }, medida: { ...Object.fromEntries(FIELDS.map(([k]) => [k, null])), note: '' }, foto: {}
};
export const MODULES = {
  goals: ['Objetivos', 'Metas medibles conectadas con tu día a día'], habits: ['Hábitos', 'Rutinas con constancia y rachas flexibles'],
  projects: ['Proyectos', 'Tableros, hitos y próximas acciones'], focus: ['Concentración', 'Pomodoro, temporizador y cronómetro'],
  journal: ['Diario y notas', 'Reflexiones y registro emocional'], finance: ['Finanzas', 'Ingresos, gastos, presupuestos y pagos'],
  wheel: ['Rueda de la vida', 'Equilibrio entre las áreas que tú elijas'], game: ['Niveles y logros', 'Misiones, experiencia e insignias'],
  fisico: ['Cambio físico', 'Tu reto con rutina, comida, medidas y fotos, protegido con un PIN']
};
/** Todos vienen encendidos; cada quien apaga lo que no use en Ajustes. */
export const moduleOn = (settings, m) => settings.modules?.[m] !== false;
export const AREAS = [['salud', 'Salud física', 'heart'], ['emocional', 'Bienestar emocional', 'smile'], ['finanzas', 'Finanzas personales', 'wallet'], ['trabajo', 'Trabajo', 'briefcase'], ['emprendimiento', 'Emprendimiento', 'rocket'], ['educacion', 'Educación', 'book'], ['familia', 'Familia', 'home'], ['relaciones', 'Relaciones personales', 'users'], ['desarrollo', 'Desarrollo personal', 'sprout'], ['descanso', 'Recreación y descanso', 'sun']];
export const IMPORTANCE = { 1: 'Baja', 2: 'Media', 3: 'Alta', 4: 'Clave' };
export const LEVEL3 = { 1: 'Baja', 2: 'Media', 3: 'Alta' };
export const HORIZONS = { annual: 'Anual', quarterly: 'Trimestral', monthly: 'Mensual', weekly: 'Semanal', custom: 'Personalizado' };
export const REASONS = ['Falta de tiempo', 'Falta de energía', 'Surgió un imprevisto', 'Dependía de alguien', 'No estaba claro qué hacer', 'Lo evité', 'Dejó de ser importante'];
