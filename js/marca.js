// Portada con el logo de NetworkedApp al abrir. La animación (y su final) la hace el CSS; aquí solo se salta con un toque
// y no se repite al recargar.
(() => {
  const m = document.getElementById('marca'); let seen = false;
  try { seen = !!sessionStorage.getItem('cenit.marca'); sessionStorage.setItem('cenit.marca', '1'); } catch {}
  if (seen) return m.remove();
  m.addEventListener('pointerdown', () => m.remove()); m.addEventListener('animationend', e => { if (e.target === m) m.remove(); });
})();
