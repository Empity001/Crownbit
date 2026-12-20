/* Versión B: cambia los datos de ejemplo por los reales que manda la app (window.__cb). Sin __cb el prototipo queda igual. */
if (window.__cb) {
  const c = window.__cb;
  const pals = Object.keys(PALETAS);
  JUEGOS.splice(0, JUEGOS.length, ...c.juegos.map((j, i) => ({
    id: j.id, nombre: j.nombre, real: null, icono: j.icono, banner: j.banner, fondo: j.fondo, pal: pals[i % pals.length], emb: 'base_aventura_05', versiones: j.versiones /* mb, ruta y capturas vienen de la app */
  })));
  try {
    const g = JSON.parse(localStorage.getItem('empi.pixel.v1')) || { favs: [], recientes: [] };
    g.java = [8, 17, 21]; g.recientes = [...g.recientes.filter(id => c.juegos.some(j => j.id === id)), ...c.juegos.map(j => j.id).filter(id => !g.recientes.includes(id))];
    const barra = document.createElement("style"); barra.textContent = "#sim{display:none !important}"; document.head.appendChild(barra); localStorage.setItem('empi.pixel.v1', JSON.stringify(g));
  } catch (e) { /* sin almacenamiento */ }
}
