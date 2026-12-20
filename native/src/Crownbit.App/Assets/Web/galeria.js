'use strict';
/* Galería: las capturas de cada modpack. La app las lee donde están (instances/<id>/screenshots) y las sirve por
   capturas.crownbit.local; aquí solo se nombran (modpack + archivo), nunca una ruta. Los perfiles comparten catálogo. */

let capturas = null;   /* lo que mandó la app: [{id, nombre, varios, perfiles:[{id, nombre, fotos:[{n, v, t}]}]}] */
let galFiltro = null;  /* id del modpack, o null = todos */
let visor = null;      /* la captura en grande */
let enLista = [];      /* las fotos en el orden en que se ven: el visor recorre esta lista */

const urlFoto = (talla, f) => `https://capturas.crownbit.local/${talla}/${encodeURIComponent(f.perfil)}/${encodeURIComponent(f.n)}?v=${f.v}`;
const cuandoFoto = t => `${fmtFecha(t.slice(0, 10))} · ${t.slice(11, 16)}`;
const nombrePack = id => capturas?.find(p => p.id === id)?.nombre || juego(id)?.nombre || 'Este modpack';

function pintarGaleria() {
  if (REAL) nativo({ t: 'galeria' });
  dibujarGaleria();
}
PINTORES.galeria = pintarGaleria;

window.cbGaleria = d => {
  capturas = d;
  if (estado.panel === 'galeria') dibujarGaleria();
};

function irAGaleria(id) {
  galFiltro = id;
  if (estado.detalle) cerrarDetalle();
  if (estado.panel !== 'galeria') abrirPanel('galeria'); else pintarGaleria();
}

const opcionesFiltro = () => [[null, 'Todos los modpacks'], ...(capturas || []).filter(p => p.perfiles.length || p.id === galFiltro).map(p => [p.id, p.nombre])];
function filtrar(id) {
  if (id === galFiltro) return;
  galFiltro = id;
  SON.pagina();
  dibujarGaleria();
  panelEl._cont.querySelector('.galeria')?.scrollTo(0, 0);
}
/* gatillos del mando */
function pasarFiltro(d) {
  const o = opcionesFiltro(), i = o.findIndex(x => x[0] === galFiltro) + d;
  if (i >= 0 && i < o.length) filtrar(o[i][0]);
}

function filtroGaleria() {
  const opciones = opcionesFiltro(), actualF = opciones.find(x => x[0] === galFiltro)?.[1] || nombrePack(galFiltro);
  return boton({
    class: 'filtro-gal', 'aria-haspopup': 'menu', 'aria-expanded': 'false', 'aria-label': 'Modpack: ' + actualF, onclick: e => {
      const btn = e.currentTarget, r = rectDe(btn);
      alternarDesplegable(btn, () => menu(r.x, r.y + r.h + 8, opciones.map(([id, texto]) => ({ texto, marcado: id === galFiltro, accion: () => filtrar(id) })), { origen: btn, ancho: Math.max(260, r.w) }));
    }
  }, h('span', {}, actualF), pix('abajo', .5));
}

