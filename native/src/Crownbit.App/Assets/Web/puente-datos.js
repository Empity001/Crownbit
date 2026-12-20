/* Versión B: cambia los datos de ejemplo por los reales que manda la app (window.__cb). Sin __cb el prototipo queda igual. */
if (window.__cb) {
  const c = window.__cb;
  const pals = Object.keys(PALETAS);
  NOTAS.splice(0); /* las notas de versión llegan de GitHub (cbNotas): nada escrito a mano */
  window.aJuego = (j, i) => ({
    id: j.id, nombre: j.nombre, real: null, icono: j.icono, banner: j.banner, fondo: j.fondo, pal: pals[i % pals.length], emb: null, desc: j.desc || '', versiones: j.versiones /* mb, ruta y capturas vienen de la app */
  });
  JUEGOS.splice(0, JUEGOS.length, ...c.juegos.map(window.aJuego));
  try {
    const g = JSON.parse(localStorage.getItem('empi.pixel.v1')) || { favs: [], recientes: [] };
    /* la fila es del jugador: nada se agrega solo. Una vez: la versión anterior metía todos los modpacks, así que se quedan los que tiene instalados. */
    if (c.juegos.length) {
      const hay = id => c.juegos.some(j => j.id === id), instalado = id => c.juegos.some(j => j.id === id && j.versiones.some(v => v.instalada || v.pausa));
      if (g.fila !== 2) {
        g.recientes = [...g.recientes.filter(instalado), ...c.juegos.map(j => j.id).filter(id => instalado(id) && !g.recientes.includes(id))];
        g.fila = 2;
      } else g.recientes = g.recientes.filter(hay);
      g.favs = (g.favs || []).filter(hay);
    }
    const barra = document.createElement("style"); barra.textContent = "#sim{display:none !important}"; document.head.appendChild(barra); localStorage.setItem('empi.pixel.v1', JSON.stringify(g));
  } catch (e) { /* sin almacenamiento */ }
}
