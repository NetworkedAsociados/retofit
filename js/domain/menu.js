// Organización del menú. Cada fila es una entrada; la primera ruta es la principal y las demás, sus secciones.
export const MENU = [['today', 'focus', 'review'], ['agenda', 'tasks', 'inbox'], ['fisico', 'rutina', 'comida', 'medidas', 'fotos', 'entrenador'], ['habits'], ['goals', 'projects', 'areas'], ['progress'], ['journal'], ['finance']];
export const FOOT = ['assistant', 'settings'];
/** Nombre de la sección principal cuando se muestra junto a sus hermanas (la entrada conserva el nombre general). */
export const LEAD = { today: 'Mi día', agenda: 'Calendario', goals: 'Mis objetivos', fisico: 'Mi reto' };
/** Nombres cortos para el celular: en la barra de abajo y en las pestañas. */
export const SHORT = { fisico: 'Físico' }, TAB = { fisico: 'Reto' };
/** Entradas visibles según los módulos encendidos. Si falta la principal, la primera sección visible ocupa su lugar. */
export const entries = visible => MENU.map(g => g.filter(visible)).filter(g => g.length);
/** Entrada a la que pertenece una ruta (o ninguna: asistente y ajustes van aparte). */
export const entryOf = (list, route) => list.find(g => g.includes(route)) || null;
/** Barra inferior del celular: Hoy, Agenda y la primera disponible de Cambio físico/Objetivos/Hábitos/Progreso. El resto, en «Más». */
export function mobileMenu(visible) {
  const list = entries(visible), third = ['fisico', 'goals', 'habits', 'progress'].map(k => list.find(g => MENU.find(m => m[0] === k).includes(g[0]))).find(Boolean);
  const bar = [list[0], list[1], third]; return { bar, more: list.filter(g => !bar.includes(g)) };
}