function dibujarGaleria() {
  const vieja = panelEl._cont.querySelector('.galeria'), arriba = vieja ? vieja.scrollTop : 0;
  const tenia = panelEl.contains(document.activeElement) ? document.activeElement.dataset.k : null;
  const enFiltro = panelEl.contains(document.activeElement) && document.activeElement.classList.contains('filtro-gal');
  panelEl._extra.replaceChildren(filtroGaleria());
  enLista = [];
  const packs = (capturas || []).filter(p => p.perfiles.length && (!galFiltro || p.id === galFiltro));
  let cuerpo;
  if (REAL && !capturas) cuerpo = h('div', { class: 'vacio' }, h('p', { class: 'tenue' }, 'Buscando tus capturas…'));
  else if (!packs.length) {
    cuerpo = h('div', { class: 'vacio' }, h('img', { class: 'ico vacio-ico', src: ruta('ui/galeria'), alt: '' }),
      h('p', {}, galFiltro ? `${nombrePack(galFiltro)} todavía no tiene capturas.` : 'Todavía no tienes capturas.'),
      h('p', { class: 'tenue' }, 'Toma una en el juego con F2 y aparece aquí.'),
      galFiltro && capturas?.some(p => p.perfiles.length) && boton({ onclick: () => filtrar(null) }, 'Ver todas'));
  } else {
    cuerpo = h('div', { class: 'galeria' }, packs.map(p => h('section', {},
      !galFiltro && h('h2', {}, p.nombre),
      p.perfiles.map(v => h('div', { class: 'gal-perfil' },
        p.varios && h('h3', {}, v.nombre, h('span', { class: 'mono tenue' }, String(v.fotos.length))),
        h('div', { class: 'fotos' }, v.fotos.map(f => {
          const i = enLista.push({ ...f, pack: p.id, perfil: v.id, titulo: p.varios ? `${p.nombre} · ${v.nombre}` : p.nombre }) - 1;
          const foto = enLista[i];
          return h('button', { type: 'button', class: 'foto', 'data-k': v.id + '/' + f.n, 'aria-label': `Captura de ${foto.titulo}, ${cuandoFoto(f.t)}`, onclick: () => abrirVisor(i) },
            h('img', { src: urlFoto('m', foto), alt: '', loading: 'lazy', decoding: 'async', draggable: 'false' }),
            h('time', { class: 'mono' }, cuandoFoto(f.t)));
        })))))));
  }
  panelEl._cont.replaceChildren(cuerpo);
  if (arriba) cuerpo.scrollTop = arriba;
  if (!visor) {
    const destino = tenia ? cuerpo.querySelector(`[data-k="${CSS.escape(tenia)}"]`) || cuerpo.querySelector('.foto')
      : enFiltro ? panelEl._extra.firstChild : document.activeElement === document.body ? cuerpo.querySelector('.foto') || panelEl._extra.firstChild : null;
    if (destino) destino.focus({ preventScroll: true });
  }
}

/* ---------- en grande ---------- */
function abrirVisor(i) {
  if (visor) return;
  cerrarMenu(); SON.abrir();
  const img = h('img', { alt: '', draggable: 'false' });
  const titulo = h('b'), datos = h('span', { class: 'mono tenue', 'aria-live': 'polite' });
  const ant = boton({ class: 'flecha ant', 'aria-label': 'Captura anterior', onclick: () => pasarFoto(-1) }, pix('izq'));
  const sig = boton({ class: 'flecha sig', 'aria-label': 'Captura siguiente', onclick: () => pasarFoto(1) }, pix('der'));
  const hacer = que => () => {
    const f = enLista[visor.i];
    if (!REAL) return;
    SON.ok(); nativo({ t: 'captura', que, id: f.perfil, n: f.n });
  };
  const volver = boton({ class: 'volver', onclick: () => cerrarVisor() }, ico('ui/cerrar', 'ico2'), 'Volver');
  const botones = h('div', { class: 'visor-botones' },
    boton({ class: 'primario copiar', onclick: hacer('copiar') }, 'Copiar imagen'),
    boton({ onclick: hacer('guardar') }, 'Guardar una copia'),
    boton({ onclick: hacer('carpeta') }, 'Abrir carpeta'),
    boton({ class: 'peligro', onclick: () => pedirBorrarFoto() }, 'Eliminar'));
  const capa = h('div', { id: 'visor', role: 'dialog', 'aria-modal': 'true', 'aria-label': 'Captura en grande' },
    h('div', { class: 'visor-cab' }, h('div', {}, titulo, datos), volver),
    h('div', { class: 'visor-foto', onclick: e => { if (e.target === e.currentTarget) cerrarVisor(); } }, ant, img, sig),
    botones);
  visor = { capa, img, titulo, datos, ant, sig, i, antes: document.activeElement };
  escenario.append(capa);
  atrapar(true); capa.inert = false;
  verFoto(i);
  anim(capa, [{ opacity: 0 }, { opacity: 1 }], { duration: 160, easing: E.sale });
  anim(img, [{ transform: 'scale(.97)' }, { transform: 'none' }], { duration: 220, easing: E.llega });
  botones.querySelector('.copiar').focus({ preventScroll: true });
}
/* cambiar de captura no se anima: se hace muchas veces seguidas */
function verFoto(i) {
  const f = enLista[i];
  visor.i = i;
  visor.img.src = urlFoto('g', f);
  visor.img.alt = `Captura de ${f.titulo}, ${cuandoFoto(f.t)}`;
  visor.titulo.textContent = f.titulo;
  visor.datos.textContent = `${cuandoFoto(f.t)} · ${i + 1} de ${enLista.length}`;
  visor.ant.disabled = i === 0;
  visor.sig.disabled = i === enLista.length - 1;
  if (document.activeElement === document.body) visor.capa.querySelector('.copiar').focus({ preventScroll: true });
}
function pasarFoto(d) {
  const i = visor.i + d;
  if (i < 0 || i >= enLista.length) return;
  SON.pagina(); verFoto(i);
}
function cerrarVisor(ya) {
  if (!visor) return;
  const v = visor, f = enLista[v.i];
  visor = null;
  atrapar(false);
  v.capa.removeAttribute('id'); v.capa.classList.add('yendo'); v.capa.style.pointerEvents = 'none'; v.capa.inert = true;
  if (ya) { v.capa.remove(); return; }
  SON.cerrar();
  anim(v.capa, [{ opacity: 1 }, { opacity: 0 }], { duration: 120, easing: E.sale, fill: 'forwards' }).onfinish = () => v.capa.remove();
  const miniatura = f && panelEl?.querySelector(`[data-k="${CSS.escape(f.perfil + '/' + f.n)}"]`);
  const destino = miniatura || (v.antes?.isConnected ? v.antes : panelEl?._extra.firstChild);
  if (destino) { destino.focus({ preventScroll: true }); destino.scrollIntoView({ block: 'nearest' }); }
}
function teclaVisor(e) {
  if (e.key === 'Escape') { if (!e.repeat) atras(); }
  else if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') { e.preventDefault(); pasarFoto(e.key === 'ArrowLeft' ? -1 : 1); }
  else if (e.key === 'Delete') pedirBorrarFoto();
}

function pedirBorrarFoto() {
  if (!visor || dialogo) return;
  const f = enLista[visor.i];
  SON.aviso();
  const no = boton({ id: 'b-cancelar-des', onclick: () => cerrarDialogo() }, 'Cancelar');
  dialogoNuevo('¿Eliminar esta captura?', h('p', {}, `${f.titulo}, ${cuandoFoto(f.t)}. Se va a la Papelera de reciclaje.`),
    h('div', { class: 'dialogo-botones' },
      boton({ class: 'peligro', onclick: () => { cerrarDialogo(); if (REAL) nativo({ t: 'captura', que: 'borrar', id: f.perfil, n: f.n }); } }, 'Eliminar'),
      no));
  no.focus({ preventScroll: true }); /* lo destructivo nunca queda elegido */
}
window.cbCapturaBorrada = d => {
  for (const p of capturas || []) {
    for (const v of p.perfiles) if (v.id === d.id) v.fotos = v.fotos.filter(f => f.n !== d.n);
    p.perfiles = p.perfiles.filter(v => v.fotos.length);
  }
  const i = visor ? visor.i : 0;
  if (estado.panel === 'galeria') dibujarGaleria();
  if (!visor) return;
  if (!enLista.length) { cerrarVisor(); panelEl._extra.firstChild?.focus({ preventScroll: true }); return; }
  verFoto(Math.min(i, enLista.length - 1)); /* queda la que seguía */
};
