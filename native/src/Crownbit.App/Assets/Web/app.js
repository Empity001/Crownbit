'use strict';
/* Crownbit · prototipo consola. Sin módulos ni fetch: funciona en file:// */

const $ = s => document.querySelector(s);
/* dentro de la app (window.__cb): sin simulaciones y con la ventana real */
const REAL = !!window.__cb;
const nativo = m => window.chrome.webview.postMessage(m);
const modsReales = {};
const escenario = $('#escenario');
const REDUCIDO = matchMedia('(prefers-reduced-motion: reduce)');
const NS = 'http://www.w3.org/2000/svg';
const E = { llega: 'cubic-bezier(.16,1,.3,1)', sale: 'cubic-bezier(.23,1,.32,1)', crece: 'cubic-bezier(.7,0,.2,1)', cajon: 'cubic-bezier(.32,.72,0,1)' };

let W = 1920, H = 1080, ESCALA = 1, P = 4, COMPACTO = false, VERTICAL = false;
const juego = id => JUEGOS.find(j => j.id === id);
const ruta = n => n.startsWith('ui/') ? `assets/${n}.png` : `assets/iconos/${n}.png`;
const CORONA = 'assets/marca/corona-blanca-48.png'; /* 48 px nativos: solo se pinta a 48 o 96 */

/* Todo lo que se puede pulsar usa el cursor «apuntando»: se marca al registrar un clic y por selectores comunes */
const CLIC_SEL = 'button,a[href],[role="button"],[role="tab"],[role="option"],[role="menuitem"],[role="switch"],select,summary,label[for],.tarjeta-juego,.interruptor';
const _ael = Element.prototype.addEventListener;
Element.prototype.addEventListener = function (t, ...r) { if ((t === 'click' || t === 'dblclick') && this.id !== 'escenario') this._clic = true; return _ael.call(this, t, ...r); };
function esClicable(el) {
  for (; el && el !== document.body && el.nodeType === 1; el = el.parentElement) {
    if (el.disabled || el.getAttribute('aria-disabled') === 'true') return false;
    if (el.matches('input,textarea')) return false;
    if (el._clic || el.matches(CLIC_SEL)) return true;
  }
  return false;
}
addEventListener('pointermove', e => {
  const cl = document.documentElement.classList, si = esClicable(e.target);
  if (si && (cl.contains('c-bien') || cl.contains('c-alerta'))) { cl.remove('c-bien', 'c-alerta'); clearTimeout(cursorTimer); } /* los gestos de un solo disparo se cancelan */
  cl.toggle('c-clic', si);
}, true);
function h(tag, attrs = {}, ...hijos) {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (v == null || v === false) continue;
    if (k.startsWith('on')) e.addEventListener(k.slice(2), v);
    else if (k === 'class') e.className = v;
    else e.setAttribute(k, v === true ? '' : v);
  }
  e.append(...hijos.flat().filter(x => x != null && x !== false));
  return e;
}
const ICO_OPT = {"ajustes":[0.92,0,0],"aviso":[1,0,0],"avisos":[1.08,0,1],"biblioteca":[1,1,0],"carpeta":[1,0,0],"cerrar":[1.08,0,0],"controles":[1,0,0],"cuenta":[1,0,0],"detalle":[1.08,1,1],"favorito":[1.08,0,1],"favorito_vacio":[1.08,0,1],"java":[1,0,1],"juego":[1,0,0],"jugar":[1,0,0],"launcher":[1,0,0],"mods":[1,0,0],"noticias":[0.92,0,0],"reparar":[1.08,-1,0],"salir":[1,0,0],"silencio":[1,0,0],"sonido":[1.08,1,0],"version":[1.08,0,0]}; /* [multiplicador óptico, desplazamiento x, y en píxeles de arte]: medido con el peso de luz y el centro visual de cada icono */
function opt(img, n) {
  const o = ICO_OPT[n.replace('ui/', '')];
  if (o) { img.style.setProperty('--om', o[0]); img.style.setProperty('--ox', o[1]); img.style.setProperty('--oy', o[2]); }
  return img;
}
const ico = (n, cls = '') => opt(h('img', { class: 'ico ' + cls, src: ruta(n), alt: '' }), n);

function svg(tag, attrs = {}, ...hijos) {
  const e = document.createElementNS(NS, tag);
  for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, v);
  e.append(...hijos);
  return e;
}
/* flechas, chevrones y lupa: rectángulos de 1P */
const PIX = {
  izq: ['...X', '..XX', '.XX.', 'XX..', '.XX.', '..XX', '...X'],
  der: ['X...', 'XX..', '.XX.', '..XX', '.XX.', 'XX..', 'X...'],
  abajo: ['X.....X', 'XX...XX', '.XX.XX.', '..XXX..', '...X...'],
  arriba: ['...X...', '..XXX..', '.XX.XX.', 'XX...XX', 'X.....X'],
  lupa: ['.XXX..', 'X...X.', 'X...X.', 'X...X.', '.XXX..', '....XX', '.....X'],
  subir: ['..X..', '.XXX.', 'X.X.X', '..X..', '..X..'],
  bajar: ['..X..', '..X..', 'X.X.X', '.XXX.', '..X..'],
  personita: ['.XXX.', '.XXX.', '.....', '.XXX.', 'XXXXX'],
  llave: ['XX.XX', 'XXXXX', '.XXX.', '..X..', '..X..'],
  recargar: ['..XXX.X', '.X...XX', 'X...XXX', 'X......', 'X.....X', '.X...X.', '..XXX..'],
  palomita: ['.....X', '....X.', 'X..X..', '.XX...'],
  v_min: ['........', '........', '........', '........', '........', 'XXXXXXXX', 'XXXXXXXX', '........'],
  v_max: ['XXXXXXXX', 'XXXXXXXX', 'X......X', 'X......X', 'X......X', 'X......X', 'X......X', 'XXXXXXXX'],
  v_rest: ['..XXXXXX', '..XXXXXX', '..X....X', 'XXXXXX.X', 'XXXXXX.X', 'X....XXX', 'X....X..', 'XXXXXX..'],
  v_cerrar: ['XX....XX', 'XXX..XXX', '.XXXXXX.', '..XXXX..', '..XXXX..', '.XXXXXX.', 'XXX..XXX', 'XX....XX'],
  v_puntos: ['XX.XX.XX', 'XX.XX.XX'],
  persona: ['...XXX...', '..X...X..', '..X...X..', '..X...X..', '...XXX...', '.........', '..XXXXX..', '.X.....X.', '.X.....X.', '.XXXXXXX.'],
  /* glifos del mando, 9×9 */
  g_a: ['..XXXXX..', '.XXXXXXX.', 'XXXX.XXXX', 'XXX.X.XXX', 'XX.XXX.XX', 'XX.....XX', 'XX.XXX.XX', '.XXXXXXX.', '..XXXXX..'],
  g_b: ['..XXXXX..', '.XXXXXXX.', 'XX....XXX', 'XX.XXX.XX', 'XX....XXX', 'XX.XXX.XX', 'XX....XXX', '.XXXXXXX.', '..XXXXX..'],
  g_x: ['..XXXXX..', '.XXXXXXX.', 'XX.XXX.XX', 'XXX.X.XXX', 'XXXX.XXXX', 'XXX.X.XXX', 'XX.XXX.XX', '.XXXXXXX.', '..XXXXX..'],
  g_cruz: ['..XXXXX..', '.XXXXXXX.', 'XX.XXX.XX', 'XXX.X.XXX', 'XXXX.XXXX', 'XXX.X.XXX', 'XX.XXX.XX', '.XXXXXXX.', '..XXXXX..'],
  g_y: ['..XXXXX..', '.XXXXXXX.', 'XX.XXX.XX', 'XXX.X.XXX', 'XXXX.XXXX', 'XXXX.XXXX', 'XXXX.XXXX', '.XXXXXXX.', '..XXXXX..'],
  g_circulo: ['..XXXXX..', '.XXXXXXX.', 'XXX...XXX', 'XX.XXX.XX', 'XX.XXX.XX', 'XX.XXX.XX', 'XXX...XXX', '.XXXXXXX.', '..XXXXX..'],
  g_cuadro: ['..XXXXX..', '.XXXXXXX.', 'XX.....XX', 'XX.XXX.XX', 'XX.XXX.XX', 'XX.XXX.XX', 'XX.....XX', '.XXXXXXX.', '..XXXXX..'],
  g_triangulo: ['..XXXXX..', '.XXXXXXX.', 'XXXX.XXXX', 'XXX.X.XXX', 'XXX.X.XXX', 'XX.XXX.XX', 'XX.....XX', '.XXXXXXX.', '..XXXXX..'],
  g_sur: ['...XXX...', '...X.X...', '...XXX...', 'XXX...XXX', 'X.X...X.X', 'XXX...XXX', '...XXX...', '...XXX...', '...XXX...'],
  g_este: ['...XXX...', '...X.X...', '...XXX...', 'XXX...XXX', 'X.X...XXX', 'XXX...XXX', '...XXX...', '...X.X...', '...XXX...'],
  g_oeste: ['...XXX...', '...X.X...', '...XXX...', 'XXX...XXX', 'XXX...X.X', 'XXX...XXX', '...XXX...', '...X.X...', '...XXX...'],
  g_norte: ['...XXX...', '...XXX...', '...XXX...', 'XXX...XXX', 'X.X...X.X', 'XXX...XXX', '...XXX...', '...X.X...', '...XXX...'],
  g_cruceta: ['...XXX...', '...X.X...', '...X.X...', 'XXXX.XXXX', 'X.......X', 'XXXX.XXXX', '...X.X...', '...X.X...', '...XXX...'],
  g_menu: ['XXXXXXXXX', 'X.......X', 'X.XXXXX.X', 'X.......X', 'X.XXXXX.X', 'X.......X', 'X.XXXXX.X', 'X.......X', 'XXXXXXXXX'],
  g_vista: ['XXXXXX...', 'X....X...', 'X..XXXXXX', 'X..X.X..X', 'X..X.X..X', 'XXXXXX..X', '...X....X', '...XXXXXX', '.........'],
  g_stick: ['..XXXXX..', '.X.....X.', 'X.......X', 'X..XXX..X', 'X..XXX..X', 'X..XXX..X', 'X.......X', '.X.....X.', '..XXXXX..']
};
function pix(nombre, k = 1) {
  const m = PIX[nombre], c = m[0].length, f = m.length;
  const s = svg('svg', { viewBox: `0 0 ${c} ${f}`, class: 'pix', 'aria-hidden': 'true' });
  s.style.width = `calc(var(--p) * ${c * k})`; s.style.height = `calc(var(--p) * ${f * k})`;
  m.forEach((fila, y) => [...fila].forEach((v, x) => { if (v === 'X') s.append(svg('rect', { x, y, width: 1, height: 1 })); }));
  return s;
}

/* tooltip expandible: el icono se abre hacia la derecha y muestra su nombre (ancho en pasos de 6, enteros) */
function tip(el, texto, icono) {
  el.classList.add('tip');
  el.append(h('span', { class: 'tip-ico' }, icono), h('span', { class: 'tip-txt', 'aria-hidden': 'true' }, texto));
  const medir = () => el.style.setProperty('--tw', Math.ceil(el.querySelector('.tip-txt').offsetWidth / 6) * 6 + 'px');
  el.addEventListener('pointerenter', medir); el.addEventListener('focus', medir);
  return el;
}

/* ---------- forma escalonada ---------- */
/* Rectángulo con un bisel corto: un píxel por peldaño. */
const ESQUINAS = {
  lisa: [[0, 0]],
  XS: [[0, 1], [1, 1], [1, 0]],
  S: [[0, 2], [1, 2], [1, 1], [2, 1], [2, 0]],
  M: [[0, 3], [1, 3], [1, 2], [2, 2], [2, 1], [3, 1], [3, 0]]
};
const ESQUINA_INTERIOR = { XS: 'lisa', S: 'XS', M: 'S' };

function esquinasDe(ancho, alto, paso, talla) {
  const esquina = ESQUINAS[talla].map(([x, y]) => [x * paso, y * paso]);
  return [
    esquina,
    esquina.map(([x, y]) => [ancho - y, x]),
    esquina.map(([x, y]) => [ancho - x, alto - y]),
    esquina.map(([x, y]) => [y, alto - x])
  ];
}
const recorteDe = puntos => 'polygon(' + puntos.map(([x, y]) => x + 'px ' + y + 'px').join(',') + ')';
const aRuta = pts => 'M' + pts.map(q => q.join(',')).join('L') + 'Z';

function marcoDe(ancho, alto, paso, talla) {
  const exterior = esquinasDe(ancho, alto, paso, talla).flat();
  const interior = esquinasDe(ancho - 2 * paso, alto - 2 * paso, paso, ESQUINA_INTERIOR[talla])
    .flat().map(([x, y]) => [x + paso, y + paso]);
  return { exterior, d: aRuta(exterior) + aRuta(interior) };
}

/* panel + lengüeta hasta su botón: un solo polígono (coordenadas locales del panel) */
function contornoUnido(panel, b, p) {
  const { w, h: alto } = panel;
  const [supIzq, supDer, infDer, infIzq] = esquinasDe(w, alto, p, 'M');
  const bx0 = b.x - panel.x, bx1 = bx0 + b.w, by1 = b.y + b.h - panel.y, y1 = alto;
  return [
    ...supIzq, ...supDer, ...infDer,
    [bx1 + 2 * p, y1], [bx1 + 2 * p, y1 + p], [bx1 + p, y1 + p], [bx1 + p, y1 + 2 * p], [bx1, y1 + 2 * p],
    [bx1, by1 - 3 * p], [bx1 - p, by1 - 3 * p], [bx1 - p, by1 - 2 * p], [bx1 - 2 * p, by1 - 2 * p], [bx1 - 2 * p, by1 - p], [bx1 - 3 * p, by1 - p], [bx1 - 3 * p, by1],
    [bx0 + 3 * p, by1], [bx0 + 3 * p, by1 - p], [bx0 + 2 * p, by1 - p], [bx0 + 2 * p, by1 - 2 * p], [bx0 + p, by1 - 2 * p], [bx0 + p, by1 - 3 * p], [bx0, by1 - 3 * p],
    [bx0, y1 + 2 * p], [bx0 - p, y1 + 2 * p], [bx0 - p, y1 + p], [bx0 - 2 * p, y1 + p], [bx0 - 2 * p, y1],
    ...infIzq
  ];
}

let nMascara = 0;
/* sombra dura de un cristal, sin filtro en el ancestro (rompería el desenfoque) */
function sombraDe(pts, ancho, alto) {
  const id = 'm' + (++nMascara);
  const d = aRuta(pts);
  return svg('svg', { class: 'sombra-v', width: ancho, height: alto },
    svg('mask', { id, maskUnits: 'userSpaceOnUse', x: 0, y: 0, width: ancho, height: alto + P * 2 },
      svg('rect', { width: ancho, height: alto + P * 2, fill: 'white' }), svg('path', { d, fill: 'black' })),
    svg('path', { d, transform: `translate(0 ${P})`, mask: `url(#${id})` }));
}

/* El trazo va sobre el borde con el doble de grosor: la mitad exterior la recorta el clip-path */
const observador = new ResizeObserver(es => es.forEach(({ target: e }) => trazar(e)));
function trazar(e) {
  const w = e.offsetWidth, al = e.offsetHeight;
  if (!w || !al) return;
  const lado = Math.min(w, al) / P;
  const talla = lado < 7 ? 'XS' : lado < 13 ? 'S' : 'M';
  const paso = Math.max(1, Math.min(P, Math.floor(Math.min(w, al) / 3)));
  const { exterior: puntos, d } = marcoDe(w, al, paso, talla);
  if (e.classList.contains('esc')) e.style.clipPath = recorteDe(puntos);
  e._marco.firstElementChild.setAttribute('d', d);
  if (e._sombra) {
    const nueva = sombraDe(puntos, w, al);
    nueva.style.left = e.offsetLeft + 'px';
    nueva.style.top = e.offsetTop + 'px';
    e._sombra.replaceWith(nueva);
    e._sombra = nueva;
  }
}
function esc(e, marcoSolo) {
  if (!marcoSolo) e.classList.add('esc');
  e._marco = svg('svg', { class: 'mk marco-pixel', width: '100%', height: '100%', 'aria-hidden': 'true' },
    svg('path', { 'fill-rule': 'evenodd' }));
  e.append(e._marco);
  observador.observe(e);
  return e;
}
const pieza = e => { esc(e); e.classList.add('pieza'); return e; };
function flotante(vidrio) {
  const s = svg('svg', { class: 'sombra-v' });
  vidrio._sombra = s; vidrio.classList.add('vidrio');
  esc(vidrio);
  return h('div', { class: 'flot' }, s, vidrio);
}
const boton = (attrs, ...hijos) => pieza(h('button', { type: 'button', ...attrs, class: 'bt ' + (attrs.class || '') }, ...hijos));
const campo = (attrs, ...hijos) => esc(h('div', { ...attrs, class: 'campo foco ' + (attrs.class || '') }, ...hijos));

/* #recarga (marco mientras se recargan los modpacks) lo muestra puente.js; aquí solo se anuncia al lector de pantalla */
new MutationObserver(() => { $('#recarga-txt').textContent = $('#recarga').hidden ? '' : 'Actualizando modpacks…'; })
  .observe($('#recarga'), { attributes: true, attributeFilter: ['hidden'] });

/* ---------- sonido ---------- */
/* Efectos: elementos Audio (en file:// no hay fetch). Música: Web Audio desde sonidos/musica-menu.js para que el bucle no tenga hueco.
   Los archivos ya traen su volumen relativo. */
let sonido = true;
try { sonido = localStorage.getItem('empi.sonido') !== 'no'; } catch (e) { /* sin almacenamiento */ }
const EFECTOS = {};
['abrir', 'apagar', 'arranque', 'aviso', 'bloqueado', 'carga-lista', 'cerrar', 'descarga-lista', 'error', 'foco', 'interruptor-off', 'interruptor-on', 'lanzar', 'notificacion', 'ok', 'pagina']
  .forEach(n => { const a = EFECTOS[n] = new Audio(`sonidos/${n}.wav`); a.preload = 'auto'; });
/* volumen: General × categoría; 100 = el volumen con el que vienen los archivos */
const CATEGORIAS = [ /* clave, rótulo, descripción, de fábrica */
  ['general', 'General', 'Todo lo que suena', 60],
  ['musica', 'Música', 'La música del menú', 40],
  ['interfaz', 'Interfaz', 'Foco, páginas, botones y ventanas', 40],
  ['juego', 'Arranque y juego', 'Abrir, cerrar y lanzar un juego', 60],
  ['avisos', 'Avisos', 'Errores, avisos y descargas', 60]
];
const CAT_DE = {
  foco: 'interfaz', pagina: 'interfaz', ok: 'interfaz', 'interruptor-on': 'interfaz', 'interruptor-off': 'interfaz', abrir: 'interfaz', cerrar: 'interfaz',
  arranque: 'juego', apagar: 'juego', lanzar: 'juego', 'carga-lista': 'juego',
  error: 'avisos', bloqueado: 'avisos', aviso: 'avisos', notificacion: 'avisos', 'descarga-lista': 'avisos'
};
const volumen = Object.fromEntries(CATEGORIAS.map(c => [c[0], c[3]]));
const enPaso = v => Math.max(0, Math.min(100, Math.round(v / 10) * 10));
try {
  const v = JSON.parse(localStorage.getItem('empi.volumen')) || {};
  for (const k of Object.keys(volumen)) if (Number.isFinite(v[k])) volumen[k] = enPaso(v[k]);
} catch (e) { /* sin almacenamiento */ }
const ganancia = cat => volumen.general / 100 * volumen[cat] / 100;
/* en uso: con el foco y sin ocultar ni minimizar. Sin esto no suena nada, aunque la ventana se vea */
let conFoco = true;
const enUso = () => conFoco && !document.hidden && document.hasFocus() && !document.body.classList.contains('minimizada');
const sonando = new Set();
function callarEfectos() { sonando.forEach(a => a.pause()); sonando.clear(); }
function crear(n) {
  const a = EFECTOS[n].cloneNode(); /* el clon no hereda el volumen */
  a.volume = ganancia(CAT_DE[n]);
  sonando.add(a); a.addEventListener('ended', () => sonando.delete(a));
  return a;
}
function tocar(n, vol) {
  /* cerrándose o cerrada solo suena el apagado */
  if (!sonido || !enUso() || n !== 'apagar' && (salida || document.body.classList.contains('cerrada'))) return Promise.resolve();
  const a = crear(n);
  if (vol != null) a.volume = vol;
  return a.play(); /* sin gesto previo la promesa se rechaza */
}
const efecto = n => { tocar(n).catch(() => {}); };
const alerta = n => { efecto(n); gestoCursor('c-alerta', 1400); };
const SON = {
  foco: () => efecto('foco'),
  pagina: () => efecto('pagina'),
  ok: () => { efecto('ok'); gestoCursor('c-bien', 900); },
  inter: si => efecto(si ? 'interruptor-on' : 'interruptor-off'),
  abrir: () => efecto('abrir'),
  cerrar: () => efecto('cerrar'),
  lanzar: () => efecto('lanzar'),
  carga: () => efecto('carga-lista'),
  error: () => alerta('error'),
  bloqueado: () => alerta('bloqueado'),
  aviso: () => alerta('aviso'),
  notificacion: () => efecto('notificacion'),
  descargaLista: () => efecto('descarga-lista'),
  apagar: () => efecto('apagar')
};
/* el arranque no puede sonar sin un gesto: si el navegador lo rechaza, sale con el primero mientras la entrada siga en pantalla */
let arranquePendiente = false, hayGesto = false;
const entradaEnPantalla = () => !!$('#negro') || $('#entrada').getAnimations().some(a => a.playState === 'running');
/* la música espera a que termine el arranque: nunca suenan encimados */
let musicaEspera = false, tArranque = 0, turno = 0;
function soltarMusica() { clearTimeout(tArranque); musicaEspera = false; arrancando = false; ajustarMusica(); }
const RESPIRO = 1200; /* silencio entre el sonido de inicio y la música */
let arrancando = false; /* un cambio de foco mientras abre no corta el sonido de inicio */
function arranque() {
  arranquePendiente = false;
  callarEfectos(); detenerMusica(); clearTimeout(tArranque);
  const t = ++turno;
  /* en la app lo pide ella con la ventana ya a la vista, así que no depende de quién tenga el foco */
  musicaEspera = sonido && (REAL || enUso());
  if (!musicaEspera) return;
  arrancando = REAL;
  let terminado = false;
  const a = crear('arranque'), fin = () => { if (t !== turno || terminado) return; terminado = true; clearTimeout(tArranque); tArranque = setTimeout(soltarMusica, RESPIRO); };
  a.addEventListener('ended', fin);
  a.play().then(() => { if (t === turno && !terminado) tArranque = setTimeout(fin, 3500); }, e => { if (t !== turno) return; arrancando = false; if (e.name === 'NotAllowedError') arranquePendiente = true; else soltarMusica(); });
}
window.cbArranque = () => arranque();

const MUSICA_VOL = .35;
const ac = window.AudioContext ? new AudioContext() : null;
let musica = null, pistaMusica = null, volMusica = 0;
if (ac) {
  const s = document.createElement('script');
  s.src = 'sonidos/musica-menu.js';
  s.onload = () => {
    const bin = atob(window.MUSICA_B64), bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    delete window.MUSICA_B64;
    ac.decodeAudioData(bytes.buffer).then(b => { pistaMusica = b; }, () => {});
  };
  document.head.append(s);
}
function volumenMusica() {
  if (!sonido || carga || salida || musicaEspera || document.body.classList.contains('cerrada')) return 0;
  const base = MUSICA_VOL * ganancia('musica');
  if (pantallaLauncher && pantallaLauncher.mant) return base * .2;
  return base * (dialogo || vistaDesc || pantallaLauncher ? .5 : 1); /* donde hay que leer, a la mitad */
}
function detenerMusica() {
  if (!musica) return;
  const m = musica, { fuente } = m, t = ac.currentTime;
  musica = null; volMusica = 0;
  rampa(m, 0, .05);
  fuente.stop(t + .06);
}
/* el volumen de la música se lleva aquí y no se le pregunta al navegador: en Zen/Firefox gain.value no sigue las
   rampas y la música entraba de golpe a todo volumen */
function rampa(m, v, dur) {
  const t = ac.currentTime, k = m.dur ? Math.min(1, (t - m.t0) / m.dur) : 1, ahora = m.de + (m.a - m.de) * k, g = m.gan.gain;
  g.cancelScheduledValues(0); g.setValueAtTime(ahora, t); g.linearRampToValueAtTime(v, t + dur);
  Object.assign(m, { de: ahora, a: v, t0: t, dur });
}
/* sin uso: fundido a cero y el contexto se suspende, así se reanuda en el mismo punto */
let pausada = false, tPausa = 0;
function ajustarMusica() {
  if (!pistaMusica) return;
  if (!enUso()) {
    if (ac.state !== 'running' || pausada || tPausa) return;
    if (musica) {
      rampa(musica, 0, .25);
      volMusica = 0;
    }
    tPausa = setTimeout(() => { tPausa = 0; if (!enUso()) { pausada = true; ac.suspend(); } }, 300);
    return;
  }
  clearTimeout(tPausa); tPausa = 0;
  if (pausada) { pausada = false; ac.resume().then(ajustarMusica, () => {}); return; }
  if (ac.state !== 'running' || !(hayGesto || !entradaEnPantalla())) return;
  const v = volumenMusica();
  if (!musica) {
    if (!v) return;
    const fuente = ac.createBufferSource(), gan = ac.createGain();
    fuente.buffer = pistaMusica; fuente.loop = true; gan.gain.value = 0;
    fuente.connect(gan); gan.connect(ac.destination); fuente.start();
    musica = { fuente, gan, de: 0, a: 0, t0: 0, dur: 0 };
  }
  if (v === volMusica) return;
  volMusica = v;
  rampa(musica, v, !musica.a && !musica.de ? 3 : v ? .6 : .3); /* la primera vez entra desde cero, despacio */
}
function cambioDeFoco() {
  if (!enUso() && !(arrancando && !document.hidden && !document.body.classList.contains('minimizada'))) { callarEfectos(); clearTimeout(tArranque); musicaEspera = false; arrancando = false; } /* el arranque cortado no vuelve */
  ajustarMusica();
}
addEventListener('blur', () => { conFoco = false; cambioDeFoco(); });
addEventListener('focus', () => { conFoco = true; cambioDeFoco(); });
document.addEventListener('visibilitychange', cambioDeFoco);
/* se llama desde cada clic, tecla o botón de mando (el mando solo no desbloquea el audio en Chrome) */
function audio() {
  if (navigator.userActivation && !navigator.userActivation.hasBeenActive) return;
  hayGesto = true;
  if (arranquePendiente) { arranquePendiente = false; if (entradaEnPantalla()) arranque(); else musicaEspera = false; }
  if (ac && ac.state === 'suspended' && !pausada) ac.resume().then(ajustarMusica, () => {});
  else ajustarMusica();
}

/* ---------- animación ---------- */
function anim(e, cuadros, o) {
  if (REDUCIDO.matches) {
    cuadros = cuadros.map(({ transform, clipPath, filter, ...r }) => ({ opacity: 1, ...r }));
    o = { duration: 120, easing: 'ease', fill: o.fill };
  }
  return e.animate(cuadros, o);
}

/* ---------- carátulas ---------- */
const imagenes = {};
const cargar = n => new Promise(res => { const i = new Image(); i.onload = i.onerror = () => res(); i.src = ruta(n); imagenes[n] = i; });

function semilla(t) { let x = 0x811c9dc5; for (const c of t) { x ^= c.charCodeAt(0); x = Math.imul(x, 0x01000193); } return x >>> 0; }
function mulberry(a) {
  return () => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
}
const BAYER = [[0, 8, 2, 10], [12, 4, 14, 6], [3, 11, 1, 9], [15, 7, 13, 5]];
const maestras = {};
function generar(j) {
  const c = document.createElement('canvas'); c.width = 40; c.height = 48;
  const g = c.getContext('2d'); g.imageSmoothingEnabled = false;
  const r = mulberry(semilla(j.nombre)), pal = PALETAS[j.pal];
  const px = (x, y, col, w = 1, al = 1) => { g.fillStyle = col; g.fillRect(Math.round(x), Math.round(y), w, al); };
  const disco = (cx, cy, rad, col) => { for (let y = -rad; y <= rad; y++) for (let x = -rad; x <= rad; x++) if (x * x + y * y <= rad * rad + rad * .6) px(cx + x, cy + y, col); };
  /* cielo: 4 franjas con tramado Bayer en las uniones */
  for (let y = 0; y < 48; y++) for (let x = 0; x < 40; x++) {
    let b = Math.floor(y / 10); const d = y % 10;
    if (d >= 7 && b < 3 && BAYER[y % 4][x % 4] / 16 < (d - 6) / 4) b++;
    px(x, y, pal[Math.min(3, b)]);
  }
  /* estrellas */
  const n = 18 + Math.floor(r() * 13);
  for (let i = 0; i < n; i++) {
    const x = Math.floor(r() * 40), y = Math.floor(r() * 26);
    px(x, y, pal[4]);
    if (r() < .2) { px(x - 1, y, pal[3], 3); px(x, y - 1, pal[3], 1, 3); px(x, y, pal[4]); }
  }
  /* astro */
  const ax = r() < .5 ? 9 + Math.floor(r() * 4) : 27 + Math.floor(r() * 4), ay = 9 + Math.floor(r() * 4);
  const tipo = ['luna', 'sol', 'planeta', 'cumulo'][Math.floor(r() * 4)];
  if (tipo === 'luna') { disco(ax, ay, 3, pal[4]); px(ax - 1, ay - 1, pal[3], 2, 2); px(ax + 1, ay + 1, pal[3]); }
  else if (tipo === 'sol') {
    for (let y = -6; y <= 6; y++) for (let x = -6; x <= 6; x++) { const d = Math.hypot(x, y); if (d > 3 && d < 6 && (x + y) % 2 === 0) px(ax + x, ay + y, pal[3]); }
    disco(ax, ay, 3, pal[4]);
  } else if (tipo === 'planeta') { disco(ax, ay, 4, pal[3]); px(ax - 2, ay - 2, pal[4], 3); px(ax - 7, ay + 1, pal[4], 15); px(ax - 3, ay, pal[2], 7); }
  else [[0, 0], [7, -3], [4, 5]].forEach(([dx, dy]) => { const x = ax + dx - 3, y = ay + dy; px(x, y - 2, pal[4], 1, 5); px(x - 2, y, pal[4], 5); px(x - 1, y - 1, pal[3], 3, 3); px(x, y, pal[4]); });
  /* terreno */
  if (j.escena !== 'vacia') {
    [[31, pal[2]], [36, pal[1]], [41, pal[0]]].forEach(([base, col], capa) => {
      const f1 = .12 + r() * .12, f2 = .3 + r() * .2, o1 = r() * 9, o2 = r() * 9;
      const rnd = Array.from({ length: 12 }, () => r());
      if (j.escena === 'ciudad' && capa < 2) {
        for (let x = 0; x < 40;) {
          const w = 3 + Math.floor(r() * 4), top = base - Math.floor(r() * 9);
          px(x, top, col, w, 48 - top);
          for (let y = top + 2; y < base + 4; y += 3) for (let k = x + 1; k < x + w - 1; k += 2) if (r() < .25) px(k, y, pal[4]);
          x += w;
        }
        return;
      }
      for (let x = 0; x < 40; x++) {
        const i = Math.floor(x / 4), t = (x % 4) / 4, ruidoV = rnd[i] * (1 - t) + rnd[i + 1] * t;
        let y = base + Math.sin(x * f1 + o1) * 3 + Math.sin(x * f2 + o2) * 1.6 + ruidoV * 3 - 2;
        if (j.escena === 'dunas') y = base + Math.sin(x * f1 * .55 + o1) * 4;
        if (j.escena === 'mar' && capa === 2) y = 40;
        y = Math.round(y);
        px(x, y, col, 1, 48 - y);
        if (capa === 2) px(x, y, pal[3]);
      }
      if (capa === 2 && j.escena === 'bosque') for (let x = 1; x < 40; x += 4 + Math.floor(r() * 3)) {
        const w = 3 + Math.floor(r() * 3), y = 36 + Math.floor(r() * 4);
        px(x, y, col, w, 8); px(x + 1, y - 1, col, w - 2); px(x + 1, y - 1, pal[3], w - 2);
      }
      if (capa === 2 && j.escena === 'mar') for (let i = 0; i < 16; i++) px(Math.floor(r() * 38), 42 + Math.floor(r() * 5), pal[r() < .5 ? 2 : 3], 2);
    });
  }
  /* emblema con contorno */
  const img = imagenes[j.emb];
  if (img && img.naturalWidth) {
    const t = document.createElement('canvas'); t.width = 16; t.height = 16;
    const tg = t.getContext('2d'); tg.imageSmoothingEnabled = false;
    tg.drawImage(img, 0, 0, 16, 16); tg.globalCompositeOperation = 'source-in'; tg.fillStyle = pal[0]; tg.fillRect(0, 0, 16, 16);
    const s = j.escena === 'vacia' ? 2 : 1, lado = 16 * s, x = 20 - lado / 2, y = Math.round(48 * .6) - lado / 2;
    [[-1, 0], [1, 0], [0, -1], [0, 1]].forEach(([dx, dy]) => g.drawImage(t, x + dx, y + dy, lado, lado));
    g.drawImage(img, x, y, lado, lado);
  }
  /* viñeta y brillo */
  px(0, 0, pal[0], 40); px(0, 47, pal[0], 40); px(0, 0, pal[0], 1, 48); px(39, 0, pal[0], 1, 48);
  g.globalAlpha = .12;
  for (let i = 0; i < 14; i++) px(3 + i, 16 - i, '#F7F3F5');
  g.globalAlpha = 1;
  return c;
}

/* el dibujo de un modpack fuera de su tarjeta: su icono; sin icono, la corona de Crownbit (nunca un emblema de ejemplo) */
const emblemaDe = j => j.icono || (j.real ? 'assets/' + j.real : j.emb ? ruta(j.emb) : CORONA);
function imagenDe(j) {
  const img = h('img', { class: emblemaDe(j) === CORONA ? 'corona' : null, src: emblemaDe(j), alt: '' });
  img.onerror = () => { img.onerror = null; img.className = 'corona'; img.src = CORONA; };
  return img;
}
/* banner del modpack en lugar de su nombre; si no carga, queda el nombre */
function bannerCarga(j, nombre) {
  if (!j.banner) return null;
  const img = h('img', { class: 'banner-carga', src: /^(https?|data|file):/.test(j.banner) ? j.banner : 'assets/' + j.banner, alt: j.nombre });
  img.onerror = () => img.replaceWith(nombre);
  return img;
}
function respaldo(j) {
  const pal = PALETAS[j.pal];
  const d = h('div', { class: 'arte' }, h('img', { class: 'emblema' + (j.emb ? '' : ' corona'), src: j.emb ? ruta(j.emb) : CORONA, alt: '' }));
  d.classList.add('lisa');
  d.style.setProperty('--t-g', `${pal[0]} 0, ${pal[1]} .45, ${pal[2]} 1`);
  pal.slice(0, 3).forEach((c, i) => d.style.setProperty('--c' + i, c));
  return d;
}
/* ancho: ancho en px del hueco, para escalar el lienzo por un entero */
/* el «icono de tarjeta», si existe, manda sobre el icono; ambos llenan la tarjeta */
function arte(j, ancho) {
  if (j.tarjeta || j.real) {
    const img = h('img', { class: 'real', src: 'assets/' + (j.tarjeta || j.real), alt: '' });
    const d = h('div', { class: 'arte' }, img);
    img.onerror = () => d.replaceWith(respaldo(j));
    return d;
  }
  if (j.escena === 'respaldo') return respaldo(j);
  const m = maestras[j.id] || (maestras[j.id] = generar(j));
  const c = document.createElement('canvas'); c.width = 40; c.height = 48; c.getContext('2d').drawImage(m, 0, 0);
  const k = Math.ceil(ancho / 40);
  c.style.width = 40 * k + 'px'; c.style.height = 48 * k + 'px';
  return h('div', { class: 'arte' }, c);
}
const cara = (j, ancho) => esc(h('div', { class: 'cara' }, arte(j, ancho)));

/* ---------- estado ---------- */
/* Lo que persiste entre visitas: recientes, favoritos y los Java instalados. */
const CLAVE = 'empi.pixel.v1';
const EJEMPLOS = { favs: ['panolis', 'fulgur'], recientes: ['trworld', 'empanada', 'ceniza-boreal', 'panolis'], java: [21] };
const PRIMER_USO = { favs: [], recientes: [], java: [21] };
const copia = o => JSON.parse(JSON.stringify(o));
let guardado;
try { guardado = JSON.parse(localStorage.getItem(CLAVE)); } catch (e) { /* sin almacenamiento */ }
guardado = Object.assign(copia(PRIMER_USO), guardado);
const RECIENTES = guardado.recientes;
JUEGOS.forEach(j => j.fav = guardado.favs.includes(j.id));
function guardar() { try { localStorage.setItem(CLAVE, JSON.stringify(guardado)); } catch (e) { /* sin almacenamiento */ } }

const MAS = '+';
const estado = {
  foco: MAS, detalle: false, panel: null, sel: null, pagina: 0, busqueda: '',
  pestAjustes: 'cuenta', packAjustes: null, grupo: 'Todos', buscaMod: '', verMods: false,
  version: {}, usarActual: {} /* clave `${juego}:${versión}` → true si eligió «Actual» */, cuentas: ['Empi_Ty', 'Ty_Alt', 'Pan_Olis', 'Fulgur_Fan', 'Ceniza_B'], cuenta: 'Empi_Ty', nuevaCuenta: false
};
const VERS0 = Object.fromEntries(JUEGOS.map(j => [j.id, copia(j.versiones)])); /* instalado / actualización de la demo, para «Reiniciar» */
let DESCS = [];            /* cola de descargas */
let vistaDesc = null;     /* pantalla completa de descarga visible */
let FALLO = null;         /* 'red' | 'servidor' | 'espacio': lo arma la barra #sim */
let pantallaLauncher = null;
const LAUNCHER = { v: '4.0.0', nueva: null, obligatoria: false, mant: null };
const version = j => j.versiones.find(v => v.id === estado.version[j.id]) || j.versiones[0];
let forzado = null; /* ficha de un juego que no está en la fila */
/* máx. 5: primero los anclados, luego los recientes; con menos de 5 queda «Agregar versión» a la derecha */
/* Lugares de la fila: 1 centro, 2 derecha, 3 izquierda, 4 extremo derecho, 5 extremo izquierdo.
   El centro es lo último jugado. Los favoritos (hasta 3 visibles, los más recientes) ocupan los lugares de afuera
   hacia adentro y solo compiten entre ellos; el resto va por recencia. De izquierda a derecha: 5 · 3 · 1 · 2 · 4. */
let centroPendiente = null; /* favorito nuevo sin jugar: se queda en el centro, listo para jugar, hasta que juegues otro */
function lugares() {
  const favs = guardado.favs, rec = RECIENTES, esFav = id => favs.includes(id);
  const rango = id => { const k = rec.indexOf(id); return k >= 0 ? k : 1e6 + (favs.length - favs.indexOf(id)); };
  const ordenadosFav = [...favs].sort((a, b) => rango(a) - rango(b));
  const c = centroPendiente || rec[0] || ordenadosFav[0] || null;
  const favFuera = ordenadosFav.filter(id => id !== c).slice(0, 3 - (c && esFav(c) && c !== centroPendiente ? 1 : 0));
  const normales = rec.filter(id => id !== c && !esFav(id));
  const slotsF = [3, 4, 5].slice(3 - favFuera.length), libres = [2, 3, 4, 5].filter(n => !slotsF.includes(n));
  const m = { 1: c };
  favFuera.forEach((id, k) => { m[slotsF[k]] = id; });
  normales.forEach((id, k) => { if (libres[k]) m[libres[k]] = id; });
  return m;
}
function filaIds() {
  const m = lugares(), packs = [5, 3, 1, 2, 4].map(n => m[n]).filter(Boolean);
  /* con la fila llena (5) no hace falta el «+»: Todos sigue en la barra */
  const ids = packs.length >= 5 ? packs : [MAS, ...packs];
  if (forzado && !ids.includes(forzado)) ids.push(forzado);
  return ids;
}
const juegosFila = () => filaIds().filter(id => id !== MAS);
const focoInicial = () => lugares()[1] || filaIds()[1] || MAS;
const actual = () => {
  if (estado.panel === 'todos' && estado.sel) return juego(estado.sel);
  return estado.foco === MAS ? null : juego(estado.foco);
};
const javaDe = j => j.java || 21;
const javaHay = j => REAL || cfg(j.id).java.startsWith('Personalizado') || guardado.java.includes(javaDe(j));
const ajustesDe = {};
function cfg(id) {
  return ajustesDe[id] || (ajustesDe[id] = {
    ancho: '1280', alto: '720', completa: false, conectar: true, separar: true, memoria: id === 'panolis' ? 6 : 4,
    java: `Java ${javaDe(juego(id))} (recomendado)`, auto: true, args: '-XX:+UseG1GC -XX:MaxGCPauseMillis=50', env: [['__GL_THREADED_OPTIMIZATIONS', '1']],
    mods: Object.fromEntries(MODS.map(m => [m[0], m[3]]))
  });
}

/* ---------- fondo y logo del modpack ---------- */
const fondos = {};
/* paisaje de ejemplo: hace de «fondo de la instancia» */
function fondoDe(j) {
  if (!j || !j.fondo) return null;
  if (typeof j.fondo === 'string') return /^(https?|data|file):/.test(j.fondo) ? j.fondo : 'assets/' + j.fondo;
  if (fondos[j.id]) return fondos[j.id];
  const c = document.createElement('canvas'); c.width = 192; c.height = 192;
  const g = c.getContext('2d'), r = mulberry(semilla(j.id + 'fondo')), pal = PALETAS[j.pal];
  const cielo = g.createLinearGradient(0, 0, 0, 192);
  cielo.addColorStop(0, pal[0]); cielo.addColorStop(.45, pal[1]); cielo.addColorStop(.75, pal[2]); cielo.addColorStop(1, pal[3]);
  g.fillStyle = cielo; g.fillRect(0, 0, 192, 192);
  g.fillStyle = pal[4];
  for (let i = 0; i < 90; i++) g.fillRect(r() * 192 | 0, r() * 100 | 0, 1, 1);
  g.beginPath(); g.arc(30 + r() * 130, 30 + r() * 30, 9 + r() * 7, 0, 7); g.fill();
  [[pal[2], 112, 30], [pal[1], 134, 26], [pal[0], 156, 22]].forEach(([col, base, alto]) => {
    g.fillStyle = col; let y = base;
    for (let x = 0; x < 192; x += 4) { y = Math.max(base - alto, Math.min(base + 10, y + (r() - .5) * 14)); g.fillRect(x, y | 0, 4, 192); }
  });
  return (fondos[j.id] = c.toDataURL());
}
let fondoActual;
function pintarFondo(j) {
  const clave = j ? j.id : '';
  const caja = $('#fondo');
  if (clave === fondoActual && caja.firstChild) return;
  fondoActual = clave;
  const url = fondoDe(j);
  const capa = h('div', { class: 'capa' + (url ? '' : ' gris') });
  if (url) capa.style.backgroundImage = `url(${JSON.stringify(url)})`;
  caja.append(capa);
  capa.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 320, easing: 'ease' });
  [...caja.children].slice(0, -1).forEach(x => setTimeout(() => x.remove(), 340));
}
/* logo opcional, sin rectángulo de banner: solo en la ficha y en la carga */
function logo(j, alto) {
  if (!j.logo) return null;
  const c = document.createElement('canvas'), g = c.getContext('2d'), fuente = '96px "Jersey 10", monospace';
  g.font = fuente;
  c.width = Math.ceil(g.measureText(j.nombre).width) + 24; c.height = 108;
  g.font = fuente; g.textBaseline = 'middle'; g.lineJoin = 'round';
  g.lineWidth = 10; g.strokeStyle = '#141116'; g.strokeText(j.nombre, 8, 50);
  g.fillStyle = PALETAS[j.pal][2]; g.fillText(j.nombre, 13, 59);
  const t = g.createLinearGradient(0, 20, 0, 80); t.addColorStop(0, '#F7F3F5'); t.addColorStop(1, PALETAS[j.pal][4]);
  g.fillStyle = t; g.fillText(j.nombre, 8, 50);
  c.className = 'logo'; c.setAttribute('role', 'img'); c.setAttribute('aria-label', j.nombre);
  c.style.height = alto + 'px';
  return c;
}

/* ---------- geometría ---------- */
function geo() {
  if (VERTICAL) return geoVertical();
  const c = COMPACTO;
  const m = c ? 40 : 80, ybar = H - (c ? 104 : 152), alto = c ? 56 : 72;
  /* el botón de versión se estira hasta que quepa el rótulo más largo de la biblioteca (letra mono: ancho fijo); igual para todos, así la barra no salta */
  const largo = Math.max(...JUEGOS.flatMap(j => j.versiones.map(x => ((j.versiones.length > 1 ? x.nombre + ' ' : '') + x.v.replace(' beta', '')).length)));
  const jw = c ? 256 : 320, vw = Math.max(c ? 176 : 220, Math.ceil(largo * (c ? 8.4 : 9.6)) + (c ? 72 : 104)), t = alto;
  const jx = (W - jw) / 2;
  const vx = jx - 16 - vw, favx = jx + jw + 16;
  const par = Math.max(0, vw - 32 - t * 3); /* lo que falta a la derecha para que la barra quede centrada */
  const botones = {
    novedades: { x: vx - 48 - t, w: t },
    version: { x: vx, w: vw }, jugar: { x: jx, w: jw }, favorito: { x: favx, w: t },
    todos: { x: favx + t + 48 + par, w: t }, galeria: { x: favx + t * 2 + 64 + par, w: t }, ajustes: { x: favx + t * 3 + 80 + par, w: t }
  };
  for (const b of Object.values(botones)) { b.y = ybar; b.h = alto; }
  const top = c ? 88 : 136, pw = Math.min(1440, W - 2 * m);
  return {
    m, ybar, botones,
    bw: c ? 240 : 400, bh: c ? 288 : 480, cy: Math.round(H * (c ? .44 : .45)),
    saltos: c ? [0, 234, 438] : [0, 390, 730], ev: .75, giro: 32,
    detY: top, avisoY: ybar - 56,
    panel: { x: Math.round((W - pw) / 2), y: top, w: pw, h: ybar - (c ? 24 : 32) - top }
  };
}
/* monitor en vertical: tarjeta grande, JUGAR debajo y los botones de sección al pie */
function geoVertical() {
  const m = 40, bw = Math.round(Math.min(W * .66, (H - 800) / 1.2)), bh = Math.round(bw * 1.2);
  const cy = Math.round(H * .43), jy = cy + bh / 2 + 56, pie = H - 176, t = 112, hueco = Math.round((W - 2 * m - t * 4) / 3);
  const bx = (W - bw) / 2;
  const botones = {
    jugar: { x: bx, w: bw, y: jy, h: 120 },
    version: { x: bx, w: bw - 96 - 16, y: jy + 144, h: 80 },
    favorito: { x: bx + bw - 96, w: 96, y: jy + 144, h: 80 }
  };
  ['novedades', 'todos', 'galeria', 'ajustes'].forEach((n, i) => botones[n] = { x: m + i * (t + hueco), w: t, y: pie, h: t });
  return {
    m, ybar: jy, botones, bw, bh, cy,
    saltos: [0, Math.round(bw * .94 + 24), Math.round(bw * 1.8)], ev: .85, giro: 24,
    detY: 128, avisoY: pie - 72,
    panel: { x: 24, y: 128, w: W - 48, h: pie - 32 - 128 }
  };
}

/* Cara de skin 8x8 de ejemplo, distinta por cuenta (en el launcher real se baja del skin: mc-heads.net/avatar/<uuid>) */
const CARAS = {
  Empi_Ty: ['HHHHHHHH', 'HHHHHHHH', 'HSSSSSSH', 'SSSSSSSS', 'SWESSEWS', 'SSSssSSS', 'SSMMMMSS', 'SSSSSSSS'],
  Ty_Alt: ['HHHHHHHH', 'HHSSSSHH', 'HSSSSSSH', 'SSSSSSSS', 'SWWSSWWS', 'SSSssSSS', 'SSSMMSSS', 'SSSSSSSS']
};
const CARA_PAL = [
  { H: '#3B1E1A', S: '#F0B080', s: '#C46A3C', W: '#F7F3F5', E: '#8E2468', M: '#7A3A26' },
  { H: '#E8C15A', S: '#E8A98A', s: '#B9684A', W: '#F7F3F5', E: '#2B6FB5', M: '#8E3B3B' },
  { H: '#C2411F', S: '#F6D2B8', s: '#D99A78', W: '#F7F3F5', E: '#2E8B57', M: '#9A4A4A' },
  { H: '#202028', S: '#8D5A3C', s: '#5F3A24', W: '#F7F3F5', E: '#1D1D1D', M: '#4A2616' },
  { H: '#D63D9E', S: '#F0B080', s: '#C46A3C', W: '#F7F3F5', E: '#3B1E1A', M: '#7A3A26' }
];
const CARA_BASE = ['HHHHHHHH', 'HHHHHHHH', 'HSSSSSSH', 'SSSSSSSS', 'SWESSEWS', 'SSSssSSS', 'SSMMMMSS', 'SSSSSSSS'];
function caraDe(nombre, cls) {
  const lienzo = h('canvas', { width: 8, height: 8, class: cls });
  const g = lienzo.getContext('2d');
  let n = 0; for (const ch of nombre) n = (n * 31 + ch.charCodeAt(0)) >>> 0;
  const col = CARA_PAL[n % CARA_PAL.length], filas = CARAS[nombre] || CARA_BASE;
  filas.forEach((f, y) => [...f].forEach((v, x) => { g.fillStyle = col[v]; g.fillRect(x, y, 1, 1); }));
  return lienzo;
}
/* ---------- cabecera ---------- */
let elHora, elFecha;
function pintarCab() {
  const av = caraDe(estado.cuenta || 'Empi_Ty', 'avatar');
  const marcoAv = h('div', { class: 'sombra' }, h('div', { class: 'esc' }, av));
  elHora = h('div', { class: 'hora' }); elFecha = h('small');
  const bSon = boton({ 'aria-label': sonido ? 'Silenciar' : 'Activar sonido', 'aria-pressed': String(!sonido), id: 'b-sonido', onclick: () => ponerSonido(!sonido) }, ico(sonido ? 'ui/sonido' : 'ui/silencio'));
  const ind = DESCS.length && !vistaDesc && !pantallaLauncher ? indicadorDesc() : null;
  const enJuego = jugando && !carga ? boton({ class: 'en-juego', 'aria-label': `Jugando ${jugando.nombre}. Ver o cerrar Minecraft`, onclick: volverAJuego }, ico('ui/jugar', 'ico2'), h('span', {}, `Jugando ${jugando.nombre}`)) : null;
  $('#cab').replaceChildren(
    h('div', { class: 'quien' }, marcoAv, h('div', {}, h('b', {}, estado.cuenta || 'Sin sesión'), h('small', {}, estado.cuenta ? (window.etiquetaCuenta?.(estado.cuenta) || 'Cuenta de Microsoft') : 'Añade una cuenta en Ajustes'))),
    h('div', { class: 'reloj' }, enJuego, ind, elHora, elFecha, botonLauncher(), bSon, h('span', { class: 'hueco', 'aria-hidden': 'true' }))); /* hueco: ahí va el botón de 3 puntos (#ventana) */
  reloj();
}
function reloj() {
  const d = new Date();
  elHora.textContent = d.toLocaleTimeString('es-ES', { hour: '2-digit', minute: '2-digit' });
  elFecha.textContent = d.toLocaleDateString('es-ES', { weekday: 'short', day: 'numeric', month: 'short' }).replace(/[.,]/g, '');
}
function ponerSonido(si) {
  sonido = si;
  try { localStorage.setItem('empi.sonido', si ? 'si' : 'no'); } catch (e) { /* sin almacenamiento */ }
  if (!si) { callarEfectos(); musicaEspera = false; arranquePendiente = false; }
  if (si) { audio(); SON.inter(true); }
  pintarCab();
  if (estado.panel === 'ajustes' && estado.pestAjustes === 'sonido') {
    const dentro = panelEl.querySelector('.hoja').contains(document.activeElement);
    pintarAjustes();
    if (dentro) panelEl.querySelector('.hoja .interruptor').focus({ preventScroll: true });
  }
}
window.cbVolver = m => {
  if (m && m.rapido) { /* se cerró Minecraft: la misma entrada de siempre, pero corta */
    if (carga && carga.real) { quitarCarga(); UI.forEach(s => { $(s).getAnimations().forEach(a => a.cancel()); $(s).inert = false; }); colocarFila(true); }
    document.body.classList.remove('cerrada'); terminarEntrada(); entrada(true); reanudarDescargas(); return;
  }
  if (!document.body.classList.contains('cerrada')) return; document.body.classList.remove('cerrada'); entrada(); reanudarDescargas(); };
/* salida: las tarjetas suben y la pantalla se cierra en una línea rosa (<1 s, se salta con un clic) */
let salida = null;
function salir() {
  cerrarMenu(); cancelarPendiente(); terminarEntrada();
  /* se corta todo: queda solo el sonido de apagado */
  turno++; clearTimeout(tArranque); musicaEspera = false; arranquePendiente = false; arrancando = false;
  detenerMusica(); callarEfectos();
  /* en la app, la ventana no se cierra hasta que el apagado termina de sonar (tope 2,5 s) */
  let apagado = null;
  if (REAL && sonido && !document.body.classList.contains('minimizada')) {
    const a = crear('apagar');
    apagado = new Promise(listo => { const ya = () => { apagado = null; listo(); }; a.addEventListener('ended', ya); setTimeout(ya, 2500); a.play().catch(ya); });
  } else SON.apagar();
  const velo = $('#carga');
  const linea = h('b');
  const telon = h('div', { id: 'telon' }, linea);
  escenario.append(telon);
  const tEsc = setTimeout(() => document.body.classList.add('saliendo'), 300); /* fuera del iris es transparente: se ve el "escritorio" */
  const anims = Object.values(bloques).map((b, i) => anim(b.querySelector('.revelado'), [{ transform: 'none', opacity: 1 }, { transform: `translateY(${-H}px)`, opacity: 1 }], { duration: 340, delay: i * 40, easing: E.crece, fill: 'forwards' }));
  ['#cab', '#barra', '#pildora'].forEach(s => anims.push(anim($(s), [{ opacity: 1 }, { opacity: 0 }], { duration: 200, fill: 'forwards', easing: E.sale })));
  /* iris: párpados que se juntan hacia el centro y luego la franja se cierra a los lados; fuera de ella, transparente */
  const banda = 'calc(50% - 3px)';
  const fin = escenario.animate([
    { clipPath: 'inset(0 0 0 0)', easing: E.crece },
    { clipPath: `inset(${banda} 0 ${banda} 0)`, offset: .54, easing: E.cajon },
    { clipPath: `inset(${banda} 50% ${banda} 50%)` }
  ], { duration: 580, delay: 320, fill: 'both' });
  anims.push(fin);
  anims.push(linea.animate([{ opacity: 0 }, { opacity: 0, offset: .5 }, { opacity: 1, offset: .56 }, { opacity: 1 }], { duration: 580, delay: 320, fill: 'both' }));
  const cerrado = () => {
    if (!salida) return;
    if (apagado) { apagado.then(cerrado); return; }
    salida = null; fin.onfinish = null;
    if (pantallaLauncher) { quitarVistaYa(); UI.forEach(s => { $(s).getAnimations().forEach(a => a.cancel()); $(s).inert = false; }); }
    telon.remove(); anims.forEach(a => a.cancel());
    clearTimeout(tEsc); document.body.classList.remove('saliendo');
    document.body.classList.add('cerrada');
    if (REAL) { nativo({ t: 'cerrar', modo: modoCierre }); return; } /* si la app se queda en la bandeja, cbVolver la reabre */
    const volver = boton({ onclick: () => { document.body.classList.remove('cerrada'); velo.hidden = true; velo.replaceChildren(); entrada(); if (mantActiva(LAUNCHER.mant)) pantallaMantGlobal(); else if (LAUNCHER.obligatoria) launcherObligatorio(); else reanudarDescargas(); } }, 'Volver a abrir');
    velo.replaceChildren(h('div', { class: 'velo' }), h('div', { class: 'centro-carga' }, h('img', { class: 'corona', src: CORONA, alt: '' }), h('h2', {}, 'Crownbit se ha cerrado'), h('p', { class: 'tenue' }, 'Simulación: aquí se cerraría la ventana de Crownbit.'), volver));
    velo.hidden = false;
    velo.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 220, easing: 'ease' });
    volver.focus({ preventScroll: true });
  };
  salida = cerrado;
  fin.onfinish = cerrado;
}

let tAviso;
function avisar(texto) {
  const a = $('#avisillo');
  a.replaceChildren(h('span', {}, texto));
  a.style.top = geo().avisoY + 'px';
  a.classList.add('ver');
  clearTimeout(tAviso); tAviso = setTimeout(() => a.classList.remove('ver'), 2200);
}

/* ---------- fila ---------- */
/* Tira lineal. posV es la posición continua (en tarjetas): la arrastra el puntero y la asienta un resorte. */
const bloques = {};
let posV = 0, velV = 0, rafV = 0;
const marcaDe = (id, g) => `${g.bw}x${g.bh}${id !== MAS && juego(id).fav ? 'f' : ''}${id !== MAS ? sufijoEstado(juego(id)) : ''}`;
function bloqueNuevo(id, g) {
  const mas = id === MAS, j = mas ? null : juego(id);
  const c = mas ? esc(h('div', { class: 'cara cara-mas' }, h('span', { class: 'cruz' }), h('span', {}, 'Agregar versión'))) : cara(j, g.bw);
  const b = h('button', { type: 'button', class: 'bloque' + (mas ? ' mas' : ''), 'data-id': id, 'aria-label': mas ? 'Agregar versión' : j.nombre + etiquetaEstado(j) },
    h('div', { class: 'revelado' }, h('div', { class: 'halo' }, h('div', { class: 'sombra' }, c))));
  if (j && j.fav) c.append(marcaFav());
  if (j) marcasEstado(c, j);
  b._cara = c; b._marca = marcaDe(id, g);
  b.style.width = g.bw + 'px'; b.style.height = g.bh + 'px';
  b.addEventListener('click', e => clicBloque(id, e));
  if (!mas) b.addEventListener('contextmenu', e => { e.preventDefault(); e.stopPropagation(); cancelarPendiente(); menuJuego(id, e); });
  return b;
}
function pintarFila(animar) {
  const g = geo(), ids = filaIds(), fila = $('#fila');
  const antes = {}, salen = [], entran = [];
  if (animar) for (const [id, b] of Object.entries(bloques)) antes[id] = getComputedStyle(b).transform;
  if (!ids.includes(estado.foco)) estado.foco = ids[Math.max(0, Math.min(ids.length - 1, Math.round(posV)))];
  for (const [id, b] of Object.entries(bloques)) if (!ids.includes(id) || b._marca !== marcaDe(id, g)) { if (animar && !ids.includes(id)) salen.push(b); else b.remove(); delete bloques[id]; }
  ids.forEach(id => { if (!bloques[id]) { fila.append(bloques[id] = bloqueNuevo(id, g)); entran.push(id); } });
  colocarFila(true);
  if (!animar) return;
  /* las que se van caen por abajo; las nuevas entran desde abajo; las demás se hacen a un lado */
  /* por encima de la que ocupa su sitio, y acelerando: si no, la tapan y parece que desaparece sin más */
  salen.forEach(b => { b.style.pointerEvents = 'none'; b.style.zIndex = 11; const op = b.style.opacity || 1; anim(b, [{ translate: '0 0', opacity: op }, { opacity: op, offset: .6 }, { translate: '0 420px', opacity: 0 }], { duration: 440, easing: 'cubic-bezier(.45,0,.8,.45)', fill: 'forwards' }).onfinish = () => b.remove(); });
  ids.forEach(id => { if (antes[id] && !entran.includes(id) && bloques[id]) flip(bloques[id], antes[id], 380); });
  entran.forEach(id => { if (id !== MAS) anim(bloques[id], [{ translate: '0 360px', opacity: 0 }, { translate: '0 0', opacity: 1 }], { duration: 440, delay: 80, easing: E.llega, fill: 'backwards' }); });
}
function transformDe(d, g) {
  const a = Math.abs(d), s = g.saltos;
  const dx = Math.sign(d) * (a <= 1 ? s[1] * a : s[1] + (s[2] - s[1]) * (a - 1));
  const escala = 1 - (1 - g.ev) * Math.min(a, 1);
  /* cada lado se inclina al revés; la velocidad del dedo exagera un poco la inclinación */
  const giro = REDUCIDO.matches ? 0 : -Math.max(-1, Math.min(1, d)) * (g.giro + Math.min(14, Math.abs(velV) * 3));
  return `translate(${W / 2 + dx - g.bw / 2}px,${g.cy - g.bh / 2}px) perspective(1100px) rotateY(${giro}deg) scale(${escala})`;
}
function pintarPosicion() {
  const g = geo();
  filaIds().forEach((id, i) => {
    const b = bloques[id];
    if (!b) return;
    const d = i - posV, a = Math.abs(d), centro = id === estado.foco;
    let t = transformDe(d, g), op = a <= 2 ? 1 : Math.max(0, 1 - (a - 2) * 2);
    if (estado.detalle) {
      if (!centro || VERTICAL) op = 0;
      else t = `translate(${g.m}px,${g.detY}px) perspective(1100px) rotateY(0deg) scale(1)`;
    }
    b.style.transform = t; b.style.opacity = op; b.style.pointerEvents = op > .5 ? '' : 'none';
    b.tabIndex = centro ? 0 : -1; b.style.zIndex = 10 - Math.round(a * 2);
    b.classList.toggle('centro', centro);
    b._cara.classList.toggle('sel', centro);
  });
}
/* ya: sin resorte (primer dibujo, redimensionar, ficha) */
function colocarFila(ya) {
  const g = geo(), ids = filaIds(), f = Math.max(0, ids.indexOf(estado.foco));
  cancelAnimationFrame(rafV);
  if (ya || REDUCIDO.matches || estado.detalle) { posV = f; velV = 0; pintarPosicion(); }
  else {
    let antes = performance.now();
    const paso = t => {
      let dt = Math.max(0, Math.min(.05, (t - antes) / 1000)); antes = t;
      for (; dt > 0; dt -= .008) {
        const s = Math.min(dt, .008);
        velV += (-260 * (posV - f) - 30 * velV) * s; posV += velV * s;
      }
      if (Math.abs(posV - f) < .001 && Math.abs(velV) < .02) { posV = f; velV = 0; pintarPosicion(); return; }
      pintarPosicion(); rafV = requestAnimationFrame(paso);
    };
    pintarPosicion(); rafV = requestAnimationFrame(paso);
  }
  const pil = $('#pildora');
  pil.style.top = (g.cy - g.bh / 2 - (COMPACTO ? 36 : VERTICAL ? 72 : 48) - 16) + 'px';
  pil.style.opacity = estado.detalle ? 0 : 1;
  anunciarFoco();
}
function anunciarFoco() {
  const j = estado.foco === MAS ? null : juego(estado.foco);
  ponerPildora(j ? j.nombre : juegosFila().length ? 'Agregar versión' : 'Empieza aquí');
  pintarFondo(j);
}
let pilTexto, tPil;
function ponerPildora(t) {
  if (!pilTexto) { pilTexto = h('span', {}, t); $('#pildora').replaceChildren(flotante(h('div', {}, pilTexto))); return; }
  clearTimeout(tPil);
  if (pilTexto.textContent === t) { pilTexto.classList.remove('fuera'); return; }
  pilTexto.classList.add('fuera');
  tPil = setTimeout(() => { pilTexto.textContent = t; pilTexto.classList.remove('fuera'); }, 100);
}
function enfocar(id) {
  if (estado.foco === id || estado.detalle) return;
  estado.foco = id; SON.foco(); colocarFila(); actualizarBarra();
  if (document.activeElement && document.activeElement.classList.contains('bloque')) bloques[id].focus({ preventScroll: true });
}
function mover(d) {
  cancelarPendiente();
  const ids = filaIds(), i = ids.indexOf(estado.foco) + d;
  if (ids[i]) enfocar(ids[i]);
}

/* ---------- clic: espera 280 ms antes de abrir la ficha; el doble clic lanza ---------- */
const ESPERA = 280;
let recienEnfocada = { id: null, t: 0 };
let pendiente = null, abierto = null, primerClic = { id: null, t: 0 };
function cancelarPendiente() {
  if (!pendiente) return;
  clearTimeout(pendiente.t);
  if (bloques[pendiente.id]) bloques[pendiente.id].classList.remove('esperando');
  pendiente = null;
}
function clicBloque(id, e) {
  if (estado.detalle) { cerrarDetalle(); return; }
  if (id === MAS) { cancelarPendiente(); enfocar(MAS); abrirPanel('todos'); return; }
  if (!e.detail) { enfocar(id); abrirDetalle(); return; } /* teclado */
  /* una tarjeta que no está enfocada solo se enfoca (también con doble clic); abrir o lanzar exige que ya lo estuviera */
  if (id !== estado.foco) { cancelarPendiente(); enfocar(id); recienEnfocada = { id, t: performance.now() }; return; }
  if (recienEnfocada.id === id && performance.now() - recienEnfocada.t < 600) return;
  if (pendiente && pendiente.id === id) { cancelarPendiente(); enfocar(id); lanzar(id); return; }
  cancelarPendiente(); /* otra tarjeta: la anterior ya no se abre */
  const datos = { id, t0: performance.now(), x: e.clientX, y: e.clientY };
  bloques[id].classList.add('esperando');
  const vence = () => {
    /* botón aún pulsado sin arrastrar: puede ser el segundo clic de un doble clic lento */
    if (arrastre && !arrastre.activo) { datos.t = setTimeout(vence, 60); return; }
    cancelarPendiente();
    if (estado.panel || carga || arrastre) return;
    enfocar(id); abrirDetalle(); abierto = datos;
  };
  datos.t = setTimeout(vence, ESPERA);
  pendiente = datos;
}

/* ---------- arrastre de la fila, como el cambio de apps del móvil ---------- */
let arrastre = null, ignorarClic = false;
escenario.addEventListener('pointerdown', e => {
  ignorarClic = false;
  if (e.button !== 0 || !e.isPrimary || arrastre || estado.panel || estado.detalle || carga || vistaDesc || pantallaLauncher || dialogo || menus.length) return;
  if (e.target !== escenario && !e.target.closest('#fila,#fondo,#pildora')) return;
  cancelAnimationFrame(rafV);
  arrastre = { id: e.pointerId, x0: e.clientX, p0: posV, activo: false, muestras: [[e.timeStamp, posV]] };
});
addEventListener('pointermove', e => {
  if (!arrastre || e.pointerId !== arrastre.id) return;
  const dx = (e.clientX - arrastre.x0) / ESCALA;
  if (!arrastre.activo) {
    if (Math.abs(dx) < 6) return;
    arrastre.activo = true; cancelarPendiente();
    try { escenario.setPointerCapture(e.pointerId); } catch (x) { /* puntero ya suelto */ }
    escenario.classList.add('arrastrando');
    getSelection().removeAllRanges();
  }
  const g = geo(), max = filaIds().length - 1;
  let p = arrastre.p0 - dx / g.saltos[1];
  if (p < 0) p *= .3; else if (p > max) p = max + (p - max) * .3;
  const [t0, p0] = arrastre.muestras[arrastre.muestras.length - 1];
  velV = velV * .5 + (p - p0) / Math.max(.008, (e.timeStamp - t0) / 1000) * .5;
  posV = p; arrastre.muestras.push([e.timeStamp, p]);
  const id = filaIds()[Math.max(0, Math.min(max, Math.round(p)))];
  if (id !== estado.foco) { estado.foco = id; SON.foco(); actualizarBarra(); anunciarFoco(); }
  pintarPosicion();
});
function soltarArrastre(e) {
  if (!arrastre || e.pointerId !== arrastre.id) return;
  const a = arrastre; arrastre = null;
  if (!a.activo) { if (Math.abs(posV - Math.round(posV)) > .001) colocarFila(); return; }
  escenario.classList.remove('arrastrando'); ignorarClic = true;
  /* velocidad de los últimos 100 ms: si se paró antes de soltar, no hay inercia */
  const rec = a.muestras.filter(m => e.timeStamp - m[0] < 100);
  const v = rec.length > 1 ? (posV - rec[0][1]) / Math.max(.016, (e.timeStamp - rec[0][0]) / 1000) : 0;
  velV = Math.max(-12, Math.min(12, v));
  const ids = filaIds(), max = ids.length - 1;
  const destino = Math.max(0, Math.min(max, Math.round(posV + velV * .16)));
  estado.foco = ids[destino]; actualizarBarra(); colocarFila();
}
addEventListener('pointerup', soltarArrastre);
addEventListener('pointercancel', soltarArrastre);
escenario.addEventListener('dragstart', e => e.preventDefault());

/* ---------- detalle ---------- */
function flip(b, antes, dur) {
  const despues = b.style.transform;
  if (antes !== despues) anim(b, [{ transform: antes }, { transform: despues }], { duration: dur, easing: E.cajon });
}
function abrirDetalle() {
  if (estado.detalle) return;
  estado.detalle = true; SON.abrir();
  const b = bloques[estado.foco], antes = getComputedStyle(b).transform;
  colocarFila(true); flip(b, antes, 320);
  pintarDetalle(true);
}
function bannerDetalle(j) {
  const titulo = h('h2', {}, j.banner ? j.nombre : logo(j, COMPACTO ? 42 : 54) || j.nombre);
  const banner = esc(h('div', { class: 'banner-modpack' }, titulo));
  banner.style.setProperty('--banner-tono', PALETAS[j.pal][1]);
  if (j.banner) {
    const imagen = h('img', { src: /^(https?|data|file):/.test(j.banner) ? j.banner : 'assets/' + j.banner, alt: '' });
    imagen.onerror = () => { imagen.remove(); banner.classList.remove('con-imagen'); };
    banner.classList.add('con-imagen');
    banner.prepend(imagen);
  }
  return banner;
}
function pintarDetalle(animar) {
  const g = geo(), j = juego(estado.foco), d = $('#detalle');
  const x = VERTICAL ? g.panel.x : g.m + g.bw + (COMPACTO ? 16 : 24);
  const alto = VERTICAL ? g.ybar - 24 - g.detY : Math.min(g.ybar - 16 - g.detY, g.bh + (COMPACTO ? 168 : 112));
  Object.assign(d.style, { left: x + 'px', top: g.detY + 'px', width: (VERTICAL ? g.panel.w : W - g.m - x) + 'px', height: alto + 'px' });
  const filas = j.versiones.map(v => {
    const activa = v.id === version(j).id;
    return boton({ class: 'fila-v' + (activa ? ' activo' : ''), 'aria-pressed': String(activa), onclick: () => elegirVersion(j, v.id) },
      h('span', {}, h('span', { class: 'nom' }, v.nombre), v.nota && h('br'), v.nota && h('span', { class: 'nota' }, v.nota)), h('span', { class: 'mono' }, v.v));
  });
  const nov = novedadesDe(j), car = nov.length ? carrusel(nov, VERTICAL ? { w: g.panel.w - 80, h: 280, mini: true } : COMPACTO ? { w: 340, h: 264, mini: true } : { w: 560, h: 340, mini: true }) : null;
  d._carrusel = car;
  const dato = (t, v) => h('div', {}, h('dt', {}, t), h('dd', {}, v));
  const datos = h('dl', { class: 'datos' }, datosDe(j, animar).map(([t, v]) => dato(t, v)));
  const accion = (icono, texto, fn) => boton({ onclick: fn }, ico(icono, 'ico2'), texto);
  const acciones = h('div', { class: 'acciones' },
    accion('ui/controles', 'Ajustes', () => irAAjustes(j.id, 'juego')),
    accion('ui/carpeta', COMPACTO ? 'Carpeta' : 'Carpeta de la instancia', () => abrirCarpeta(rutaInstancia(j))),
    accion('ui/reparar', COMPACTO ? 'Reparar' : 'Verificar y reparar', () => irAVerificar(j.id)),
    accion('ui/mods', COMPACTO ? 'Mods' : 'Mods opcionales', () => irAAjustes(j.id, 'mods')));
  const panel = flotante(h('div', {},
    h('div', { class: 'ficha' }, bannerDetalle(j),
      h('p', { class: 'desc' }, j.desc), h('div', { class: 'versiones' }, filas), datos), car ? car.el : h('p', { class: 'tenue' }, 'Sin novedades por ahora.'), acciones));
  panel.classList.add('carril');
  d.replaceChildren(panel);
  d.classList.add('abierto');
  requestAnimationFrame(() => marcarVerMas(d));
  if (animar) {
    anim(panel, [{ clipPath: 'inset(0 0 0 100%)' }, { clipPath: 'inset(0 0 -8px 0)' }], { duration: 280, delay: 60, easing: E.cajon, fill: 'backwards' });
    filas.forEach((f, i) => anim(f, [{ opacity: 0, transform: 'translateY(8px)' }, { opacity: 1, transform: 'none' }], { duration: 200, delay: 90 + i * 30, easing: E.llega, fill: 'backwards' }));
  }
}
/* los datos de la ficha (de ejemplo; en la app, puente.js los cambia por los reales) */
function datosDe(j) {
  const c = cfg(j.id), uso = usoDe(j);
  return [['Última partida', uso.ultima], ['Tiempo jugado', uso.horas], ['Ocupa en disco', uso.disco],
    ['Mods opcionales', `${Object.values(c.mods).filter(Boolean).length} de ${MODS.length}`], ['Memoria recomendada', c.memoria.toLocaleString('es-ES') + ' GB'],
    ['Minecraft', ['1.21.1', '1.20.1', '1.20.4', '1.19.2'][semilla(j.id) % 4]], ['Java', !javaHay(j) ? `Falta ${javaDe(j)}` : c.java.replace(' (recomendado)', '').replace(/^Personalizado.*/, 'Propio')]];
}
function cerrarDetalle() {
  if (!estado.detalle) return;
  estado.detalle = false; SON.cerrar();
  const d = $('#detalle'), p = d.firstChild, dentro = d.contains(document.activeElement);
  const volverFoco = () => { if (dentro && bloques[estado.foco]) bloques[estado.foco].focus({ preventScroll: true }); };
  if (p) {
    const a = anim(p, [{ clipPath: 'inset(0 0 -8px 0)', opacity: 1 }, { clipPath: 'inset(0 0 -8px 100%)', opacity: 0 }], { duration: 180, easing: E.sale, fill: 'forwards' });
    a.onfinish = () => { if (!estado.detalle) { d.classList.remove('abierto'); d.replaceChildren(); } };
  }
  const b = bloques[estado.foco], antes = getComputedStyle(b).transform;
  if (forzado) { forzado = null; estado.foco = focoInicial(); pintarFila(); actualizarBarra(); volverFoco(); return; }
  colocarFila(true); flip(b, antes, 320);
  volverFoco();
}
function quitarDetalle() {
  estado.detalle = false;
  const d = $('#detalle');
  d.classList.remove('abierto'); d.replaceChildren();
  Object.values(bloques).forEach(b => b.getAnimations().forEach(a => a.cancel()));
  if (forzado) { forzado = null; estado.foco = focoInicial(); pintarFila(); } else colocarFila(true);
}
function elegirVersion(j, id, usarAct) {
  estado.version[j.id] = id; SON.ok();
  const v = j.versiones.find(x => x.id === id);
  if (usarAct !== undefined) estado.usarActual[claveV(j, v)] = usarAct;
  actualizarBarra();
  if (estado.detalle) pintarDetalle(false);
  if (usarAct && v.act && v.act.forzar) avisar('Esta actualización es obligatoria para jugar');
}
/* con actualización pendiente, cada versión instalada ofrece «Actualización» (marcada) y «Actual» */
function itemsVersion(j) {
  const varias = j.versiones.length > 1, sel = version(j).id;
  return j.versiones.flatMap(v => {
    const pre = varias ? v.nombre + ' · ' : '', es = v.id === sel;
    if (v.instalada && v.act) {
      const usa = !!estado.usarActual[claveV(j, v)];
      return [
        { texto: pre + 'Actualización', fin: v.act.v, marcado: es && !usa, accion: () => elegirVersion(j, v.id, false) },
        { texto: pre + 'Actual', fin: v.v + (v.act.forzar ? ' · bloqueada' : ''), marcado: es && usa, accion: () => elegirVersion(j, v.id, true) }
      ];
    }
    return [{ texto: v.nombre, fin: v.v + (v.instalada ? '' : ' · No instalada'), marcado: es, accion: () => elegirVersion(j, v.id) }];
  });
}

/* datos de ejemplo de uso, estables por modpack */
const jugadosHoy = new Set();
function usoDe(j) {
  const r = mulberry(semilla(j.id)), i = RECIENTES.indexOf(j.id);
  const horas = 3 + Math.floor(r() * 90), disco = (1.2 + r() * 4).toLocaleString('es-ES', { maximumFractionDigits: 1 });
  if (REAL) return { ultima: jugadosHoy.has(j.id) ? 'Hoy' : '—', horas: '—', disco: '—' };
  const jugado = i >= 0;
  return {
    ultima: jugadosHoy.has(j.id) ? 'Hoy' : !jugado ? 'Sin jugar' : ['Ayer', 'Hace 2 días', 'Hace 5 días', 'Hace 1 semana'][Math.floor(r() * 4)],
    horas: jugado ? horas + ' h' : '0 h',
    disco: disco + ' GB'
  };
}

/* ---------- barra de mando ---------- */
const barra = {};
function matriz(lienzo, filas, colores, ox, oy) {
  const g = lienzo.getContext('2d');
  filas.forEach((f, y) => [...f].forEach((v, x) => { if (colores[v]) { g.fillStyle = colores[v]; g.fillRect(x + ox, y + oy, 1, 1); } }));
}
const iconoEmpi = (nombre, clase = '') => opt(h('img', {
  class: 'ico empi-icono ' + clase, src: 'assets/ui/' + nombre + '.png', alt: ''
}), nombre);
function pintarBarra() {
  const g = geo(), nav = $('#barra');
  nav.replaceChildren();
  const poner = (clave, btn, etq) => {
    const b = g.botones[clave];
    const d = h('div', { class: 'mando' }, h('div', { class: 'sombra' }, btn), etq && h('span', {}, etq));
    Object.assign(d.style, { left: b.x + 'px', top: b.y + 'px', width: b.w + 'px', height: b.h + 'px' });
    nav.append(d); barra[clave] = btn;
  };
  const mosaico = (clave, etq, icono) => {
    const btn = boton({ class: 'mosaico', 'aria-label': etq, 'aria-expanded': String(estado.panel === clave), onclick: () => alternarPanel(clave) }, icono, iconoEmpi('cerrar', 'equis'));
    if (estado.panel === clave) btn.classList.add('abierto');
    poner(clave, btn, etq);
    return btn;
  };
  mosaico('novedades', 'Novedades', iconoEmpi('noticias', 'cerrado'));
  poner('version', boton({ id: 'version', 'aria-haspopup': 'menu', onclick: e => menuVersion(e.currentTarget) }), VERTICAL ? '' : 'Versión');
  poner('jugar', boton({ id: 'jugar', onclick: jugar }, iconoEmpi('jugar'), 'Jugar'), '');
  poner('favorito', boton({ class: 'mosaico', onclick: () => actual() && favorito(actual().id) }), VERTICAL ? '' : 'Favorito');
  mosaico('todos', 'Todos', iconoEmpi('biblioteca', 'cerrado'));
  mosaico('galeria', 'Galería', iconoEmpi('galeria', 'cerrado'));
  mosaico('ajustes', 'Ajustes', iconoEmpi('ajustes', 'cerrado'));
  actualizarBarra();
}
function actualizarBarra() {
  if (!barra.version) return;
  const j = actual(), v = j && version(j);
  const ra = !!(j && !fueraWL(j) && iraAct(j, v)), vv = ra ? v.act.v : j && v.v;
  const texto = h('span', { class: 'mono' }, !j ? 'Sin elegir' : j.versiones.length > 1 ? `${v.nombre} ${vv.replace(' beta', '')}` : vv);
  const flecha = pix('arriba'); flecha.classList.add('flecha-v');
  const sube = ra ? pix('subir') : null; if (sube) sube.classList.add('verde');
  barra.version.replaceChildren(...[texto, sube, flecha, barra.version._marco].filter(Boolean));
  barra.version.disabled = !j;
  barra.version.setAttribute('aria-label', j ? `Versión de ${j.nombre}: ${j.versiones.length > 1 ? v.nombre + ' ' : ''}${vv}${ra ? ', actualización disponible' : ''}` : 'Versión: elige un juego');
  barra.favorito.replaceChildren(iconoEmpi(j && j.fav ? 'favorito' : 'favorito_vacio'), barra.favorito._marco);
  barra.favorito.disabled = !j;
  barra.favorito.setAttribute('aria-pressed', String(!!(j && j.fav)));
  barra.favorito.setAttribute('aria-label', !j ? 'Favorito: elige un juego' : (j.fav ? 'Quitar de favoritos: ' : 'Marcar como favorito: ') + j.nombre);
  pintarJugar();
}
/* en vertical esos tres botones quedan encima de los paneles: se retiran; en Todos, JUGAR baja al pie del panel */
function colocarJugar() {
  if (!barra.jugar) return;
  const g = geo(), enTodos = estado.panel === 'todos';
  for (const n of ['jugar', 'version', 'favorito']) {
    const caja = barra[n].closest('.mando');
    caja.hidden = VERTICAL && !!estado.panel && !(n === 'jugar' && enTodos);
    if (n === 'jugar') caja.style.top = (VERTICAL && enTodos ? g.panel.y + g.panel.h - g.botones.jugar.h - 24 : g.botones.jugar.y) + 'px';
  }
}
function jugar() {
  const j = actual();
  if (j) lanzar(j.id, { desde: rectJugar() }); else if (estado.panel !== 'todos') abrirPanel('todos'); else avisar('Elige una versión de la lista');
}

let filaSucia = false; /* la fila cambió mientras un panel la tapaba: se anima al cerrarlo */
function favorito(id) {
  const j = juego(id);
  j.fav = !j.fav; SON.inter(j.fav);
  if (j.fav) { guardado.favs.push(id); if (!RECIENTES.includes(id)) centroPendiente = id; }
  else { guardado.favs.splice(guardado.favs.indexOf(id), 1); if (centroPendiente === id) centroPendiente = null; }
  guardar();
  /* si estás en su ficha y ya no pertenece a la fila, se queda solo mientras la ficha esté abierta */
  if (!j.fav && estado.detalle && estado.foco === id && !filaIds().includes(id)) traerALaFila(id);
  if (j.fav && centroPendiente === id && !estado.panel) estado.foco = id;
  const eraFoco = estado.foco === id;
  if (estado.panel) filaSucia = true; else pintarFila(true);
  if (!estado.panel && eraFoco && filaIds().includes(id)) { estado.foco = id; colocarFila(true); }
  actualizarBarra();
  if (estado.detalle) pintarDetalle(false);
  if (estado.panel === 'todos') pintarRejilla(0);
  avisar(j.fav ? (filaIds().includes(id) ? `${j.nombre} queda en favoritos` : `${j.nombre} queda en favoritos y saldrá en el inicio cuando la juegues`) : `${j.nombre} ya no es favorito`);
}
/* solo sale de la fila: no toca archivos y sigue en «Todos» */
function quitarDeInicio(id) {
  if (estado.detalle) cerrarDetalle();
  for (const lista of [RECIENTES, guardado.favs]) { const i = lista.indexOf(id); if (i >= 0) lista.splice(i, 1); }
  juego(id).fav = false;
  if (centroPendiente === id) centroPendiente = null;
  if (forzado === id) forzado = null;
  guardar(); SON.cerrar();
  estado.foco = focoInicial();
  if (estado.panel) { filaSucia = true; if (estado.panel === 'todos') pintarRejilla(0); }
  else { pintarFila(true); bloques[estado.foco]?.focus({ preventScroll: true }); }
  actualizarBarra();
  avisar('Quitado del inicio. Sigue en Todos.');
}
/* ---------- menús (contextual y desplegables) ---------- */
let menus = [];
function cerrarMenu(desde = 0) {
  menus.splice(desde).forEach(({ el, origen }) => {
    el.classList.remove('ver');
    el.style.pointerEvents = 'none';
    setTimeout(() => el.remove(), 130);
    if (origen && origen._alCerrar) origen._alCerrar();
    if (origen && el.contains(document.activeElement)) origen.focus({ preventScroll: true });
  });
}
function local(e) {
  const r = escenario.getBoundingClientRect();
  return { x: (e.clientX - r.left) / ESCALA, y: (e.clientY - r.top) / ESCALA };
}
function rectDe(el) {
  const r = el.getBoundingClientRect(), s = escenario.getBoundingClientRect();
  return { x: (r.left - s.left) / ESCALA, y: (r.top - s.top) / ESCALA, w: r.width / ESCALA, h: r.height / ESCALA };
}
function menu(x, y, items, { arriba = false, nivel = 0, origen = document.activeElement, ancho = 240, junto } = {}) {
  cerrarMenu(nivel);
  const filas = items.map(it => {
    const b = h('button', { type: 'button', class: 'item', role: it.marcado != null ? 'menuitemradio' : 'menuitem', 'aria-checked': it.marcado != null ? String(it.marcado) : null },
      it.icono && ico(it.icono, 'ico2'), h('span', {}, it.texto),
      (it.fin || it.sub) && h('span', { class: 'fin' }, it.fin || pix('der')));
    b.addEventListener('click', () => {
      if (it.sub) {
        const r = rectDe(b);
        menu(0, r.y - 12, it.sub, { nivel: nivel + 1, origen: b, junto: r });
      } else { cerrarMenu(); it.accion(); }
    });
    return b;
  });
  const lista = h('div', {}, h('div', { role: 'menu', class: 'menu-scroll' }, filas));
  const el = flotante(lista);
  el.classList.add('menu'); el.style.width = 'max-content';
  $('#capa-menu').append(el);
  /* cada opción en una línea: la caja se estira; solo si no cabe en la pantalla, parte líneas */
  const natural = el.offsetWidth + 2;
  el.classList.toggle('parte', natural > W - 16);
  ancho = Math.min(W - 16, Math.max(ancho, natural));
  el.style.width = ancho + 'px';
  if (junto) x = junto.x + junto.w + 8 + ancho <= W - 8 ? junto.x + junto.w + 8 : junto.x - 8 - ancho; /* submenú */
  const al = lista.offsetHeight;
  el.style.left = Math.max(8, Math.min(x, W - ancho - 8)) + 'px';
  el.style.top = Math.max(8, Math.min(arriba ? y - al : y, H - al - 8)) + 'px';
  if (arriba) el.style.transformOrigin = '0 100%';
  trazar(lista);
  void el.offsetWidth; el.classList.add('ver');
  menus[nivel] = { el, origen };
  filas[0] && filas[0].focus({ preventScroll: true });
}
function menuVersion(ancla) {
  if (menus.length) { cerrarMenu(); return; }
  const j = actual(), r = rectDe(ancla);
  if (!j) return;
  const hayAc = j.versiones.some(v => v.instalada && v.act);
  menu(r.x, r.y - 12, itemsVersion(j), { arriba: true, origen: ancla, ancho: Math.max(r.w, hayAc ? 400 : 240) });
  const flecha = abierto => { const v = ancla.querySelector('.flecha-v'); if (v) { const n = pix(abierto ? 'abajo' : 'arriba'); n.classList.add('flecha-v'); v.replaceWith(n); } };
  ancla._alCerrar = () => flecha(false); flecha(true);
}
function menuJuego(id, e) {
  audio(); SON.abrir();
  const j = juego(id), p = local(e);
  if (estado.panel === 'todos') seleccionar(id);
  const enInicio = Object.values(lugares()).includes(id);
  menu(p.x, p.y, [
    { texto: 'Detalle', icono: 'ui/detalle', accion: () => irADetalle(id) },
    { texto: 'Versión', icono: 'ui/version', sub: itemsVersion(j) },
    { texto: j.fav ? 'Quitar favorito' : 'Favorito', icono: j.fav ? 'ui/favorito' : 'ui/favorito_vacio', accion: () => favorito(id) },
    { texto: 'Carpeta de la instancia', icono: 'ui/carpeta', accion: () => abrirCarpeta(rutaInstancia(j)) },
    { texto: 'Ver capturas', icono: 'ui/galeria', accion: () => irAGaleria(id) },
    { texto: 'Verificar y reparar', icono: 'ui/reparar', accion: () => irAVerificar(id) },
    ...(enInicio ? [{ texto: 'Quitar del inicio', icono: 'ui/cerrar', accion: () => quitarDeInicio(id) }] : [])
  ]);
}
/* ficha de un juego que no está en la fila: entra en ella solo mientras está abierta */
function traerALaFila(id) {
  forzado = filaIds().includes(id) ? null : id;
  estado.foco = id;
}
function irADetalle(id) {
  if (estado.panel) cerrarPanel();
  if (estado.detalle) cerrarDetalle();
  traerALaFila(id); pintarFila(); actualizarBarra();
  abrirDetalle();
}

function irAAjustes(id, pestana) {
  estado.packAjustes = id; estado.pestAjustes = pestana; estado.verMods = false;
  if (estado.panel !== 'ajustes') abrirPanel('ajustes'); else pintarAjustes();
}
function irAVerificar(id) {
  irAAjustes(id, 'juego');
  setTimeout(() => { const b = $('#b-verificar'); if (b) { b.scrollIntoView({ block: 'center' }); b.click(); } }, 280);
}
const rutaInstancia = j => REAL ? version(j).ruta : `%APPDATA%\\.crownbit\\instances\\${j.id}`;
const abrirCarpeta = r => {
  SON.ok();
  if (!REAL) { avisar('Carpeta abierta: ' + r); return; }
  const v = JUEGOS.flatMap(j => j.versiones).find(v => r === v.ruta || r === v.ruta + '\\screenshots');
  nativo(v ? { t: 'carpeta', que: r === v.ruta ? 'instancia' : 'capturas', id: v.id } : { t: 'carpeta', que: /instances$/.test(r) ? 'instancias' : 'config', id: '' });
};

/* ---------- paneles ---------- */
let panelEl = null;
const TITULOS = { novedades: 'Novedades', todos: 'Todos', galeria: 'Galería', ajustes: 'Ajustes' };
function alternarPanel(n) { if (estado.panel === n) cerrarPanel(); else abrirPanel(n); }

function abrirPanel(nombre, animar = true) {
  cerrarMenu(); cancelarPendiente();
  if (estado.detalle && VERTICAL) cerrarDetalle();
  const previo = panelEl ? panelEl._previo : document.activeElement;
  if (estado.panel) cerrarPanel(true);
  estado.panel = nombre;
  if (animar) SON.abrir();
  const g = geo(), r = g.panel, b = g.botones[nombre];
  const alto = b.y + b.h - r.y;
  const pts = contornoUnido(r, b, P);
  const interiorDe = ({ x, y, w, h }) => ({ x: x + P, y: y + P, w: w - 2 * P, h: h - 2 * P });
  const interior = contornoUnido(interiorDe(r), interiorDe(b), P).map(([x, y]) => [x + P, y + P]);
  const d = aRuta(pts) + aRuta(interior);
  const forma = h('div', { class: 'forma vidrio' });
  Object.assign(forma.style, { left: r.x + 'px', top: r.y + 'px', width: r.w + 'px', height: alto + 'px', clipPath: recorteDe(pts) });
  const sombra = sombraDe(pts, r.w, alto);
  Object.assign(sombra.style, { left: r.x + 'px', top: r.y + 'px' });
  const marco = svg('svg', { class: 'marco marco-pixel', 'aria-hidden': 'true' }, svg('path', { d, 'fill-rule': 'evenodd' }));

  const cont = h('div', { class: 'cont' });
  const extra = h('div');
  const cuerpo = h('div', { class: 'cuerpo-panel' }, h('div', { class: 'cab-panel' }, h('h1', {}, TITULOS[nombre]), extra), cont);
  cuerpo.style.height = r.h + 'px';
  forma.append(cuerpo, marco);
  const el = h('div', { class: 'panel', role: 'region', 'aria-label': TITULOS[nombre] }, sombra, forma);
  el._cont = cont; el._extra = extra; el._partes = [forma, sombra];
  el._origen = `${b.x + b.w / 2 - r.x}px ${alto}px`;
  $('#paneles').append(el);
  panelEl = el;
  PINTORES[nombre]();
  marcarMosaicos();
  el._previo = previo;
  const inicial = { todos: () => el.querySelector('.tarjeta-juego[aria-pressed=true]') || el.querySelector('.tarjeta-juego'),
    novedades: () => cont.querySelector('.nov-lista, button:not([hidden]):not([disabled])'),
    galeria: () => cont.querySelector('.foto') || el._extra.querySelector('button'),
    ajustes: () => el.querySelector('[role=tab][aria-selected=true]') }[nombre]();
  if (inicial) inicial.focus({ preventScroll: true });
  if (animar) {
    el._partes.forEach(p => {
      p.style.transformOrigin = el._origen;
      anim(p, [{ opacity: 0, transform: 'translateY(12px) scale(.98)' }, { opacity: 1, transform: 'none' }], { duration: 260, easing: E.llega, fill: 'both' });
    });
    [...cuerpo.querySelectorAll('.cab-panel, .rejilla, .paginado, .carrusel, .pestanas, .nov-pack, .nov-lista, .col, .zona')].slice(0, 6).forEach((x, i) =>
      anim(x, [{ opacity: 0, transform: 'translateY(8px)' }, { opacity: 1, transform: 'none' }], { duration: 200, delay: i * 30, easing: E.llega, fill: 'backwards' }));
  }
}
function cerrarPanel(cambiando) {
  if (!estado.panel) return;
  terminarEdicion(); cerrarMenu(); cerrarVisor(true);
  if (estado.panel === 'galeria') galFiltro = null;
  const el = panelEl;
  estado.panel = null; panelEl = null; estado.sel = null;
  if (!cambiando) SON.cerrar();
  el.style.pointerEvents = 'none';
  el._partes.forEach(p => {
    const cs = getComputedStyle(p), desde = { opacity: cs.opacity, transform: cs.transform };
    p.style.pointerEvents = 'none';
    p.getAnimations().forEach(a => a.cancel());
    p.style.transformOrigin = el._origen;
    anim(p, [desde, { opacity: 0, transform: 'translateY(12px) scale(.98)' }], { duration: 180, easing: E.sale, fill: 'both' }).onfinish = () => el.remove();
  });
  el.querySelectorAll('[id]').forEach(x => { if (x.id !== '' && !x.closest('svg')) x.removeAttribute('id'); });
  marcarMosaicos();
  if (filaSucia) { filaSucia = false; if (centroPendiente && filaIds().includes(centroPendiente)) estado.foco = centroPendiente; pintarFila(true); }
  actualizarBarra();
  if (!cambiando) {
    const p = el._previo;
    const vale = p && p.isConnected && p !== document.body && p !== escenario && !p.closest('[inert], [hidden]') && p.getClientRects().length;
    const destino = vale ? p : bloques[estado.foco];
    if (destino) destino.focus({ preventScroll: true });
  }
}
function marcarMosaicos() {
  for (const n of Object.keys(TITULOS)) {
    const a = estado.panel === n;
    barra[n].classList.toggle('abierto', a);
    barra[n].setAttribute('aria-expanded', String(a));
    barra[n].setAttribute('aria-label', a ? 'Cerrar ' + TITULOS[n] : TITULOS[n]);
  }
  /* la fila queda detrás del cristal y fuera del tabulador */
  $('#fila').inert = !!estado.panel || !!dialogo; $('#detalle').inert = !!estado.panel || !!dialogo;
  escenario.classList.toggle('con-panel', !!estado.panel);
  colocarJugar();
}

/* ---------- Todos ---------- */
const porPagina = () => VERTICAL ? 12 : COMPACTO ? 8 : 10;
const filtrados = () => {
  const norm = s => s.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
  return JUEGOS.filter(j => norm(j.nombre).includes(norm(estado.busqueda.trim()))).sort((a, b) => a.nombre.localeCompare(b.nombre, 'es'));
};
let tPagina;
function pintarTodos() {
  const entrada = h('input', { type: 'text', placeholder: 'Buscar modpack', 'aria-label': 'Buscar modpack', value: estado.busqueda, spellcheck: 'false' });
  entrada.addEventListener('input', () => { estado.busqueda = entrada.value; estado.pagina = 0; pintarRejilla(0); });
  panelEl._extra.replaceChildren(campo({ class: 'buscador' }, pix('lupa'), entrada));
  const rej = h('div', { class: 'centro-p' });
  const ant = boton({ class: 'flecha', 'aria-label': 'Página anterior', onclick: () => pasar(-1) }, pix('izq'));
  const sig = boton({ class: 'flecha', 'aria-label': 'Página siguiente', onclick: () => pasar(1) }, pix('der'));
  const puntos = h('div', { class: 'puntos' });
  const pag = h('div', { class: 'paginado' }, ant, rej, sig);
  panelEl._cont.replaceChildren(pag, puntos);
  panelEl._cont.style.gap = COMPACTO ? '8px' : '20px';
  panelEl._rej = { rej, ant, sig, puntos };
  /* deslizar con el ratón: la página sigue a la mano, se ve el borde de la vecina y al soltar queda la más cercana */
  let g = null, huboArrastre = false;
  const nPag = () => Math.max(1, Math.ceil(filtrados().length / porPagina()));
  const hojaDe = p => h('div', { class: 'rejilla' }, filtrados().slice(p * porPagina(), (p + 1) * porPagina()).map(tarjetaJuego));
  const poner = () => {
    const cur = rej.firstElementChild; if (!cur || !g) return;
    const lado = g.dx < 0 ? 1 : -1, destino = estado.pagina + lado, hay = destino >= 0 && destino < nPag();
    const dx = hay ? g.dx : g.dx * .3;
    if (hay && g.lado !== lado) { if (g.vecina) g.vecina.remove(); g.vecina = hojaDe(destino); g.vecina.style.cssText = 'position:absolute;left:0;top:0;width:100%;pointer-events:none'; rej.append(g.vecina); g.lado = lado; }
    if (!hay && g.vecina) { g.vecina.remove(); g.vecina = null; g.lado = 0; }
    cur.style.transform = `translateX(${dx}px)`;
    if (g.vecina) g.vecina.style.transform = `translateX(${dx + lado * (g.ancho + 48)}px)`;
  };
  pag.addEventListener('pointerdown', e => {
    if (e.button !== 0 || e.target.closest('.flecha')) return;
    g = { x0: e.clientX, y0: e.clientY, dx: 0, on: false, lado: 0, vecina: null, ancho: rej.getBoundingClientRect().width / ESCALA, t: [[e.timeStamp, 0]] };
    huboArrastre = false;
  });
  pag.addEventListener('pointermove', e => {
    if (!g) return;
    const dx = (e.clientX - g.x0) / ESCALA, dy = (e.clientY - g.y0) / ESCALA;
    if (!g.on) {
      if (Math.abs(dx) < 10 || Math.abs(dx) < Math.abs(dy) * 1.5) return;
      g.on = true; huboArrastre = true; escenario.classList.add('arrastrando'); rej.style.position = 'relative'; rej.style.overflow = 'hidden';
      try { pag.setPointerCapture(e.pointerId); } catch (x) { /* ya suelto */ }
    }
    g.dx = dx; g.t.push([e.timeStamp, dx]); if (g.t.length > 6) g.t.shift(); poner();
  });
  const soltarPag = e => {
    if (!g) return;
    const a = g; g = null; escenario.classList.remove('arrastrando');
    setTimeout(() => { huboArrastre = false; }, 0);
    if (!a.on) return;
    const cur = rej.firstElementChild, lado = a.dx < 0 ? 1 : -1, destino = estado.pagina + lado;
    const [t0, d0] = a.t[0], v = (a.dx - d0) / Math.max(16, e.timeStamp - t0); /* px por ms */
    const pasa = a.vecina && (Math.abs(a.dx) > a.ancho * .3 || Math.abs(v) > .6 && Math.sign(v) === Math.sign(a.dx));
    const fin = pasa ? -lado * (a.ancho + 48) : 0;
    const an = cur ? anim(cur, [{ transform: cur.style.transform }, { transform: `translateX(${fin}px)` }], { duration: 200, easing: E.llega, fill: 'forwards' }) : null;
    if (a.vecina) anim(a.vecina, [{ transform: a.vecina.style.transform }, { transform: `translateX(${pasa ? 0 : lado * (a.ancho + 48)}px)` }], { duration: 200, easing: E.llega, fill: 'forwards' });
    const cierra = () => { if (pasa) { estado.pagina = destino; SON.pagina(); } if (a.vecina) a.vecina.remove(); rej.style.overflow = ''; pintarRejilla(0); };
    if (an) an.onfinish = cierra; else cierra();
  };
  ['pointerup', 'pointercancel'].forEach(t => pag.addEventListener(t, soltarPag));
  pag.addEventListener('click', e => { if (huboArrastre) { e.stopPropagation(); e.preventDefault(); huboArrastre = false; } }, true);
  let lock = 0;
  panelEl._cont.addEventListener('wheel', e => {
    e.preventDefault();
    if (performance.now() < lock) return;
    const d = Math.abs(e.deltaY) > Math.abs(e.deltaX) ? e.deltaY : e.deltaX;
    if (d) { lock = performance.now() + 280; pasar(Math.sign(d)); }
  }, { passive: false });
  pintarRejilla(0);
}
function pasar(d) {
  const n = Math.max(1, Math.ceil(filtrados().length / porPagina()));
  const p = Math.max(0, Math.min(n - 1, estado.pagina + d));
  if (p === estado.pagina) return;
  estado.pagina = p; SON.pagina(); pintarRejilla(Math.sign(d));
}
function tarjetaJuego(j) {
  const ancho = VERTICAL ? 250 : COMPACTO ? 150 : 200;
  const c = cara(j, ancho);
  if (estado.sel === j.id) c.classList.add('sel');
  if (j.fav) c.append(marcaFav());
  marcasEstado(c, j);
  c.append(h('span', { class: 'rotulo' }, j.nombre));
  const b = h('button', { type: 'button', class: 'tarjeta-juego', 'data-id': j.id, 'aria-label': j.nombre + (j.fav ? ', favorito' : '') + etiquetaEstado(j), 'aria-pressed': String(estado.sel === j.id) }, h('div', { class: 'sombra' }, c));
  b._cara = c;
  /* solo lanza si el primer clic del doble clic cayó en esta misma tarjeta */
  b.addEventListener('click', e => {
    if (e.detail > 1) { if (primerClic.id === j.id && primerClic.ya && performance.now() - primerClic.t < 600) lanzar(j.id); return; }
    primerClic = { id: j.id, t: performance.now(), ya: estado.sel === j.id }; seleccionar(j.id); SON.foco();
  });
  b.addEventListener('contextmenu', e => { e.preventDefault(); e.stopPropagation(); menuJuego(j.id, e); });
  return b;
}
function seleccionar(id) {
  estado.sel = id;
  panelEl.querySelectorAll('.tarjeta-juego').forEach(b => {
    const s = b.dataset.id === id;
    b._cara.classList.toggle('sel', s); b.setAttribute('aria-pressed', String(s));
  });
  actualizarBarra();
}
function pintarRejilla(dir) {
  const { rej, ant, sig, puntos } = panelEl._rej;
  const lista = filtrados(), n = Math.max(1, Math.ceil(lista.length / porPagina()));
  estado.pagina = Math.min(estado.pagina, n - 1);
  const hoja = lista.length
    ? h('div', { class: 'rejilla' }, lista.slice(estado.pagina * porPagina(), (estado.pagina + 1) * porPagina()).map(tarjetaJuego))
    : h('div', { class: 'vacio' }, h('p', {}, `Ningún modpack coincide con «${estado.busqueda}».`),
      boton({ onclick: () => { estado.busqueda = ''; pintarTodos(); } }, 'Borrar búsqueda'));
  clearTimeout(tPagina);
  rej.getAnimations({ subtree: true }).forEach(a => a.cancel());
  const entrar = () => {
    rej.getAnimations().forEach(a => a.cancel());
    rej.replaceChildren(hoja);
    if (!dir) return;
    anim(hoja, [{ opacity: 0, transform: `translateX(${dir * 40}px)` }, { opacity: 1, transform: 'none' }], { duration: 240, easing: E.llega });
    [...hoja.children].forEach((t, i) => anim(t, [{ opacity: 0 }, { opacity: 1 }], { duration: 160, delay: i * 20, easing: E.llega, fill: 'backwards' }));
  };
  if (dir && rej.firstChild) {
    anim(rej, [{ opacity: 1, transform: 'none' }, { opacity: 0, transform: `translateX(${-dir * 40}px)` }], { duration: 120, easing: E.sale, fill: 'forwards' });
    tPagina = setTimeout(entrar, 120);
  } else entrar();
  ant.disabled = estado.pagina === 0; sig.disabled = estado.pagina >= n - 1;
  if (puntos.children.length !== n) puntos.replaceChildren(...Array.from({ length: n }, (_, i) =>
    h('button', { type: 'button', class: 'punto', 'aria-label': 'Página ' + (i + 1), onclick: () => pasar(i - estado.pagina) }, h('i'))));
  [...puntos.children].forEach((p, i) => p.setAttribute('aria-current', String(i === estado.pagina)));
}

/* ---------- carrusel ---------- */
function carrusel(items, { w, h: alto, mini }) {
  let i = 0, lock = 0;
  const HUECO = 24;
  const tarjetas = items.map(n => {
    const t = tarjetaNovedad(n, true);
    t.classList.add('tarjeta', 'mini');
    t.style.width = w + 'px'; t.style.height = alto + 'px';
    return t;
  });
  const pista = h('div', { class: 'pista' }, tarjetas);
  const ventana = h('div', { class: 'ventana' }, pista);
  ventana.style.width = w + 'px';
  const ant = boton({ class: 'flecha', 'aria-label': 'Novedad anterior', onclick: () => ir(i - 1) }, pix('izq'));
  const sig = boton({ class: 'flecha', 'aria-label': 'Novedad siguiente', onclick: () => ir(i + 1) }, pix('der'));
  const puntos = h('div', { class: 'puntos' }, items.map((_, k) => h('button', { type: 'button', class: 'punto', 'aria-label': `Novedad ${k + 1} de ${items.length}`, onclick: () => ir(k) }, h('i'))));
  const x = () => -i * (w + HUECO);
  function ir(k, silencio) {
    k = Math.max(0, Math.min(items.length - 1, k));
    if (k !== i && !silencio) SON.pagina();
    i = k;
    pista.style.transform = `translateX(${x()}px)`;
    ant.disabled = i === 0; sig.disabled = i === items.length - 1;
    [...puntos.children].forEach((p, n) => p.setAttribute('aria-current', String(n === i)));
    tarjetas.forEach((t, n) => t.inert = n !== i);
  }
  let arr = null;
  ventana.addEventListener('pointerdown', e => {
    if (e.button !== 0 || e.target.closest('button')) return; /* si no, el arrastre se come el clic de «Ver más» */
    const cs = getComputedStyle(pista).transform;
    const desde = cs === 'none' ? 0 : new DOMMatrix(cs).m41;
    pista.classList.add('arrastra'); pista.style.transform = `translateX(${desde}px)`;
    arr = { x0: e.clientX, t0: performance.now(), desde, dx: 0 };
    ventana.setPointerCapture(e.pointerId);
  });
  ventana.addEventListener('pointermove', e => {
    if (!arr) return;
    let dx = (e.clientX - arr.x0) / ESCALA;
    const min = -(items.length - 1) * (w + HUECO), destino = arr.desde + dx;
    if (destino > 0) dx = destino * .35 - arr.desde;
    else if (destino < min) dx = min + (destino - min) * .35 - arr.desde;
    arr.dx = (e.clientX - arr.x0) / ESCALA;
    pista.style.transform = `translateX(${arr.desde + dx}px)`;
  });
  const soltar = () => {
    if (!arr) return;
    const v = Math.abs(arr.dx) / Math.max(1, performance.now() - arr.t0);
    const pasa = Math.abs(arr.dx) > w * .2 || (v > .11 && Math.abs(arr.dx) > 8);
    pista.classList.remove('arrastra'); arr = null;
    void pista.offsetWidth;
    ir(pasa ? i - Math.sign(parseFloat(pista.style.transform.slice(11)) - x()) : i);
  };
  ventana.addEventListener('pointerup', soltar);
  ventana.addEventListener('pointercancel', soltar);
  const el = h('div', { class: 'carrusel' }, h('div', { class: 'car-cuerpo' }, !mini && ant, ventana, !mini && sig), h('div', { class: 'car-cuerpo' }, mini && ant, puntos, mini && sig));
  el.addEventListener('wheel', e => {
    e.preventDefault(); e.stopPropagation();
    if (performance.now() < lock) return;
    const d = Math.abs(e.deltaY) > Math.abs(e.deltaX) ? e.deltaY : e.deltaX;
    if (d) { lock = performance.now() + 360; ir(i + Math.sign(d)); }
  }, { passive: false });
  ir(0, true);
  return { el, mover: d => ir(i + d) };
}
const cuandoNov = n => n.f + ' ' + (n.h || '00:00');
const novedadesDe = j => NOVEDADES.filter(n => n.j === j.id).sort((a, b) => cuandoNov(b).localeCompare(cuandoNov(a)));
/* markdown mínimo seguro: listas, *negritas* y _cursivas_; todo entra como texto, nunca como HTML */
function md(texto) {
  const frag = document.createDocumentFragment();
  const marcas = /\*(\S(?:[^*\n]*\S)?)\*|(^|[^\p{L}\p{N}_])_(\S(?:[^_\n]*\S)?)_(?![\p{L}\p{N}_])/gu;
  const enLinea = (el, t) => {
    let i = 0;
    for (const m of t.matchAll(marcas)) {
      el.append(document.createTextNode(t.slice(i, m.index) + (m[2] || '')), m[1] != null ? h('b', {}, m[1]) : h('i', {}, m[3]));
      i = m.index + m[0].length;
    }
    el.append(document.createTextNode(t.slice(i)));
  };
  let bloque = null, hueco = false;
  const abrirBloque = tag => {
    if (!bloque || bloque.localName !== tag) { frag.append(bloque = h(tag, { class: hueco && 'sep' })); hueco = false; }
    return bloque;
  };
  for (const linea of texto.split('\n')) {
    const ul = linea.match(/^\s*[-*]\s+(.*)$/), ol = linea.match(/^\s*\d+\.\s+(.*)$/);
    if (ul || ol) { const li = h('li'); enLinea(li, (ul || ol)[1]); abrirBloque(ul ? 'ul' : 'ol').append(li); }
    else if (!linea.trim()) { hueco = !!bloque || hueco; bloque = null; }
    else {
      const sigue = bloque && bloque.localName === 'p', p = abrirBloque('p');
      if (sigue) p.append(h('br'));
      enLinea(p, linea);
    }
  }
  return frag;
}
function tarjetaNovedad(n, mini) {
  const nivel = n.nivel || 'normal';
  const meta = h('div', { class: 'nov-meta' },
    h('span', { class: 'nov-etq' }, n.etq), h('time', {}, fmtFecha(n.f) + (n.h ? ' · ' + n.h : '')),
    nivel !== 'normal' && h('span', { class: 'nov-chip' }, nivel === 'critica' ? 'Crítica' : 'Importante'));
  const desc = h('div', { class: 'nov-desc' }, md(n.x));
  const mas = h('button', { type: 'button', class: 'ver-mas', hidden: true, onclick: () => verNovedad(n) }, 'Ver más');
  return esc(h('article', { class: `nov nivel-${nivel}` + (mini ? ' mini' : '') }, meta, h('h3', {}, n.t), desc, mas));
}
/* «Ver más» solo cuando la descripción pasa de 3 líneas */
function marcarVerMas(raiz) {
  raiz.querySelectorAll('.nov').forEach(a => { const d = a.querySelector('.nov-desc'); a.querySelector('.ver-mas').hidden = d.scrollHeight <= d.clientHeight + 1; });
}
function verNovedad(n) {
  SON.abrir();
  dialogoNuevo(n.t,
    h('p', { class: 'mono tenue' }, `${n.etq} · ${fmtFecha(n.f)}${n.h ? ' · ' + n.h : ''}`),
    h('div', { class: 'nov-desc completa' }, md(n.x)),
    h('div', { class: 'dialogo-botones' }, boton({ onclick: () => cerrarDialogo() }, 'Cerrar')));
}
/* solo las del modpack que está al frente, de la más nueva a la más vieja */
function pintarNovedades() {
  const j = actual(), cont = panelEl._cont;
  panelEl._carrusel = null;
  cont.style.justifyContent = 'flex-start';
  cont.style.gap = COMPACTO ? '12px' : '24px';
  if (!j) { cont.replaceChildren(h('p', { class: 'tenue' }, 'Elige un modpack en la pantalla de inicio para ver sus novedades.')); return; }
  const lista = novedadesDe(j);
  cont.replaceChildren(h('h2', { class: 'nov-pack' }, j.nombre), lista.length
    ? h('div', { class: 'nov-lista', tabindex: '0', 'aria-label': `Novedades de ${j.nombre}` }, lista.map(n => tarjetaNovedad(n)))
    : h('p', { class: 'tenue' }, `${j.nombre} no tiene novedades por ahora.`));
  requestAnimationFrame(() => marcarVerMas(cont));
}

/* ---------- Ajustes ---------- */
const PESTANAS = [['cuenta', 'Cuenta', 'ui/cuenta'], ['juego', 'Juego', 'ui/juego'], ['java', 'Java', 'ui/java'], ['mods', 'Mods opcionales', 'ui/mods'], ['sonido', 'Sonido', 'ui/sonido'], ['launcher', 'Crownbit', 'ui/launcher']];

function ajuste(rot, des, ...der) {
  return h('div', { class: 'ajuste' }, h('div', {}, h('span', { class: 'rot' }, rot), des && (typeof des === 'string' ? h('span', { class: 'des' }, des) : des)), h('div', { class: 'der' }, der));
}
function interruptor(valor, etiqueta, alCambiar) {
  const b = h('button', { type: 'button', class: 'interruptor', role: 'switch', 'aria-checked': String(valor), 'aria-label': etiqueta }, h('i'), h('b'));
  b.addEventListener('click', () => {
    const v = b.getAttribute('aria-checked') !== 'true';
    b.setAttribute('aria-checked', String(v)); SON.inter(v); alCambiar(v);
  });
  return b;
}
function entradaTexto(valor, etiqueta, alCambiar, cls = '', extra = {}) {
  const i = h('input', { type: 'text', class: 'mono', value: valor, 'aria-label': etiqueta, spellcheck: 'false', ...extra });
  i.addEventListener('input', () => alCambiar(i.value, i));
  return campo({ class: cls }, i);
}
function conFlecha(btn, abierto) {
  const v = btn.querySelector('.pix'); if (v) v.replaceWith(pix(abierto ? 'arriba' : 'abajo', .5));
  btn.setAttribute('aria-expanded', String(abierto));
}
function alternarDesplegable(btn, abrir) {
  if (menus.length && menus[0].origen === btn) { cerrarMenu(); return; }
  btn._alCerrar = () => conFlecha(btn, false);
  abrir(); conFlecha(btn, true);
}
const OPCIONES_CIERRE = { preguntar: 'Preguntar cada vez', bandeja: 'Dejar en segundo plano', cerrar: 'Cerrar por completo' };
function desplegable(valor, opciones, etiqueta, alElegir) {
  return boton({
    'aria-haspopup': 'menu', 'aria-expanded': 'false', 'aria-label': `${etiqueta}: ${valor}`, onclick: e => {
      const btn = e.currentTarget, r = rectDe(btn);
      alternarDesplegable(btn, () => menu(r.x, r.y + r.h + 8, opciones.map(o => ({ texto: o, marcado: o === valor, accion: () => alElegir(o) })), { origen: btn, ancho: Math.max(260, r.w) }));
    }
  }, valor, pix('abajo', .5));
}
/* ---------- controles que se ajustan con ←/→: navegando no cambian; A/Enter edita, A/Enter confirma, B/Esc restaura ---------- */
let edicion = null;
function terminarEdicion(cancelar) {
  if (!edicion) return;
  const { el, antes } = edicion; edicion = null;
  el.classList.remove('editando');
  el._aj.fin(antes, cancelar);
  if (cancelar) SON.cerrar();
}
function alternarEdicion(el) {
  if (edicion && edicion.el === el) return terminarEdicion();
  terminarEdicion();
  edicion = { el, antes: el._aj.leer() };
  el.classList.add('editando'); SON.foco();
}
function ajustable(el, { leer, poner, paso, fin, tras }) {
  el._aj = { leer, fin };
  el.addEventListener('keydown', e => {
    const editando = !!edicion && edicion.el === el, activar = e.key === 'Enter' || e.key === ' ';
    const d = { ArrowLeft: -1, ArrowRight: 1, Home: -100, End: 100 }[e.key];
    if (activar) { if (!e.repeat) alternarEdicion(el); }
    else if (!editando) return; /* las flechas navegan: las atiende el manejador general */
    else if (e.key === 'Escape') terminarEdicion(true);
    else if (d) { poner(leer() + d * paso); if (tras) tras(e); }
    else if (e.key !== 'ArrowUp' && e.key !== 'ArrowDown') return;
    e.preventDefault(); e.stopPropagation(); audio();
  });
  el.addEventListener('blur', () => { if (edicion && edicion.el === el) terminarEdicion(); });
}
addEventListener('pointerdown', e => { if (e.isTrusted) terminarEdicion(); }, true);
addEventListener('wheel', e => { if (e.isTrusted) terminarEdicion(); }, { capture: true, passive: true });
/* teclado en Ajustes: ↑↓ entre controles de la hoja, ← vuelve a la columna, → entra */
function enfocarAjuste(el) {
  if (!el) return;
  el.focus({ preventScroll: true });
  const hoja = el.closest('.hoja');
  if (!hoja) return;
  const r = el.getBoundingClientRect(), s = hoja.getBoundingClientRect();
  if (r.top < s.top) hoja.scrollTop -= (s.top - r.top + 10) / ESCALA;
  else if (r.bottom > s.bottom) hoja.scrollTop += (r.bottom - s.bottom + 10) / ESCALA;
}
const pestanaActual = () => panelEl.querySelector('[role=tab][aria-selected=true]');
const controlesZona = () => [...panelEl.querySelectorAll('.zona button:not([disabled]), .zona [role=slider], .zona input:not([type=file]), .zona textarea')].filter(x => x.getClientRects().length);
function flechaAjustes(t, k) {
  const v = { ArrowUp: -1, ArrowDown: 1 }[k], hz = { ArrowLeft: -1, ArrowRight: 1 }[k];
  if (!v && !hz) return false;
  if (t.closest('.col')) {
    if (v) pasarPestana(v);
    else if (hz > 0) enfocarAjuste(controlesZona()[0]);
    return true;
  }
  if (!t.closest('.zona')) return false;
  const l = controlesZona();
  if (v) enfocarAjuste(l[l.indexOf(t) + v]);
  else {
    const fila = l.filter(x => x.parentElement === t.parentElement);
    enfocarAjuste(fila[fila.indexOf(t) + hz] || (hz < 0 ? pestanaActual() : null));
  }
  return true;
}
/* un paso atrás dentro de Ajustes: lista de mods → opcionales; hoja → columna */
function atrasAjustes() {
  const z = panelEl.querySelector('.zona');
  if (!z || !z.contains(document.activeElement)) return false;
  SON.foco();
  if (estado.verMods) { estado.verMods = false; pintarAjustes(); enfocarAjuste(controlesZona().pop()); }
  else pestanaActual().focus({ preventScroll: true });
  return true;
}
function cambiarPestana(id) {
  terminarEdicion();
  if (estado.pestAjustes === id) return;
  estado.pestAjustes = id; estado.verMods = false; SON.foco(); cerrarMenu(); pintarAjustes();
  const b = panelEl.querySelector('[role=tab][aria-selected=true]');
  if (b) b.focus({ preventScroll: true });
}
function pintarAjustes() {
  if (estado.panel !== 'ajustes') return;
  terminarEdicion();
  if (!estado.packAjustes) estado.packAjustes = estado.foco !== MAS ? estado.foco : juegosFila()[0] || 'panolis';
  const id = estado.pestAjustes;
  let j = juego(estado.packAjustes);
  const necesitaPack = ['juego', 'java', 'mods'].includes(id);
  if (necesitaPack && !instalado(j)) { /* solo se configuran las instaladas */
    const alt = [...juegosFila(), ...JUEGOS.map(x => x.id)].map(juego).find(instalado);
    if (alt) { estado.packAjustes = alt.id; j = alt; }
  }
  const previa = panelEl.querySelector('.hoja');
  const scroll = previa && previa.dataset.p === id ? previa.scrollTop : 0;
  const col = h('div', { class: 'col', role: 'tablist', 'aria-orientation': 'vertical' }, PESTANAS.map(([p, t, ic]) =>
    boton({ role: 'tab', class: p === id ? 'activo' : '', 'aria-selected': String(p === id), tabindex: p === id ? '0' : '-1', onclick: () => cambiarPestana(p) }, ico(ic, 'ico2'), t)));
  let lock = 0;
  col.addEventListener('wheel', e => {
    e.preventDefault();
    if (performance.now() < lock || !e.deltaY) return;
    lock = performance.now() + 140;
    pasarPestana(Math.sign(e.deltaY));
  }, { passive: false });
  const zona = h('div', { class: 'zona' });
  const sinPacks = necesitaPack && !instalado(j);
  if (necesitaPack && !sinPacks) zona.append(fichasPack(j));
  const hoja = h('div', { class: 'hoja', 'data-p': id, role: 'tabpanel' }, sinPacks ? h('p', { class: 'tenue' }, 'No hay modpacks instalados') : HOJAS[id](j));
  zona.append(hoja);
  panelEl._cont.replaceChildren(h('div', { class: 'ajustes' }, col, zona));
  panelEl._cont.style.justifyContent = 'flex-start';
  hoja.scrollTop = scroll;
}
function pasarPestana(d) {
  const i = PESTANAS.findIndex(p => p[0] === estado.pestAjustes) + d;
  if (PESTANAS[i]) cambiarPestana(PESTANAS[i][0]);
}
function fichasPack(j) {
  const ids = juegosFila().filter(i => instalado(juego(i))).slice(0, COMPACTO ? 4 : 5);
  const elegir = id => { estado.packAjustes = id; SON.foco(); pintarAjustes(); };
  const fuera = !ids.includes(j.id);
  return h('div', { class: 'fichas', role: 'group', 'aria-label': 'Modpack que configuras' },
    ids.map(id => boton({ class: id === j.id ? 'activo' : '', 'aria-pressed': String(id === j.id), onclick: () => elegir(id) }, juego(id).nombre)),
    boton({
      class: fuera ? 'activo' : '', 'aria-haspopup': 'menu', 'aria-expanded': 'false', onclick: e => {
        const btn = e.currentTarget, r = rectDe(btn);
        alternarDesplegable(btn, () => menu(r.x, r.y + r.h + 8, JUEGOS.filter(x => !ids.includes(x.id) && instalado(x)).sort((a, b) => a.nombre.localeCompare(b.nombre, 'es')).map(x => ({ texto: x.nombre, marcado: x.id === j.id, accion: () => elegir(x.id) })), { origen: btn, ancho: 260 }));
      }
    }, fuera ? j.nombre : 'Otro…', pix('abajo', .5)));
}

function pedirQuitarCuenta(n) {
  SON.aviso();
  const no = boton({ onclick: () => { SON.cerrar(); cerrarDialogo(); } }, 'Cancelar');
  dialogoNuevo('Quitar cuenta', h('p', {}, `¿Quitar ${n} de Crownbit? Tendrás que volver a iniciar sesión para usarla.`), h('div', { class: 'dialogo-botones' },
    boton({ class: 'peligro', onclick: () => {
      SON.ok(); cerrarDialogo();
      if (window.quitarCuenta) window.quitarCuenta(n);
      else { /* demo */
        estado.cuentas = estado.cuentas.filter(x => x !== n);
        if (estado.cuenta === n) estado.cuenta = estado.cuentas[0] || null;
        pintarCab(); pintarAjustes(); refrescarEstados(); avisar('Cuenta quitada.');
      }
      panelEl?.querySelector('.fila-v, .ajuste .der button')?.focus({ preventScroll: true });
    } }, 'Quitar'), no));
  no.focus({ preventScroll: true });
}
const HOJAS = {
  cuenta() {
    const filas = estado.cuentas.map(n => {
      const s = n === estado.cuenta;
      const fila = boton({ class: 'fila-v' + (s ? ' activo' : ''), 'aria-pressed': String(s), onclick: () => { estado.cuenta = n; SON.ok(); pintarCab(); pintarAjustes(); refrescarEstados(); } },
        caraDe(n, 'ico ico2 cara'), h('span', {}, h('span', { class: 'nom' }, n), h('br'), h('span', { class: 'nota' }, window.etiquetaCuenta?.(n) || 'Cuenta de Microsoft')), s && h('span', { class: 'mono ok' }, 'SELECCIONADA'));
      return h('div', { class: 'cuenta-linea' }, fila, boton({ class: 'quitar-cuenta', 'aria-label': `Quitar la cuenta ${n}`, onclick: () => pedirQuitarCuenta(n) }, 'Quitar'));
    });
    let alta = null;
    if (estado.nuevaCuenta) {
      let nombre = '';
      const crear = () => {
        const n = nombre.trim();
        if (!/^\w{3,16}$/.test(n) || estado.cuentas.includes(n)) { SON.error(); avisar('Usa de 3 a 16 letras, números o guion bajo, sin repetir nombre'); return; }
        estado.cuentas.push(n); estado.cuenta = n; estado.nuevaCuenta = false; SON.ok(); pintarCab(); pintarAjustes(); refrescarEstados();
      };
      alta = h('div', { class: 'env' }, entradaTexto('', 'Nombre de jugador', v => nombre = v, '', { placeholder: 'Nombre de jugador', maxlength: '16', onkeydown: e => { if (e.key === 'Enter') crear(); } }),
        boton({ onclick: crear }, 'Guardar cuenta'), boton({ onclick: () => { estado.nuevaCuenta = false; pintarAjustes(); } }, 'Cancelar'));
    }
    return [
      h('div', { class: 'versiones' }, filas.length ? filas : h('p', { class: 'tenue' }, 'No hay ninguna cuenta. Añade una para jugar.'), alta),
      h('div', { class: 'ajuste' }, h('div', { class: 'der' },
        boton({ onclick: () => { estado.nuevaCuenta = true; pintarAjustes(); const i = panelEl.querySelector('.env input'); i && i.focus(); } }, 'Añadir cuenta'),
        REAL && boton({ onclick: () => window.dialogoSinConexion() }, 'Jugar sin conexión'),
        estado.cuenta && boton({ onclick: () => dialogoNuevo('Cerrar sesión', h('p', {}, `¿Cerrar la sesión de ${estado.cuenta}?`), h('div', { class: 'dialogo-botones' },
          boton({ class: 'peligro', onclick: () => { cerrarDialogo(); avisar(`Sesión de ${estado.cuenta} cerrada`); estado.cuentas = estado.cuentas.filter(n => n !== estado.cuenta); estado.cuenta = estado.cuentas[0] || null; SON.cerrar(); pintarCab(); pintarAjustes(); refrescarEstados(); } }, 'Cerrar sesión'),
          boton({ onclick: () => cerrarDialogo() }, 'Cancelar'))) }, 'Cerrar sesión'))),
      ...[].concat(window.hojaPiel?.() || []) /* skin de NameMC: la arma puente.js en cuentas sin conexión */
    ];
  },
  juego(j) {
    const c = cfg(j.id);
    const prog = h('div', { class: 'progreso', 'aria-hidden': 'true' });
    const res = h('span', { class: 'des' }, `Comprueba los archivos de ${j.nombre}`);
    const ver = boton({ id: 'b-verificar', onclick: () => {
      ver.disabled = true; res.textContent = 'Comprobando archivos…'; res.className = 'des';
      if (REAL) { nativo({ t: 'reparar', host: j.id, id: version(j).id }); return; }
      const cuadros = Array.from({ length: 12 }, () => h('i'));
      prog.replaceChildren(...cuadros);
      cuadros.forEach((q, i) => setTimeout(() => q.classList.add('on'), 1800 * (i + 1) / 12));
      setTimeout(() => { ver.disabled = false; res.textContent = 'Todo en orden'; res.className = 'des ok'; SON.ok(); }, 1850);
    } }, ico('ui/reparar', 'ico2'), 'Verificar y reparar');
    return [
      ajuste('Resolución', 'Ancho por alto de la ventana del juego',
        entradaTexto(c.ancho, 'Ancho', (v, i) => { c.ancho = i.value = v.replace(/\D/g, ''); window.ajusteJuego?.('gameWidth', c.ancho); }, 'corto', { inputmode: 'numeric', maxlength: '4' }), h('span', {}, '×'),
        entradaTexto(c.alto, 'Alto', (v, i) => { c.alto = i.value = v.replace(/\D/g, ''); window.ajusteJuego?.('gameHeight', c.alto); }, 'corto', { inputmode: 'numeric', maxlength: '4' })),
      ajuste('Pantalla completa', null, interruptor(c.completa, 'Pantalla completa', v => { c.completa = v; window.ajusteJuego?.('fullscreen', v); })),
      ajuste('Conectar al servidor', 'Entra directamente al servidor del modpack', interruptor(c.conectar, 'Conectar al servidor', v => { c.conectar = v; window.ajusteJuego?.('autoConnect', v); })),
      ajuste('Separar el juego de Crownbit', REAL ? 'Minecraft corre aparte de Crownbit. «Cerrar por completo» también lo cierra.' : 'El juego sigue abierto aunque cierres Crownbit', interruptor(c.separar, 'Separar el juego de Crownbit', v => { c.separar = v; window.ajusteJuego?.('launchDetached', v); })),
      ...(window.__jugadores?.[j.id] ? [ajuste('Jugadores conectados', 'En el servidor ahora', h('span', { class: 'mono' }, window.__jugadores[j.id]))] : []),
      ajuste('Verificar y reparar', res, prog, ver),
      ajuste('Carpeta de la instancia', h('span', { class: 'des mono' }, rutaInstancia(j)), boton({ onclick: () => abrirCarpeta(rutaInstancia(j)) }, ico('ui/carpeta', 'ico2'), 'Abrir')),
      ajuste('Capturas', REAL ? `${version(j).capturas || 0} capturas` : '24 capturas', boton({ onclick: () => abrirCarpeta(rutaInstancia(j) + '\\screenshots') }, 'Abrir carpeta')),
      ...j.versiones.filter(v => v.instalada).map((v, i) => {
        const varias = j.versiones.length > 1, bajando = !!descDe(j, v);
        return ajuste(varias ? `Desinstalar ${v.nombre}` : 'Desinstalar', bajando ? 'Espera a que termine la descarga' : REAL && !v.mb ? v.v : `${v.v} · ${fmtMB(v.mb)}`,
          boton({ id: i ? 'b-desinstalar-' + v.id : 'b-desinstalar', class: 'peligro', disabled: bajando, onclick: () => pedirDesinstalar(j, v) }, 'Desinstalar'));
      })
    ];
  },
  java(j) {
    const c = cfg(j.id);
    const vid = version(j).id;
    if (REAL && c.cargado !== vid) { c.cargado = vid; nativo({ t: 'java', id: vid }); }
    const buscarJ = h('input', { type: 'file', hidden: true });
    if (REAL) buscarJ.click = () => nativo({ t: 'elegirJava', id: vid });
    buscarJ.addEventListener('change', () => { if (buscarJ.files[0]) { c.java = 'Personalizado: ' + buscarJ.files[0].name; SON.ok(); pintarAjustes(); } });
    if (!javaHay(j)) return [ajuste(`Java ${javaDe(j)}`, `${j.nombre} lo necesita y no está instalado`, boton({ id: 'b-buscar-java', onclick: () => !REAL && MANDO.modo === 'mando' ? MANDO.elegirJava(buscarJ) : buscarJ.click() }, pix('lupa'), 'Buscar'), buscarJ)];
    const gb = v => v.toLocaleString('es-ES', { minimumFractionDigits: 1 }) + ' GB';
    const valor = h('span', { class: 'mono' }, gb(c.memoria));
    const segs = Array.from({ length: 30 }, () => h('i'));
    const barraMem = h('div', { class: 'segmentos', role: 'slider', tabindex: '0', 'aria-label': 'Memoria máxima', 'aria-valuemin': '1', 'aria-valuemax': '16' }, segs);
    const poner = v => {
      v = Math.max(1, Math.min(16, Math.round(v * 2) / 2));
      if (v !== c.memoria) { SON.foco(); if (REAL) { clearTimeout(c.tMem); c.tMem = setTimeout(() => nativo({ t: 'memoria', id: vid, gb: c.memoria }), 400); } }
      c.memoria = v;
      segs.forEach((s, i) => s.classList.toggle('on', i < v * 2 - 2));
      valor.textContent = gb(v);
      barraMem.setAttribute('aria-valuenow', v); barraMem.setAttribute('aria-valuetext', gb(v));
    };
    const rec = window.memRecomendada?.(j) ?? null;
    if (rec) segs[Math.max(0, Math.min(29, Math.round(rec * 2) - 3))].classList.add('rec'); /* el último cuadro que se enciende con ese valor */
    poner(c.memoria);
    const desdeX = e => { const r = barraMem.getBoundingClientRect(); poner(1 + Math.round((e.clientX - r.left) / r.width * 30) / 2); };
    barraMem.addEventListener('pointerdown', e => { barraMem.setPointerCapture(e.pointerId); desdeX(e); });
    barraMem.addEventListener('pointermove', e => { if (barraMem.hasPointerCapture(e.pointerId)) desdeX(e); });
    barraMem.addEventListener('wheel', e => { e.preventDefault(); poner(c.memoria - Math.sign(e.deltaY) * .5); }, { passive: false });
    ajustable(barraMem, { leer: () => c.memoria, poner, paso: .5, fin: (antes, cancelar) => { if (cancelar) poner(antes); else SON.ok(); } });
    const args = h('textarea', { 'aria-label': 'Argumentos de la JVM', spellcheck: 'false' }, c.args);
    args.addEventListener('input', () => c.args = args.value);
    if (REAL) args.addEventListener('change', () => nativo({ t: 'jvm', id: vid, args: args.value }));
    const fileJ = h('input', { type: 'file', hidden: true });
    fileJ.addEventListener('change', () => { if (fileJ.files[0]) { c.java = 'Personalizado: ' + fileJ.files[0].name; pintarAjustes(); } });
    return [
      ajuste('Memoria máxima', rec ? `Recomendada: ${rec.toLocaleString('es-ES')} GB · De 1 a 16 GB` : 'De 1 a 16 GB', h('div', { class: 'memoria' }, barraMem, valor)),
      ajuste('Versión de Java', null, desplegable(c.java, [`Java ${javaDe(j)} (recomendado)`, 'Buscar…'], 'Versión de Java', o => { if (o === 'Buscar…') { if (REAL) nativo({ t: 'elegirJava', id: vid }); else if (MANDO.modo === 'mando') MANDO.elegirJava(fileJ); else fileJ.click(); } else { c.java = o; SON.ok(); if (REAL) nativo({ t: 'javaAuto', id: vid }); pintarAjustes(); } }), fileJ),
      ajuste('Instalar Java automáticamente', 'Descarga la versión que pida el modpack', interruptor(c.auto, 'Instalar Java automáticamente', v => { c.auto = v; if (REAL) nativo({ t: 'autojava', v }); })),
      h('div', { class: 'ajuste alto' }, h('span', { class: 'rot' }, 'Argumentos'), esc(h('div', { class: 'area foco' }, args))),
      !REAL && h('div', { class: 'ajuste alto' }, h('span', { class: 'rot' }, 'Variables de entorno'),
        c.env.map((par, i) => h('div', { class: 'env' },
          entradaTexto(`${par[0]}${par[0] || par[1] ? '=' : ''}${par[1]}`, `Variable ${i + 1}, formato CLAVE=valor`, v => { const k = v.indexOf('='); par[0] = k < 0 ? v : v.slice(0, k); par[1] = k < 0 ? '' : v.slice(k + 1); }, '', { placeholder: 'CLAVE=valor' }),
          boton({ class: 'flecha', 'aria-label': 'Quitar variable ' + (i + 1), onclick: () => { c.env.splice(i, 1); pintarAjustes(); } }, ico('ui/cerrar', 'ico2')))),
        h('div', {}, boton({ onclick: () => { c.env.push(['', '']); pintarAjustes(); const u = panelEl.querySelectorAll('.env input'); u[u.length - 1].focus(); } }, 'Añadir')))
    ];
  },
  mods(j) {
    if (REAL) {
      const vid = version(j).id, m = modsReales[vid];
      if (!m) { nativo({ t: 'mods', id: vid }); return []; }
      const total = m.fijos.length + m.opcionales.length;
      if (estado.verMods) return [
        h('div', { class: 'ajuste' }, h('div', {}, h('span', { class: 'rot' }, `${total} mods de ${j.nombre}`), h('span', { class: 'des' }, 'Solo lectura: vienen con el modpack')), h('div', { class: 'der' }, boton({ onclick: () => { estado.verMods = false; pintarAjustes(); } }, 'Volver a los opcionales'))),
        h('div', { class: 'lista' }, [...m.fijos, ...m.opcionales].map(x => h('div', { class: 'ajuste' }, h('span', {}, x.nombre))))
      ];
      const lista = h('div', { class: 'lista' });
      const llenar = () => {
        const q = estado.buscaMod.trim().toLowerCase();
        const res = m.opcionales.filter(x => x.nombre.toLowerCase().includes(q));
        lista.replaceChildren(...(res.length ? res.map(x => ajuste(x.nombre, x.version, interruptor(x.activo, x.nombre, v => { x.activo = v; nativo({ t: 'mod', id: vid, ruta: x.ruta, v }); }))) : [h('p', { class: 'tenue ajuste' }, 'Ningún mod coincide. Prueba con otro nombre o grupo.')]));
      };
      llenar();
      const busca = h('input', { type: 'text', placeholder: 'Buscar mod', 'aria-label': 'Buscar mod', value: estado.buscaMod, spellcheck: 'false' });
      busca.addEventListener('input', () => { estado.buscaMod = busca.value; llenar(); });
      return [campo({}, pix('lupa'), busca), lista,
        h('div', { class: 'ajuste' }, boton({ onclick: () => { estado.verMods = true; SON.ok(); pintarAjustes(); } }, `Ver los ${total} mods del modpack`))];
    }
    if (estado.verMods) return [
      h('div', { class: 'ajuste' }, h('div', {}, h('span', { class: 'rot' }, `38 mods de ${j.nombre}`), h('span', { class: 'des' }, 'Solo lectura: vienen con el modpack')), h('div', { class: 'der' }, boton({ onclick: () => { estado.verMods = false; pintarAjustes(); } }, 'Volver a los opcionales'))),
      h('div', { class: 'lista' }, BASE_MODS.map(m => h('div', { class: 'ajuste' }, h('span', {}, m))))
    ];
    const c = cfg(j.id);
    const lista = h('div', { class: 'lista' });
    const llenar = () => {
      const q = estado.buscaMod.trim().toLowerCase();
      const res = MODS.filter(m => (estado.grupo === 'Todos' || m[1] === estado.grupo) && m[0].toLowerCase().includes(q));
      lista.replaceChildren(...(res.length ? res.map(m => ajuste(m[0], m[2], h('span', { class: 'chip' }, m[1]), interruptor(c.mods[m[0]], m[0], v => c.mods[m[0]] = v))) : [h('p', { class: 'tenue ajuste' }, 'Ningún mod coincide. Prueba con otro nombre o grupo.')]));
    };
    llenar();
    const nota = h('p', { class: 'des' }, 'Categorías de ejemplo: falta decidir de dónde saldrán.');
    const busca = h('input', { type: 'text', placeholder: 'Buscar mod', 'aria-label': 'Buscar mod', value: estado.buscaMod, spellcheck: 'false' });
    busca.addEventListener('input', () => { estado.buscaMod = busca.value; llenar(); });
    return [
      campo({}, pix('lupa'), busca),
      h('div', { class: 'ajuste' }, h('div', { class: 'fichas' }, ['Todos', 'Rendimiento', 'Visual', 'Utilidad', 'Sonido'].map(g =>
        boton({ class: estado.grupo === g ? 'activo' : '', 'aria-pressed': String(estado.grupo === g), onclick: () => { estado.grupo = g; SON.foco(); pintarAjustes(); } }, g)))),
      nota,
      lista,
      h('div', { class: 'ajuste' }, boton({ onclick: () => { estado.verMods = true; SON.ok(); pintarAjustes(); } }, 'Ver los 38 mods del modpack'))
    ];
  },
  launcher() {
    const res = h('span', { class: 'des' }, `Crownbit ${LAUNCHER.v}` + (LAUNCHER.nueva ? ` · hay una versión nueva: ${LAUNCHER.nueva}` : ''));
    const buscar = boton({ onclick: () => {
      buscar.disabled = true; res.textContent = 'Buscando actualizaciones…'; res.className = 'des';
      if (REAL) {
        window.cbAct = a => { buscar.disabled = false; res.textContent = !a.ok ? 'No se pudo conectar' : a.v ? `Hay una versión nueva: ${a.v}` : 'Estás al día'; res.className = a.ok ? 'des ok' : 'des'; if (a.ok) SON.ok(); };
        nativo({ t: 'buscarAct' }); return;
      }
      setTimeout(() => { buscar.disabled = false; res.textContent = LAUNCHER.nueva ? `Hay una versión nueva: ${LAUNCHER.nueva}` : 'Estás al día'; res.className = 'des ok'; SON.ok(); }, 1200);
    } }, 'Buscar actualizaciones');
    const carpeta = (rot, r) => ajuste(rot, h('span', { class: 'des mono' }, r), boton({ 'aria-label': 'Abrir ' + rot, onclick: () => abrirCarpeta(r) }, 'Abrir'));
    return [
      ajuste('Versión', res, buscar),
      ...(REAL ? [ajuste('Al cerrar Crownbit', null, desplegable(OPCIONES_CIERRE[alCerrar || 'preguntar'], Object.values(OPCIONES_CIERRE), 'Al cerrar Crownbit', o => {
        const k = Object.keys(OPCIONES_CIERRE).find(k => OPCIONES_CIERRE[k] === o);
        ponerAlCerrar(k === 'preguntar' ? null : k); SON.ok(); pintarAjustes();
      }))] : []),
      NOTAS.length ? h('div', { class: 'ajuste alto parche' }, h('span', { class: 'rot' }, `Último parche · ${tituloNota(NOTAS[0])}`), h('span', { class: 'des' }, NOTAS[0].f),
        h('ul', { class: 'notas' }, NOTAS[0].l.map(itemNota)), NOTAS.length > 1 && h('div', {}, boton({ id: 'b-notas', onclick: notasAnteriores }, 'Ver notas anteriores')))
        : ajuste('Notas de la versión', 'Se muestran cuando haya internet'),
      ...(REAL ? [ajuste('Informe de errores', 'Junta los registros en un solo archivo. No se envía nada.', boton({ onclick: () => nativo({ t: 'informe', como: 'guardar' }) }, 'Guardar informe'))] : []),
      carpeta('Carpeta de juego e instancias', window.__cb?.carpetas?.instancias || '%APPDATA%\\.crownbit\\instances'),
      carpeta('Carpeta de cuentas y configuración', window.__cb?.carpetas?.datos || '%APPDATA%\\.crownbit\\config')
    ];
  },
  sonido() {
    return [
      ajuste('Todo el sonido', sonido ? 'Activado' : 'En silencio', interruptor(sonido, 'Todo el sonido', ponerSonido)),
      ...CATEGORIAS.map(deslizador)
    ];
  }
};
/* la muestra suena al soltar; la música no la necesita: se oye cambiar mientras se ajusta */
const MUESTRA = { general: 'ok', interfaz: 'ok', juego: 'carga-lista', avisos: 'notificacion' };
function deslizador([cat, nombre, des]) {
  const valor = h('span', { class: 'mono' });
  const segs = Array.from({ length: 10 }, () => h('i'));
  const barraVol = h('div', { class: 'segmentos', role: 'slider', tabindex: '0', 'data-vol': cat, 'data-ayuda': 'Volumen', 'aria-label': 'Volumen: ' + nombre, 'aria-valuemin': '0', 'aria-valuemax': '100' }, segs);
  let cambiado = false, t = 0;
  const pintar = () => {
    const v = volumen[cat];
    segs.forEach((s, i) => s.classList.toggle('on', i < v / 10));
    valor.textContent = v + ' %';
    barraVol.setAttribute('aria-valuenow', v); barraVol.setAttribute('aria-valuetext', v + ' %');
  };
  const poner = v => {
    v = enPaso(v);
    if (v === volumen[cat]) return;
    volumen[cat] = v; cambiado = true; pintar();
    try { localStorage.setItem('empi.volumen', JSON.stringify(volumen)); } catch (e) { /* sin almacenamiento */ }
    ajustarMusica();
  };
  const soltar = () => {
    clearTimeout(t);
    if (!cambiado) return;
    cambiado = false;
    /* la de General no pasa por Interfaz: se oye aunque Interfaz esté en 0 */
    if (MUESTRA[cat]) tocar(MUESTRA[cat], cat === 'general' ? volumen.general / 100 : null).catch(() => {});
  };
  pintar();
  const desdeX = e => { const r = barraVol.getBoundingClientRect(); poner(Math.ceil((e.clientX - r.left) / r.width * 10) * 10); }; /* todo el segmento n vale n·10 */
  barraVol.addEventListener('pointerdown', e => { audio(); barraVol.setPointerCapture(e.pointerId); desdeX(e); });
  barraVol.addEventListener('pointermove', e => { if (barraVol.hasPointerCapture(e.pointerId)) desdeX(e); });
  ['pointerup', 'pointercancel', 'lostpointercapture', 'keyup', 'blur'].forEach(ev => barraVol.addEventListener(ev, soltar));
  ajustable(barraVol, {
    leer: () => volumen[cat], poner, paso: 10,
    /* el mando no manda keyup: «soltar» = dejar de pulsar (su primera repetición llega a los 380 ms) */
    tras: e => { clearTimeout(t); if (!e.isTrusted) t = setTimeout(soltar, 450); },
    fin: (antes, cancelar) => {
      if (cancelar) { poner(antes); clearTimeout(t); cambiado = false; }
      else if (cambiado) soltar();
      else SON.ok();
    }
  });
  const fila = ajuste(nombre, des, h('div', { class: 'memoria' }, barraVol, valor));
  fila.classList.toggle('mudo', !sonido); /* atenuado: se puede ajustar, pero ahora no suena */
  return fila;
}
const PINTORES = { todos: pintarTodos, novedades: pintarNovedades, ajustes: pintarAjustes };

/* ---------- diálogo ---------- */
let dialogo = null;
/* trampa de foco: el fondo queda inerte. Los botones de ventana solo salen del tabulador: el mouse los sigue usando */
function atrapar(si) {
  const tapado = !!(carga || vistaDesc || pantallaLauncher);
  ['#cab', '#paneles', '#barra'].forEach(s => $(s).inert = si || tapado || !!visor);
  if (visor) visor.capa.inert = si;
  $('#fila').inert = $('#detalle').inert = si || tapado || !!estado.panel;
  document.querySelectorAll('#ventana button').forEach(b => { if (si) b.tabIndex = -1; else b.removeAttribute('tabindex'); });
}
function abrirDialogo(titulo, ...hijos) {
  cerrarDialogo(); cerrarMenu();
  const caja = flotante(h('div', { class: 'dialogo' }, h('h2', {}, titulo), hijos));
  const capa = h('div', { id: 'dialogo', role: 'dialog', 'aria-modal': 'true', 'aria-label': titulo }, h('div', { class: 'tapa', onclick: () => cerrarDialogo() }), caja);
  const antes = document.activeElement;
  escenario.append(capa);
  atrapar(true);
  dialogo = { capa, antes, al: null };
  anim(capa.firstChild, [{ opacity: 0 }, { opacity: 1 }], { duration: 180, easing: 'ease' });
  anim(caja, [{ opacity: 0, transform: 'scale(.96)' }, { opacity: 1, transform: 'none' }], { duration: 220, easing: E.llega });
  const b = capa.querySelector('button.bt'); if (b) b.focus({ preventScroll: true });
}
function cerrarDialogo() {
  if (!dialogo) return;
  const d = dialogo; dialogo = null;
  clearInterval(d.al);
  atrapar(false);
  d.capa.removeAttribute('id'); d.capa.style.pointerEvents = 'none';
  anim(d.capa, [{ opacity: 1 }, { opacity: 0 }], { duration: 140, easing: E.sale, fill: 'forwards' }).onfinish = () => d.capa.remove();
  if (d.antes && d.antes.isConnected) d.antes.focus({ preventScroll: true });
}
function pedirJava(j) {
  SON.error();
  const v = javaDe(j);
  const cuadros = h('div', { class: 'progreso', 'aria-hidden': 'true' });
  const texto = h('p', { 'aria-live': 'polite' }, `${j.nombre} necesita Java ${v} y no está en este equipo.`);
  const botones = h('div', { class: 'dialogo-botones' });
  botones.append(boton({ class: 'primario', id: 'b-instalar-java', onclick: () => {
    botones.replaceChildren(boton({ onclick: () => cerrarDialogo() }, 'Cancelar'));
    cuadros.replaceChildren(...Array.from({ length: 20 }, () => h('i')));
    let n = 0;
    dialogo.al = setInterval(() => {
      if (n < 20) { cuadros.children[n++].classList.add('on'); texto.textContent = `Instalando Java ${v}… ${n * 5} %`; return; }
      clearInterval(dialogo.al);
      guardado.java.push(v); guardar(); SON.ok();
      cerrarDialogo(); actualizarBarra();
      if (estado.detalle) pintarDetalle(false);
      lanzar(j.id);
    }, 140);
  } }, 'Instalar Java'), boton({ id: 'b-ir-java', onclick: () => { cerrarDialogo(); if (estado.detalle) cerrarDetalle(); irAAjustes(j.id, 'java'); } }, 'Ir a Ajustes'));
  abrirDialogo(`Falta Java ${v}`, texto, cuadros, botones);
  gestoCursor('c-alerta', 900); /* sorpresa breve: «Falta Java 17»; luego vuelve al cursor normal / apuntando */
}
/* un renglón suelto es una viñeta; {c, x} es un apartado ('tit') o un aviso ('txt') */
function itemNota(x) { return typeof x === 'string' ? h('li', {}, x) : h('li', { class: x.c }, x.x); }
const tituloNota = n => n.t ? `${n.v} · ${n.t}` : n.v;
function notasAnteriores() {
  SON.abrir();
  dialogoNuevo('Notas anteriores',
    !REAL && h('p', { class: 'mono tenue' }, 'Simulación: en Crownbit se abre la página en el navegador.'),
    h('div', { class: 'pagina-notas' }, NOTAS.slice(1, 6).map(n => h('div', {}, h('h3', {}, tituloNota(n)), h('time', { class: 'mono tenue' }, n.f), h('ul', { class: 'notas' }, n.l.map(itemNota))))),
    h('div', { class: 'dialogo-botones' }, boton({ onclick: () => cerrarDialogo() }, 'Cerrar la página')));
}

/* ---------- lanzamiento y carga ---------- */
let carga = null;
let jugando = null; /* en la app, el Minecraft abierto: {id, vid, nombre, cerrando, despues} */
let viendo = false; /* con el juego abierto, pidió ver Crownbit: la pantalla de juego no vuelve sola */
/* de «Estás jugando…» al launcher y de regreso; Minecraft no se toca */
function verCrownbit() {
  if (!carga || !jugando) return;
  viendo = true; SON.cerrar(); quitarCarga(); volverUI(); colocarFila(true); pintarCab(); actualizarBarra();
  barra.jugar.focus({ preventScroll: true, focusVisible: false });
}
function volverAJuego() {
  if (!jugando || carga || vistaDesc || pantallaLauncher) return;
  viendo = false; cerrarMenu();
  UI.forEach(s => { $(s).getAnimations().forEach(a => a.cancel()); $(s).inert = true; });
  const c = carga = { id: jugando.id, real: true, r: rectJugar(), velo: h('div'), capa: $('#carga'), t: null, listo: true };
  c.capa.hidden = false; ocultarLauncher(c);
  pintarCab();
}
/* lo que dice esa pantalla mientras se cierra */
function pintarJuego() {
  const b = $('#b-cerrar-mc'); if (!b || !jugando) return;
  b.disabled = jugando.cerrando;
  b.querySelector('.rot-mc').textContent = jugando.cerrando ? 'Cerrando…' : 'Cerrar Minecraft';
  const n = $('#juego-nota');
  if (n) n.textContent = jugando.despues ? `Cerrando ${jugando.nombre}. Después abro el otro.`
    : jugando.cerrando ? 'Minecraft está guardando y cerrándose.' : 'Sigue abierto. Al cerrarlo, se guarda como siempre.';
}
function rectLanzamiento(id) {
  let el = null;
  if (estado.panel === 'todos') el = panelEl.querySelector(`.tarjeta-juego[data-id="${id}"]`);
  if (!el && !estado.panel && bloques[id]) el = bloques[id];
  if (el) return rectDe(el);
  const g = geo();
  return { x: (W - g.bw) / 2, y: g.cy - g.bh / 2, w: g.bw, h: g.bh };
}
const insetDe = r => `inset(${r.y}px ${W - r.x - r.w}px ${H - r.y - r.h}px ${r.x}px)`;
const UI = ['#cab', '#fila', '#pildora', '#detalle', '#paneles', '#barra'];
function lanzar(id, { deshacerDetalle, sinCrecer, desde } = {}) {
  if (carga || dialogo) return;
  { /* actualizar, instalar o ver la descarga en curso: lo que toque según el estado del modpack */
    const jj = juego(id), modo = modoJugar(jj);
    if (modo !== 'jugar') {
      cancelarPendiente(); cerrarMenu(); if (deshacerDetalle) quitarDetalle();
      accionModo(jj, modo, desde || (actual() && actual().id === id ? rectJugar() : rectLanzamiento(id)));
      return;
    }
  }
  if (!estado.cuenta) { SON.error(); avisar('Añade una cuenta en Ajustes para jugar'); return; }
  cancelarPendiente(); cerrarMenu();
  const j = juego(id), v = version(j);
  if (deshacerDetalle) quitarDetalle();
  if (!REAL && !javaHay(j)) { pedirJava(j); return; } /* en la app, el Java lo revisa el motor */
  const g = geo(), r = (sinCrecer && desde) || rectLanzamiento(id), capa = $('#carga');
  SON.lanzar();
  const url = fondoDe(j);
  const velo = h('div', { class: 'velo' }, h('div', { class: 'velo-fondo' + (url ? '' : ' gris') }));
  if (url) velo.firstChild.style.backgroundImage = `url(${JSON.stringify(url)})`;
  const nombre = h('h2', {}, j.nombre);
  const marca = bannerCarga(j, nombre) || logo(j, VERTICAL ? 128 : COMPACTO ? 72 : 104);
  const detalle = h('div', { class: 'mono tenue' }, j.versiones.length > 1 ? `${v.nombre} · ${v.v}` : v.v);
  const centro = h('div', { class: 'centro-carga' }, imagenDe(j), marca || nombre, detalle);
  const pct = h('div', { class: 'pct' }, '0 %');
  const paso = h('div', { class: 'paso', 'aria-live': 'polite' }, 'Comprobando archivos');
  const avance = h('div', { class: 'avance' }, pct, paso);
  const bj = g.botones.jugar, lado = Math.min(bj.h, 96);
  /* Cancelar sale donde estaba JUGAR: ignora el segundo clic de un doble clic */
  const salio = performance.now();
  const cancelar = boton({ class: 'cancelar', 'aria-label': 'Cancelar', onclick: e => { if (e.detail > 1 || (e.detail && performance.now() - salio < 600)) return; cancelarCarga(); } }, ico('ui/cerrar'));
  Object.assign(cancelar.style, { left: (W - lado) / 2 + 'px', top: bj.y + 'px', width: lado + 'px', height: lado + 'px' });
  const lbl = h('div', { class: 'lbl' }, 'Cancelar');
  Object.assign(lbl.style, { left: (W - 200) / 2 + 'px', width: '200px', top: (bj.y + lado + 6) + 'px' });
  /* el trazo empieza a media base: la costura cae en un tramo recto y no deja muesca en ninguna esquina */
  const d = `M${W / 2},${H - P}L${P},${H - P}L${P},${P}L${W - P},${P}L${W - P},${H - P}L${W / 2 - P},${H - P}`;
  const trazo = svg('path', { d, class: 'av-b', pathLength: '1000' });
  const borde = svg('svg', { class: 'borde', 'aria-hidden': 'true' }, svg('path', { d }), trazo);
  capa.replaceChildren(velo, centro, avance, cancelar, lbl, borde);
  capa.hidden = false;
  /* sinCrecer: viene de la pantalla verde de actualizar; el velo ya está a pantalla completa y la interfaz ya estaba oculta */
  const crece = anim(velo, [{ clipPath: sinCrecer ? 'inset(0px 0px 0px 0px)' : insetDe(r) }, { clipPath: 'inset(0px 0px 0px 0px)' }], { duration: sinCrecer ? 1 : 520, easing: E.crece, fill: 'both' });
  [centro, avance, cancelar, lbl, borde].forEach(x => anim(x, [{ opacity: 0 }, { opacity: 1 }], { duration: 160, delay: sinCrecer ? 120 : 440, fill: 'backwards', easing: E.llega }));
  if (!sinCrecer) UI.forEach(s => { $(s).inert = true; anim($(s), [{ opacity: 1 }, { opacity: 0 }], { duration: 160, fill: 'forwards', easing: E.sale }); });
  cancelar.focus({ preventScroll: true });
  const c = carga = { id, r, velo, capa, t: null, listo: false };
  esperaCursor(true);
  if (REAL) { /* la misma pantalla, movida por el motor (cbJuego): no llega a 100 hasta que Minecraft corre */
    let hecho = 0;
    Object.assign(c, {
      motor: true, real: true, vid: v.id, visto: false,
      poner: (p, texto) => { hecho = Math.max(hecho, Math.min(.9, p || 0)); trazo.style.strokeDashoffset = 1000 * (1 - hecho); pct.textContent = Math.floor(hecho * 100) + ' %'; paso.textContent = texto || 'Comprobando archivos'; },
      fin: () => { trazo.style.strokeDashoffset = 0; pct.textContent = '100 %'; paso.textContent = 'Minecraft abierto'; completar(nombre, detalle, marca); }
    });
    nativo({ t: 'jugar', host: id, id: v.id });
    return;
  }
  /* el juego «abre» tras un tiempo variable: hasta entonces la barra se acerca a 90 % sin pasarlo */
  const meta = 4000 + Math.random() * 7000, inicio = performance.now() + (sinCrecer ? 0 : 520);
  const poner = p => { trazo.style.strokeDashoffset = 1000 * (1 - p); pct.textContent = Math.floor(p * 100) + ' %'; };
  const avanzar = () => {
    if (carga !== c) return;
    const t = Math.max(0, performance.now() - inicio);
    if (t >= meta) { poner(1); paso.textContent = 'Minecraft abierto'; completar(nombre, detalle, marca); return; }
    const p = .9 * (1 - Math.exp(-t / 3200));
    poner(p);
    paso.textContent = p < .15 ? 'Comprobando archivos'
      : p < .45 ? `Descargando librerías ${Math.ceil((p - .15) / .3 * 54) || 1}/54`
        : p < .7 ? `Descargando mods ${Math.ceil((p - .45) / .25 * 38) || 1}/38`
          : p < .8 ? `Preparando Java ${javaDe(j)}` : 'Iniciando Minecraft';
    c.t = setTimeout(avanzar, 100 + Math.random() * 120);
  };
  crece.finished.then(avanzar, () => {});
}
function completar(nombre, detalle, marca) {
  const c = carga;
  c.listo = true; SON.carga(); esperaCursor(false); gestoCursor('c-bien', 1600);
  c.capa.querySelectorAll('.cancelar, .lbl').forEach(x => x.remove()); /* ya no se puede cancelar */
  nombre.textContent = 'Minecraft se ha abierto';
  if (marca) marca.replaceWith(nombre);
  detalle.textContent = juego(c.id).nombre;
  c.t = setTimeout(() => ocultarLauncher(c), 900);
}
/* el launcher se oculta mientras se juega; al cerrar Minecraft vuelve como estaba */
function ocultarLauncher(c) {
  const i = RECIENTES.indexOf(c.id); if (i >= 0) RECIENTES.splice(i, 1); RECIENTES.unshift(c.id); centroPendiente = null; guardar();
  jugadosHoy.add(c.id);
  if (estado.panel) cerrarPanel(true);
  if (estado.detalle) quitarDetalle();
  forzado = null; estado.foco = c.id;
  pintarFila(); actualizarBarra();
  const cerrar = boton({ id: 'b-cerrar-mc', class: 'primario', onclick: REAL ? () => nativo({ t: 'parar' }) : cerrarJuego }, ico('ui/cerrar', 'ico2'), h('span', { class: 'rot-mc' }, 'Cerrar Minecraft'));
  const j = juego(c.id);
  const ventana = h('div', { class: 'escritorio' }, imagenDe(j), h('h2', {}, `Estás jugando ${jugando?.nombre || j.nombre}`),
    h('p', { class: 'tenue', id: 'juego-nota' }, REAL ? '' : 'Simulación: Crownbit está oculto mientras juegas.'),
    h('div', { class: 'dialogo-botones' }, cerrar, REAL && boton({ id: 'b-ver-crownbit', onclick: verCrownbit }, 'Ver Crownbit')));
  c.capa.replaceChildren(ventana);
  anim(ventana, [{ opacity: 0 }, { opacity: 1 }], { duration: 240, easing: 'ease' });
  pintarJuego();
  if (!dialogo) cerrar.focus({ preventScroll: true });
}
function volverUI() {
  UI.forEach(s => {
    const e = $(s);
    e.getAnimations().forEach(x => x.cancel()); e.inert = false;
    anim(e, [{ opacity: 0 }, { opacity: getComputedStyle(e).opacity }], { duration: 240, easing: E.llega });
  });
  marcarMosaicos();
}
function quitarCarga() {
  const c = $('#carga'); c.getAnimations().forEach(x => x.cancel()); c.hidden = true; c.replaceChildren(); carga = null;
  document.body.classList.remove('cerrada');
}
function cerrarJuego() {
  if (!carga) return;
  SON.abrir();
  quitarCarga(); volverUI(); colocarFila(true);
  barra.jugar.focus({ preventScroll: true, focusVisible: false });
}
function cancelarCarga(avisarMotor = true) {
  if (!carga || carga.listo) return;
  if (carga.motor && avisarMotor) nativo({ t: 'parar' });
  clearTimeout(carga.t); carga.listo = true; SON.cerrar(); esperaCursor(false);
  const { velo, capa, r } = carga;
  [...capa.children].forEach(x => { if (x !== velo) anim(x, [{ opacity: 1 }, { opacity: 0 }], { duration: 120, fill: 'forwards', easing: E.sale }); });
  const desde = getComputedStyle(velo).clipPath;
  velo.getAnimations().forEach(a => a.cancel());
  anim(velo, [{ clipPath: desde === 'none' ? 'inset(0px 0px 0px 0px)' : desde, opacity: 1 }, { clipPath: insetDe(r), opacity: 0 }], { duration: 360, easing: E.sale, fill: 'forwards' }).onfinish = () => { quitarCarga(); barra.jugar.focus({ preventScroll: true, focusVisible: false }); };
  volverUI();
}

/* ---------- descargas, segundo plano, errores y launcher (tandas C y D) ---------- */
/* Código de color: rosa = jugar / launcher · verde = actualización · blanco = instalar · rojo = falla */
const fmtMB = mb => mb < 1000 ? mb + ' MB' : (mb / 1000).toFixed(1).replace(/\.0$/, '') + ' GB';
const espacioNecesario = mb => 2 * mb + 500; /* el doble para descomprimir y reemplazar, más 500 MB de colchón */
const MESES = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];
const z2 = n => String(n).padStart(2, '0');
/* 'AAAA-MM-DD' → '14 dic 2026' (sin Date: no hay corrimiento por zona horaria) */
const fmtFecha = iso => { const [a, m, d] = iso.split('-').map(Number); return `${d} ${MESES[m - 1]} ${a}`; };
const fmtDia = d => `${d.getDate()} ${MESES[d.getMonth()]} ${d.getFullYear()}`;
const fmtHora = d => `${z2(d.getHours())}:${z2(d.getMinutes())}`;
const isoDia = d => `${d.getFullYear()}-${z2(d.getMonth() + 1)}-${z2(d.getDate())}`;
/* cuenta regresiva; minutos y horas truncados hacia abajo */
function faltan(ms) {
  if (ms < 60000) return 'Falta menos de 1 min';
  const min = Math.floor(ms / 60000), hs = Math.floor(min / 60), d = Math.floor(hs / 24);
  if (d) return `Faltan ${d} d` + (hs % 24 ? ` ${hs % 24} h` : '');
  if (hs) return `Faltan ${hs} h` + (min % 60 ? ` ${min % 60} min` : '');
  return min === 1 ? 'Falta 1 min' : `Faltan ${min} min`;
}
const claveV = (j, v) => `${j.id}:${v.id}`;
/* ---- whitelist y mantenimiento ---- */
const fueraWL = j => !!(j.whitelist && estado.cuenta && !(j.wl || []).includes(estado.cuenta));
function finMant(m) {               /* Date o null (sin fin) */
  if (!m || (!m.fecha && !m.hora)) return null;
  if (m.fecha) return new Date(`${m.fecha}T${m.hora || '00:00'}`);   /* solo fecha = termina al empezar ese día */
  const d = new Date(m.desde), [hh, mm] = m.hora.split(':').map(Number);  /* solo hora = la próxima vez que llegue esa hora */
  d.setHours(hh, mm, 0, 0); if (d.getTime() <= m.desde) d.setDate(d.getDate() + 1);
  return d;
}
const mantActiva = m => !!m && (!finMant(m) || Date.now() < finMant(m));
const mantBloquea = j => mantActiva(j.mant) && !(j.mant.permitidos || []).includes(estado.cuenta);
const motivoWL = j => `Pídele al admin de ${j.nombre} que te agregue a la whitelist`;
const instalado = j => j.versiones.some(v => v.instalada);
const hayAct = j => j.versiones.some(v => v.instalada && v.act);
const versionInstalada = j => j.versiones.find(v => v.instalada) || null;
const descDe = (j, v) => DESCS.find(d => d.id === j.id && d.vid === v.id);
const iraAct = (j, v) => !!(v.instalada && v.act && (v.act.forzar || !estado.usarActual[claveV(j, v)]));
const pctDe = d => Math.floor(d.p * 100) + ' %';
function modoJugar(j) {
  if (jugando && jugando.vid === version(j).id) return 'jugando';
  if (fueraWL(j)) return 'bloqueado';
  const v = version(j), d = descDe(j, v);
  if (d) return d.estado === 'error' ? 'error' : d.estado === 'cola' ? 'cola' : d.estado === 'pausa' ? 'pausa' : 'progreso';
  /* antes que instalar o actualizar: el motor tampoco deja hacer ninguna de las dos en mantenimiento */
  if (mantBloquea(j)) return 'mantenimiento';
  if (!v.instalada) return 'instalar';
  return iraAct(j, v) ? 'actualizar' : 'jugar';
}
const sufijoEstado = j => `${hayAct(j) ? 'u' : ''}${instalado(j) ? '' : 'n'}${DESCS.some(d => d.id === j.id) ? 'd' : ''}${j.whitelist ? (fueraWL(j) ? 'x' : 'w') : ''}${mantActiva(j.mant) ? 'm' : ''}`;
function etiquetaEstado(j) {
  const d = DESCS.find(x => x.id === j.id);
  const fin = mantActiva(j.mant) && finMant(j.mant);
  return (hayAct(j) && !fueraWL(j) ? ', actualización disponible' : '') + (instalado(j) ? '' : ', no instalado') + (d ? `, descargando ${pctDe(d)}` : '')
    + (fueraWL(j) ? ', no estás en la whitelist' : '') + (mantActiva(j.mant) ? ', en mantenimiento' + (fin ? ', ' + faltan(fin - Date.now()) : '') : '');
}
/* fila de marcas de la tarjeta: descargar/actualizar (o porcentaje), whitelist y mantenimiento, en ranuras fijas */
const marcaFav = () => tip(h('span', { class: 'fav-marca', 'aria-hidden': 'true' }), 'Favorito', h('img', { src: ruta('ui/favorito'), alt: '' }));
function marcaCarta(clase, lineas, icono) {        /* lineas: [l1, l2?, l3?] */
  const ls = lineas.filter(Boolean);
  const txt = h('span', { class: 'tip-txt', 'aria-hidden': 'true' }, ls.map((t, i) => h('span', { class: 'l' + (i + 1) }, t)));
  const ico = h('span', { class: 'tip-ico' }, icono);
  const m = h('span', { class: 'marca ' + clase + (ls.length > 1 ? ' varias' : ''), 'aria-hidden': 'true' }, ico, txt);
  const ranura = h('span', { class: 'ranura' }, m);
  /* --tw: ancho del texto + 3p, hacia arriba a múltiplo de 4p (4 saltos enteros) y topado para no salir de la tarjeta */
  ico.addEventListener('pointerenter', () => {
    const cara = ranura.closest('.cara'), u = 4 * P;
    const texto = Math.max(...[...txt.children].map(s => { s.style.width = 'max-content'; const an = s.offsetWidth; s.style.width = ''; return an; }));
    const tmax = Math.max(0, Math.floor((cara.offsetWidth - (ranura.offsetLeft + 3 * P) - 13 * P) / u) * u);
    m.style.setProperty('--tw', Math.min(Math.ceil((texto + 1 + 3 * P) / u) * u, tmax) + 'px');
  });
  return ranura;
}
function marcasEstado(c, j) {
  if (!instalado(j)) c.classList.add('no-instalado');
  const fila = h('div', { class: 'marcas' }), d = DESCS.find(x => x.id === j.id), fuera = fueraWL(j);
  if (d) { fila.append(h('span', { class: 'desc-pct' }, pctDe(d))); c.append(h('div', { class: 'barra-desc' }, h('i'))); }
  else if (!fuera && hayAct(j)) fila.append(marcaCarta('act', ['Actualizar'], pix('subir')));
  else if (!fuera && !instalado(j)) fila.append(marcaCarta('desc', ['Descargar'], pix('bajar')));
  if (j.whitelist) fila.append(marcaCarta('wl', [fuera ? 'No estás en la whitelist' : 'Whitelist'], pix('personita')));
  if (mantActiva(j.mant)) {
    const f = finMant(j.mant), marca = marcaCarta('mant', ['Mantenimiento', f && faltan(f - Date.now()), f && `${fmtDia(f)} · ${fmtHora(f)}`], pix('llave'));
    if (f) marca.querySelector('.l2').dataset.fin = f.getTime(); /* la actualiza relojMant */
    fila.append(marca);
  }
  c.append(fila);
  if (d) pintarMarcaDesc(c, d);
}
function pintarMarcaDesc(c, d) {
  const b = c.querySelector('.barra-desc'), t = c.querySelector('.desc-pct'); if (!b) return;
  const err = d.estado === 'error';
  b.classList.toggle('instalar', d.tipo === 'instalar'); b.classList.toggle('error', err);
  b.firstChild.style.width = Math.round(d.p * (b.offsetWidth || 200) / P) * P + 'px';
  t.textContent = err ? 'Error' : d.estado === 'cola' ? 'En cola' : d.estado === 'pausa' ? 'En pausa' : pctDe(d); t.classList.toggle('error', err);
}

/* botón JUGAR en sus estados: jugar, actualizar, instalar, progreso, cola, error, bloqueado y mantenimiento */
const rectJugar = () => { const r = rectDe(barra.jugar); return r.w ? r : { ...geo().botones.jugar }; };
function pintarJugar() {
  const b = barra.jugar; if (!b) return;
  const j = actual(), v = j && version(j), modo = j ? modoJugar(j) : 'jugar', d = j && descDe(j, v);
  const clave = modo + (j ? j.id + ':' + v.id : '') + (d ? d.tipo : '');
  if (b._pj !== clave) {
    b._pj = clave;
    [...b.classList].filter(c => c.startsWith('modo-')).forEach(c => b.classList.remove(c));
    b.classList.add('modo-' + modo); b.classList.toggle('instalando', !!d && d.tipo === 'instalar');
    const piezas = {
      jugar: [iconoEmpi('jugar'), 'Jugar'], jugando: [iconoEmpi('jugar'), 'Jugando'], actualizar: [pix('subir', 2), 'Actualizar'], instalar: [pix('bajar', 2), 'Instalar'],
      error: [pix('subir', 2), 'Reintentar'], pausa: [pix('bajar', 2), 'Reanudar'], bloqueado: [h('span', { class: 'txt' }, 'No estás en la whitelist')], mantenimiento: [pix('llave', 2), 'En mantenimiento'], cola: [h('span', { class: 'txt' }, 'En cola')], progreso: [h('span', { class: 'relleno' }), h('span', { class: 'txt' })]
    }[modo];
    b.replaceChildren(...piezas, b._marco);
  }
  if (modo === 'progreso') {
    b.querySelector('.txt').textContent = `${d.tipo === 'instalar' ? 'Instalando' : 'Actualizando'} ${pctDe(d)}`;
    b.querySelector('.relleno').style.width = Math.round(d.p * b.offsetWidth / P) * P + 'px';
  }
  const finM = modo === 'mantenimiento' && finMant(j.mant);
  b.setAttribute('aria-label', !j ? 'Jugar: elige primero una versión' : {
    bloqueado: j && `${j.nombre}: no estás en la whitelist`, mantenimiento: j && `${j.nombre} está en mantenimiento` + (finM ? `, ${faltan(finM - Date.now())}` : ''),
    jugar: `Jugar ${j.nombre}`, jugando: `${j.nombre} está abierto. Ver o cerrar Minecraft`, actualizar: `Actualizar ${j.nombre} a ${v.act && v.act.v}`, instalar: `Instalar ${j.nombre}, ${fmtMB(v.mb)}`,
    progreso: d && `${d.tipo === 'instalar' ? 'Instalando' : 'Actualizando'} ${j.nombre}, ${pctDe(d)}. Abrir progreso`, cola: `${j.nombre} en cola`, pausa: j && `Reanudar la descarga de ${j.nombre}`, error: `Reintentar la descarga de ${j.nombre}`
  }[modo]);
}
function accionModo(j, modo, desde) {
  const v = version(j);
  if (modo === 'jugando') volverAJuego();
  else if (modo === 'bloqueado') { SON.bloqueado(); avisar(motivoWL(j)); }
  else if (modo === 'mantenimiento') { const f = finMant(j.mant); SON.bloqueado(); avisar(`${j.nombre} está en mantenimiento. ${f ? faltan(f - Date.now()) : 'Vuelve en un rato.'}`); }
  else if (modo === 'actualizar') iniciarDescarga(j, v, 'actualizar', desde);
  else if (modo === 'instalar') iniciarDescarga(j, v, 'instalar', desde);
  else if (modo === 'progreso') abrirVistaDesc(descDe(j, v), desde);
  else if (modo === 'pausa') { const d = descDe(j, v); reanudarDescarga(d); abrirVistaDesc(d, desde); }
  else if (modo === 'cola') avisar(`${j.nombre} empezará al terminar la descarga actual`);
  else if (modo === 'error') { const d = descDe(j, v); reintentar(d); abrirVistaDesc(d, desde); }
}

/* ---- notificaciones abajo a la derecha ---- */
function quitarNoti(n) {
  if (n._saliendo) return; n._saliendo = true;
  anim(n, [{ opacity: 1, transform: 'none' }, { opacity: 0, transform: `translateX(${P * 2}px)` }], { duration: 160, easing: E.sale, fill: 'forwards' }).onfinish = () => n.remove();
}
function notificar(titulo, sub, tono = 'blanco', mudo) {
  if (tono !== 'error' && !mudo) SON.notificacion(); /* el error ya suena donde ocurre */
  const cont = $('#notis');
  cont.style.bottom = (H - geo().ybar + 24) + 'px';
  const ic = tono === 'error' ? h('span', { class: 'ic png' }, ico('ui/aviso', 'ico2'))
    : tono === 'rosa' ? h('span', { class: 'ic png' }, ico('ui/launcher', 'ico2'))
      : h('span', { class: 'ic' }, pix(tono === 'verde' ? 'subir' : 'bajar'));
  const n = h('div', { class: 'noti ' + tono, role: 'status' }, ic, h('div', {}, h('b', {}, titulo), h('small', {}, sub)));
  cont.prepend(n);
  anim(n, [{ opacity: 0, transform: `translateX(${P * 4}px)` }, { opacity: 1, transform: 'none' }], { duration: 220, easing: E.llega, fill: 'backwards' });
  [...cont.children].filter(x => !x._saliendo).slice(3).forEach(quitarNoti);
  setTimeout(() => quitarNoti(n), 4000);
}

/* ---- indicador en la cabecera ---- */
const principalDesc = () => DESCS.find(d => d.estado === 'activa') || DESCS.find(d => d.estado === 'error') || DESCS[0] || null;
const claveInd = d => `${d.id}|${d.estado === 'error' ? 'e' : d.estado === 'pausa' ? 'p' : d.tipo}|${DESCS.length}`;
function rellenarIndicador(b, d) {
  const j = juego(d.id), err = d.estado === 'error';
  b.querySelector('.nom').textContent = err ? `Error · ${j.nombre}` : j.nombre;
  b.querySelector('.pct').textContent = err ? '' : d.estado === 'pausa' ? 'En pausa' : pctDe(d);
  const car = b.querySelector('.carril');
  car.firstChild.style.width = Math.round(d.p * (car.offsetWidth || 200) / P) * P + 'px';
  b.setAttribute('aria-label', err ? `Error al ${d.tipo === 'instalar' ? 'instalar' : 'actualizar'} ${j.nombre}. Abrir` : `${d.tipo === 'instalar' ? 'Instalando' : 'Actualizando'} ${j.nombre}, ${pctDe(d)}. Abrir progreso`);
}
function indicadorDesc() {
  const d = principalDesc(); if (!d) return null;
  const tono = d.estado === 'error' ? 'error' : d.tipo === 'instalar' ? 'blanco' : 'verde';
  const flecha = pix('bajar'); flecha.classList.add(tono);
  if (tono !== 'error' && d.estado !== 'pausa') flecha.classList.add('vaiven'); /* vaivén de la flecha mientras descarga */
  const b = boton({ id: 'b-desc', class: 'indicador ' + tono, onclick: () => abrirVistaDesc(principalDesc(), rectDe(b)) },
    flecha, h('span', { class: 'txt' }, h('span', { class: 'nom' }), h('span', { class: 'pct' })), DESCS.length > 1 && h('span', { class: 'chip' }, '+' + (DESCS.length - 1)), h('i', { class: 'carril' }, h('b')));
  b._clave = claveInd(d);
  rellenarIndicador(b, d);
  return b;
}
function refrescarIndicador(retraso = 0) {
  const reloj = $('#cab .reloj'); if (!reloj) return;
  const previo = $('#b-desc'), d = principalDesc();
  if (!d || vistaDesc || pantallaLauncher) {
    if (previo) { previo.removeAttribute('id'); previo._saliendo = true; anim(previo, [{ opacity: 1 }, { opacity: 0 }], { duration: 160, easing: E.sale, fill: 'forwards' }).onfinish = () => previo.remove(); }
    return;
  }
  if (previo && previo._clave === claveInd(d)) { rellenarIndicador(previo, d); return; }
  const nuevo = indicadorDesc();
  if (previo) previo.replaceWith(nuevo);
  else { reloj.prepend(nuevo); anim(nuevo, [{ opacity: 0, transform: `translateY(${P * 2}px)` }, { opacity: 1, transform: 'none' }], { duration: 200, delay: retraso, easing: E.llega, fill: 'backwards' }); }
}

/* ---- descargas ---- */
function iniciarDescarga(j, v, tipo, desde) {
  if (fueraWL(j)) { avisar(motivoWL(j)); return; }
  if (descDe(j, v)) return;
  const mb = tipo === 'actualizar' ? v.act.mb : v.mb, nec = espacioNecesario(mb), libre = FALLO === 'espacio' ? nec - 380 : 40000;
  if (libre < nec) { sinEspacio(j, v, tipo, nec, libre); return; }
  const activa = DESCS.find(x => x.estado === 'activa');
  const d = {
    id: j.id, vid: v.id, tipo, desde: v.v, hasta: tipo === 'actualizar' ? v.act.v : v.v, mb, archivos: tipo === 'actualizar' ? 112 : 486, p: 0,
    estado: activa ? 'cola' : 'activa', fallo: null, t: null, falloEn: null, dur: tipo === 'actualizar' ? 6000 + Math.random() * 3000 : 9000 + Math.random() * 3000
  };
  DESCS.push(d);
  refrescarEstados();
  if (activa) { notificar('En cola', `${j.nombre} empezará al terminar ${juego(activa.id).nombre}`, 'blanco'); return; }
  abrirVistaDesc(d, desde || rectJugar());
  d.t = setTimeout(() => tic(d), vistaDesc ? 600 : 120);
}
function sinEspacio(j, v, tipo, nec, libre) {
  SON.error();
  const act = tipo === 'actualizar', forzada = act && v.act.forzar;
  const botones = h('div', { class: 'dialogo-botones' });
  if (act && !forzada) botones.append(boton({ class: 'primario', id: 'b-espacio-actual', onclick: () => { estado.usarActual[claveV(j, v)] = true; cerrarDialogo(); actualizarBarra(); lanzar(j.id); } }, 'Jugar con la versión actual'));
  botones.append(boton({ id: 'b-espacio-ok', onclick: () => cerrarDialogo() }, 'Entendido'));
  dialogoNuevo('No hay espacio suficiente',
    h('p', {}, `Para ${act ? 'actualizar' : 'instalar'} ${j.nombre} necesitas ${fmtMB(nec)} libres y tienes ${fmtMB(libre)}. Libera espacio en el disco e inténtalo de nuevo.`),
    h('p', { class: 'tenue' }, `La ${act ? 'actualización' : 'instalación'} se canceló.`),
    forzada && h('p', { class: 'tenue' }, 'Esta actualización es obligatoria: no puedes jugar hasta actualizar.'), botones);
}
function tic(d) {
  clearTimeout(d.t);
  if (d.real || d.estado !== 'activa' || !DESCS.includes(d)) return; /* las reales las mueve el motor */
  d.p = Math.min(1, d.p + 120 / d.dur * (.6 + Math.random() * .8));
  if (FALLO && FALLO !== 'espacio') {
    if (d.falloEn == null) d.falloEn = Math.max(d.p + .05, .3 + Math.random() * .15);
    if (d.p >= d.falloEn && d.p < 1) { fallarDescarga(d, FALLO); return; }
  }
  progresoUI(d);
  if (d.p >= 1) terminarDescarga(d); else d.t = setTimeout(() => tic(d), 120);
}
function textoPaso(d) {
  if (d.estado === 'pausa') return 'Descarga en pausa: lo descargado se conserva';
  if (d.real) return d.texto || '';
  if (d.p < .05) return 'Comprobando espacio';
  const n = Math.max(1, Math.min(d.archivos, Math.round(d.p * d.archivos)));
  const fase = d.p < .85 ? 'Descargando' : d.tipo === 'instalar' ? 'Instalando' : 'Aplicando';
  return `${fase} ${n} de ${d.archivos} archivos`;
}
/* cada tic solo cambia texto y anchos: nada de recrear elementos */
function progresoUI(d) {
  if (vistaDesc && vistaDesc.d === d) {
    vistaDesc.pct.textContent = pctDe(d); vistaDesc.trazo.style.strokeDashoffset = 1000 * (1 - d.p);
    if (d.estado !== 'error') vistaDesc.paso.textContent = textoPaso(d);
  }
  document.querySelectorAll(`[data-id="${d.id}"] .cara`).forEach(c => pintarMarcaDesc(c, d));
  const j = actual(); if (j && j.id === d.id) pintarJugar();
  refrescarIndicador();
}
function siguiente() {
  if (DESCS.some(x => x.estado === 'activa')) return;
  const n = DESCS.find(x => x.estado === 'cola'); if (!n) return;
  n.estado = 'activa'; n.t = setTimeout(() => tic(n), 120);
}
function terminarDescarga(d) {
  const j = juego(d.id), v = j.versiones.find(x => x.id === d.vid);
  DESCS.splice(DESCS.indexOf(d), 1); d.estado = 'hecha';
  if (d.tipo === 'actualizar') { v.v = v.act.v; v.mb += v.act.mb; delete v.act; delete estado.usarActual[claveV(j, v)]; }
  else { v.instalada = true; delete v.restos; }
  siguiente();
  const vis = vistaDesc && vistaDesc.d === d;
  if (vis) {
    vistaDesc.pct.textContent = '100 %'; vistaDesc.trazo.style.strokeDashoffset = 0;
    vistaDesc.estadoT.textContent = d.tipo === 'actualizar' ? 'Actualizado' : 'Instalado';
    vistaDesc.paso.textContent = `Listo: ${d.hasta}`; esperaCursor(false);
  }
  SON.descargaLista(); gestoCursor('c-bien', 900);
  refrescarEstados();
  if (d.tipo === 'actualizar') {
    if (vis) vistaDesc.t = setTimeout(() => lanzarDesdeVista(j), 500);
    else notificar('Actualizado', `${j.nombre} ${d.hasta}`, 'verde', true);
  } else {
    notificar('Instalado', j.nombre, 'blanco', true); /* instalar nunca lanza solo */
    if (vis) vistaDesc.t = setTimeout(() => cerrarVista(false), 700);
  }
}
const textoFallo = d => {
  const j = juego(d.id), v = j.versiones.find(x => x.id === d.vid), verbo = d.tipo === 'instalar' ? 'instalar' : 'actualizar';
  const red = d.fallo === 'red';
  return {
    titulo: red ? 'No hay internet' : 'No se pudo conectar',
    cuerpo: (red ? `No hay internet. Conéctate a una red para ${verbo}.` : 'Lo sentimos, no se pudo conectar con los servidores. Inténtalo de nuevo en unos minutos.'),
    forzada: d.tipo === 'actualizar' && !!(v.act && v.act.forzar)
  };
};
function fallarDescarga(d, tipo) {
  clearTimeout(d.t); d.estado = 'error'; d.fallo = tipo;
  SON.error();
  progresoUI(d);
  const j = juego(d.id);
  if (vistaDesc && vistaDesc.d === d) { esperaCursor(false); vistaFallo(d); } else notificar(textoFallo(d).titulo, j.nombre, 'error');
  siguiente(); refrescarEstados();
}
function vistaFallo(d) {
  const v = vistaDesc, j = juego(d.id), t = textoFallo(d), bj = geo().botones.jugar;
  v.borde.classList.add('fallo'); v.pct.classList.add('tenue');
  const icono = ico('ui/aviso', 'ico-fallo'); v.img.replaceWith(icono); v.img = icono;
  v.estadoT.hidden = true; v.sub.hidden = true; v.paso.textContent = 'Descarga detenida'; /* el cuerpo ya dice el motivo: sin título repetido */
  v.cuerpo = h('p', { class: 'cuerpo-fallo', role: 'alert' }, t.cuerpo, t.forzada && h('br'), t.forzada && 'Esta actualización es obligatoria: no puedes jugar con la versión actual.');
  v.estadoT.after(v.cuerpo);
  v.segundo.hidden = true; v.lbl.hidden = true;
  const fila = h('div', { class: 'desc-botones' },
    boton({ class: 'primario', id: 'b-reintentar', onclick: () => reintentar(d) }, 'Reintentar'),
    d.tipo === 'actualizar' && !t.forzada && boton({ id: 'b-jugar-actual', onclick: () => { estado.usarActual[claveV(j, j.versiones.find(x => x.id === d.vid))] = true; clearTimeout(d.t); DESCS.splice(DESCS.indexOf(d), 1); siguiente(); refrescarEstados(); lanzarDesdeVista(j); } }, 'Jugar con la versión actual'),
    null);
  fila.style.top = bj.y + 'px';
  v.fila = fila; v.capa.append(fila);
  anim(fila, [{ opacity: 0 }, { opacity: 1 }], { duration: 160, easing: E.llega, fill: 'backwards' });
  fila.firstChild.focus({ preventScroll: true });
}
function vistaRestaurar(v) {
  const d = v.d, j = juego(d.id);
  v.borde.classList.remove('fallo'); v.pct.classList.remove('tenue');
  const img = imagenDe(j); v.img.replaceWith(img); v.img = img;
  v.estadoT.textContent = d.tipo === 'actualizar' ? 'Actualizando' : 'Instalando'; v.estadoT.hidden = false; v.sub.hidden = false;
  if (v.cuerpo) { v.cuerpo.remove(); v.cuerpo = null; }
  if (v.fila) { v.fila.remove(); v.fila = null; }
  v.segundo.hidden = false; v.lbl.hidden = false; v.segundo.focus({ preventScroll: true });
}
function reintentar(d) {
  FALLO = null; pintarSim();
  d.falloEn = null; d.fallo = null;
  d.estado = DESCS.some(x => x !== d && x.estado === 'activa') ? 'cola' : 'activa';
  if (vistaDesc && vistaDesc.d === d) { vistaRestaurar(vistaDesc); esperaCursor(true); }
  progresoUI(d); refrescarEstados();
  if (d.estado === 'activa') d.t = setTimeout(() => tic(d), 120);
  else notificar('En cola', `${juego(d.id).nombre} empezará al terminar la descarga actual`, 'blanco');
}
/* las canceladas, hasta que el motor confirme: un último aviso de progreso no debe reabrir la pantalla */
const canceladas = new Map();
function estadoPausa(d) {
  const p = d.estado === 'pausa', v = vistaDesc;
  if (v && v.d === d) {
    v.pausaB.querySelector('.txt').textContent = p ? 'Reanudar' : 'Pausar';
    v.estadoT.textContent = p ? 'En pausa' : d.tipo === 'actualizar' ? 'Actualizando' : 'Instalando';
    esperaCursor(!p);
  }
  progresoUI(d);
}
const otraActiva = d => DESCS.some(x => x !== d && x.estado === 'activa');
function pausarDescarga(d) {
  if (d.estado !== 'activa') return;
  clearTimeout(d.t); d.estado = 'pausa'; SON.cerrar();
  if (d.real) nativo({ t: 'pausar', id: d.vid });
  estadoPausa(d); refrescarEstados();
}
function reanudarDescarga(d) {
  if (d.estado !== 'pausa') return;
  if (otraActiva(d)) { SON.error(); avisar('Espera a que termine la otra descarga o páusala'); return; }
  d.estado = 'activa'; SON.ok();
  if (d.real) { canceladas.delete(d.vid); nativo({ t: 'reanudar', host: d.id, id: d.vid }); } else d.t = setTimeout(() => tic(d), 120);
  estadoPausa(d); refrescarEstados();
}
function cancelarDescarga(d) {
  if (d.real) {
    if (d.estado === 'pausa' && otraActiva(d)) { SON.error(); avisar('Pausa o cancela primero la otra descarga'); return; }
    canceladas.set(d.vid, d); nativo({ t: 'cancelar', id: d.vid });
  }
  SON.cerrar();
  clearTimeout(d.t); const i = DESCS.indexOf(d); if (i >= 0) DESCS.splice(i, 1); d.estado = 'cancelada';
  if (vistaDesc && vistaDesc.d === d) cerrarVista(false);
  siguiente(); refrescarEstados();
}
function pausarDescargas() { DESCS.forEach(d => { clearTimeout(d.t); d.pausada = true; }); }
function reanudarDescargas() { DESCS.forEach(d => { if (d.pausada) { d.pausada = false; if (d.estado === 'activa') d.t = setTimeout(() => tic(d), 120); } }); }
/* repinta lo que depende del estado de instalación / descarga sin tocar lo demás */
/* quien queda fuera de la whitelist a mitad de una descarga la pierde */
function cortarSinWL() {
  const cortadas = DESCS.filter(d => fueraWL(juego(d.id)));
  if (!cortadas.length) return;
  cortadas.forEach(d => { clearTimeout(d.t); DESCS.splice(DESCS.indexOf(d), 1); d.estado = 'cancelada'; });
  if (vistaDesc && cortadas.includes(vistaDesc.d)) cerrarVista(false);
  siguiente();
  cortadas.forEach(d => notificar('Descarga cancelada', `${juego(d.id).nombre}: no estás en la whitelist`, 'error'));
}
function refrescarEstados() {
  if (!barra.version) return;
  cortarSinWL();
  const foco = document.activeElement, eraBloque = foco && foco.classList && foco.classList.contains('bloque') ? foco.dataset.id : null;
  pintarFila(false);
  if (eraBloque && bloques[eraBloque] && !foco.isConnected) bloques[eraBloque].focus({ preventScroll: true });
  actualizarBarra();
  if (estado.panel === 'todos' && panelEl && panelEl._rej) pintarRejilla(0);
  if (estado.panel === 'ajustes' && estado.pestAjustes === 'juego') pintarAjustes();
  refrescarIndicador();
}

/* ---- pantalla completa de actualizar / instalar ---- */
function bordeSvg(tono) {
  const d = `M${W / 2},${H - P}L${P},${H - P}L${P},${P}L${W - P},${P}L${W - P},${H - P}L${W / 2 - P},${H - P}`;
  const trazo = svg('path', { d, class: 'av-b', pathLength: '1000' });
  return { trazo, el: svg('svg', { class: 'borde ' + tono, 'aria-hidden': 'true' }, svg('path', { d }), trazo) };
}
function abrirVistaDesc(d, desde) {
  if (!d || vistaDesc || carga || dialogo || pantallaLauncher) return;
  cerrarMenu(); cancelarPendiente();
  const j = juego(d.id), g = geo(), capa = $('#descarga'), r = desde || rectJugar(), bj = g.botones.jugar, lado = Math.min(bj.h, 96);
  capa.getAnimations().forEach(a => a.cancel()); capa.classList.remove('launcher');
  SON.abrir();
  const url = fondoDe(j);
  const velo = h('div', { class: 'velo' }, h('div', { class: 'velo-fondo' + (url ? '' : ' gris') }));
  if (url) velo.firstChild.style.backgroundImage = `url(${JSON.stringify(url)})`;
  const marca = logo(j, VERTICAL ? 128 : COMPACTO ? 72 : 104);
  const img = imagenDe(j);
  const estadoT = h('p', { class: 'desc-estado' }, d.tipo === 'actualizar' ? 'Actualizando' : 'Instalando');
  const sub = h('p', { class: 'mono tenue' }, d.tipo === 'actualizar' ? `${d.desde} → ${d.hasta}` : d.mb ? `${d.hasta} · ${fmtMB(d.mb)}` : d.hasta);
  const centro = h('div', { class: 'centro-carga cdesc' }, img, bannerCarga(j, h('h2', {}, j.nombre)) || marca || h('h2', {}, j.nombre), estadoT, sub);
  const pct = h('div', { class: 'pct' }, '0 %'), paso = h('div', { class: 'paso', 'aria-live': 'polite' }, 'Comprobando espacio');
  const avance = h('div', { class: 'avance' }, pct, paso);
  const salio = performance.now(), guardia = e => e.detail > 1 || (e.detail && performance.now() - salio < 600);
  const segundo = boton({ class: 'segundo', 'aria-label': 'Segundo plano', onclick: e => { if (!guardia(e)) segundoPlano(); } }, pix('bajar', 2));
  Object.assign(segundo.style, { left: (W - lado) / 2 + 'px', top: bj.y + 'px', width: lado + 'px', height: lado + 'px' });
  const lbl = h('div', { class: 'lbl' }, 'Segundo plano · Esc');
  Object.assign(lbl.style, { left: (W - 200) / 2 + 'px', width: '200px', top: (bj.y + lado + 6) + 'px' });
  const cancelarT = boton({ class: 'cancelar-d', onclick: e => { if (!guardia(e)) cancelarDescarga(d); } }, 'Cancelar');
  const pausaB = boton({ class: 'pausa-d', onclick: e => { if (!guardia(e)) (d.estado === 'pausa' ? reanudarDescarga : pausarDescarga)(d); } }, h('span', { class: 'txt' }, 'Pausar'));
  const controles = h('div', { class: 'desc-izq' }, pausaB, cancelarT);
  const { trazo, el: borde } = bordeSvg(d.tipo === 'actualizar' ? 'verde' : 'blanco');
  capa.replaceChildren(velo, centro, avance, segundo, lbl, controles, borde);
  capa.hidden = false;
  anim(velo, [{ clipPath: insetDe(r) }, { clipPath: 'inset(0px 0px 0px 0px)' }], { duration: 520, easing: E.crece, fill: 'both' });
  [centro, avance, segundo, lbl, controles, borde].forEach(x => anim(x, [{ opacity: 0 }, { opacity: 1 }], { duration: 160, delay: 440, fill: 'backwards', easing: E.llega }));
  UI.forEach(s => { $(s).inert = true; anim($(s), [{ opacity: 1 }, { opacity: 0 }], { duration: 160, fill: 'forwards', easing: E.sale }); });
  vistaDesc = { d, capa, velo, trazo, borde, pct, paso, estadoT, sub, img, centro, segundo, lbl, cancelarT, pausaB, t: null };
  segundo.focus({ preventScroll: true });
  if (d.estado === 'error') { progresoUI(d); vistaFallo(d); } else estadoPausa(d); /* sobre botones sigue «señalar» (c-clic gana) */
}
function cerrarVista(haciaIndicador) {
  const v = vistaDesc; if (!v) return;
  clearTimeout(v.t); vistaDesc = null; esperaCursor(false);
  let r;
  refrescarIndicador(150);
  if (haciaIndicador && DESCS.length) { const ind = $('#b-desc'); r = ind ? rectDe(ind) : rectJugar(); } else r = rectJugar();
  const { velo, capa } = v;
  [...capa.children].forEach(x => { if (x !== velo) anim(x, [{ opacity: 1 }, { opacity: 0 }], { duration: 120, fill: 'forwards', easing: E.sale }); });
  const desde = getComputedStyle(velo).clipPath;
  velo.getAnimations().forEach(a => a.cancel());
  anim(velo, [{ clipPath: desde === 'none' ? 'inset(0px 0px 0px 0px)' : desde, opacity: 1 }, { clipPath: insetDe(r), opacity: 0 }], { duration: 360, easing: E.sale, fill: 'forwards' }).onfinish = () => {
    if (vistaDesc || pantallaLauncher) return;
    capa.hidden = true; capa.replaceChildren();
    if (!dialogo && barra.jugar) barra.jugar.focus({ preventScroll: true, focusVisible: false });
  };
  volverUI();
}
function segundoPlano() {
  const v = vistaDesc; if (!v) return;
  SON.cerrar();
  if (v.d.estado === 'hecha' && v.d.tipo === 'actualizar') notificar('Actualizado', `${juego(v.d.id).nombre} ${v.d.hasta}`, 'verde');
  cerrarVista(true);
}
/* termina una actualización mirando la pantalla: el verde se desvanece sobre la carga rosa del juego */
function lanzarDesdeVista(j) {
  const v = vistaDesc; if (!v) return;
  if (carga || dialogo || !estado.cuenta || !javaHay(j) || modoJugar(j) !== 'jugar') { cerrarVista(false); return; }
  clearTimeout(v.t); vistaDesc = null; esperaCursor(false);
  lanzar(j.id, { sinCrecer: true, desde: rectJugar() });
  anim(v.capa, [{ opacity: 1 }, { opacity: 0 }], { duration: 240, easing: E.sale, fill: 'forwards' }).onfinish = () => {
    if (vistaDesc || pantallaLauncher) return;
    v.capa.hidden = true; v.capa.replaceChildren(); v.capa.getAnimations().forEach(a => a.cancel());
  };
  refrescarIndicador();
}
function quitarVistaYa() {
  if (vistaDesc) clearTimeout(vistaDesc.t);
  vistaDesc = null;
  if (pantallaLauncher) { clearTimeout(pantallaLauncher.t); clearInterval(pantallaLauncher.al); }
  pantallaLauncher = null;
  if (!carga) esperaCursor(false);
  const c = $('#descarga'); c.getAnimations().forEach(a => a.cancel()); c.hidden = true; c.replaceChildren(); c.classList.remove('launcher');
}

/* ---- launcher: aviso en la cabecera, pantalla obligatoria y actualización ---- */
function botonLauncher() {
  if (!LAUNCHER.nueva || LAUNCHER.obligatoria) return null;
  return tip(boton({ id: 'b-act-launcher', class: 'act-launcher', 'aria-label': `Actualización de Crownbit disponible: ${LAUNCHER.nueva}`, onclick: dialogoLauncher }), 'Actualizar Crownbit', pix('recargar'));
}
function flipReloj(mover, antes) {
  mover.forEach((e, i) => {
    if (!e.isConnected) return;
    const dx = Math.round((antes[i] - e.getBoundingClientRect().left) / ESCALA);
    if (dx) anim(e, [{ transform: `translateX(${dx}px)` }, { transform: 'none' }], { duration: 240, easing: E.llega });
  });
}
function avisoLauncher(v) {
  if (LAUNCHER.nueva) { avisar('La actualización ya está en la cabecera'); return; }
  LAUNCHER.nueva = typeof v === 'string' ? v : '4.1.0';
  const reloj = $('#cab .reloj'); if (!reloj) return;
  /* FLIP: la hora y la fecha se desplazan a la izquierda lo que ocupa el icono nuevo */
  const mover = [...reloj.children], antes = mover.map(e => e.getBoundingClientRect().left);
  const b = botonLauncher(); elFecha.after(b);
  flipReloj(mover, antes);
  anim(b, [{ opacity: 0, transform: `translateY(${P * 2}px)` }, { opacity: 1, transform: 'none' }], { duration: 200, delay: 80, easing: E.llega, fill: 'backwards' });
  SON.notificacion();
}
function dialogoLauncher() {
  SON.abrir();
  dialogoNuevo('Actualizar Crownbit',
    h('p', {}, `Hay una versión nueva: ${LAUNCHER.nueva}. Crownbit se va a reiniciar.`),
    DESCS.length > 0 && h('p', { class: 'tenue' }, 'Las descargas en curso se pausarán y seguirán al volver.'),
    h('div', { class: 'dialogo-botones' },
      boton({ class: 'primario', id: 'b-lanz-ahora', onclick: () => { cerrarDialogo(); actualizarLauncher(); } }, 'Actualizar ahora'),
      boton({ id: 'b-lanz-luego', onclick: () => cerrarDialogo() }, 'Más tarde')));
}
function entrarPantallaNegra(capa) {
  capa.getAnimations().forEach(a => a.cancel()); capa.classList.add('launcher');
  UI.forEach(s => { $(s).inert = true; anim($(s), [{ opacity: 1 }, { opacity: 0 }], { duration: 160, fill: 'forwards', easing: E.sale }); });
  capa.hidden = false;
  anim(capa, [{ opacity: 0 }, { opacity: 1 }], { duration: 240, easing: E.llega });
}
function launcherObligatorio() {
  if (carga || vistaDesc || pantallaLauncher) return;
  cerrarMenu(); cerrarDialogo(); cancelarPendiente();
  LAUNCHER.obligatoria = true; LAUNCHER.nueva = LAUNCHER.nueva || '4.1.0';
  const capa = $('#descarga');
  const actualizar = boton({ class: 'primario', id: 'b-lanz-actualizar', onclick: () => actualizarLauncher() }, 'Actualizar');
  const salirB = boton({ id: 'b-lanz-salir', 'data-mantener': '1000', onclick: salir }, 'Salir');
  capa.replaceChildren(h('div', { class: 'velo' }), h('div', { class: 'centro-carga cdesc' },
    h('img', { class: 'corona', src: CORONA, alt: '' }), h('h2', { class: 'lanz-ob' }, 'Necesitas actualizar Crownbit para seguir'),
    h('p', { class: 'tenue' }, `Hay una versión obligatoria: ${LAUNCHER.nueva}.`), h('div', { class: 'dialogo-botones' }, actualizar, salirB), h('p', { class: 'tenue mantener-nota' }, 'Mantén pulsado para cerrar')));
  pantallaLauncher = { capa, t: null, ob: true };
  entrarPantallaNegra(capa);
  refrescarIndicador();
  actualizar.focus({ preventScroll: true });
}
function pantallaMantGlobal() {
  if (salida || (!carga && !$('#carga').hidden)) return; /* con la app cerrada no hay pantalla: sale al volver a abrir */
  /* con Minecraft cargando o abierto, o Crownbit actualizándose, espera: ticMant lo vuelve a intentar */
  if (carga || (pantallaLauncher && !pantallaLauncher.mant)) { relojMant(); return; }
  cerrarMenu(); cerrarDialogo(); cancelarPendiente(); pausarDescargas();
  DESCS.filter(d => d.real && d.estado === 'activa').forEach(d => { d.porMant = true; pausarDescarga(d); });
  if (vistaDesc) quitarVistaYa();
  [...$('#notis').children].filter(n => n.textContent.startsWith('Terminó el mantenimiento')).forEach(n => n.remove());
  const capa = $('#descarga'), { el: borde } = bordeSvg('amarillo'), fin = finMant(LAUNCHER.mant), ya = !!pantallaLauncher;
  const cerrar = boton({ id: 'b-mant-cerrar', 'data-mantener': '1000', onclick: salir }, 'Cerrar');
  capa.replaceChildren(h('div', { class: 'velo' }), h('div', { class: 'centro-carga cdesc' },
    h('img', { class: 'corona', src: CORONA, alt: '' }), h('h2', { class: 'lanz-ob' }, 'En mantenimiento'),
    h('p', { class: 'tenue' }, fin ? 'Estamos haciendo unos ajustes. Cuando terminemos, esta pantalla se quita sola.' : 'Estamos haciendo unos ajustes. Vuelve en un rato.'),
    ...(fin ? [h('p', { class: 'mant-cuenta', 'aria-live': 'polite' }, faltan(fin - Date.now())), h('p', { class: 'mant-fecha' }, `Termina el ${fmtDia(fin)}, ${fmtHora(fin)}`)] : []),
    h('div', { class: 'dialogo-botones' }, cerrar), h('p', { class: 'tenue mantener-nota' }, 'Mantén pulsado para cerrar')), borde);
  pantallaLauncher = { capa, t: null, al: null, mant: true };
  if (ya) capa.getAnimations().forEach(a => a.cancel()); else { SON.bloqueado(); entrarPantallaNegra(capa); }
  refrescarIndicador();
  cerrar.focus({ preventScroll: true });
  relojMant();
}
function levantarMantGlobal() {
  LAUNCHER.mant = null; simGlobal = 0; pintarSim(); relojMant();
  const L = pantallaLauncher;
  if (!L || !L.mant) return;
  anim(L.capa, [{ opacity: 1 }, { opacity: 0 }], { duration: 240, easing: E.sale, fill: 'forwards' }).onfinish = () => {
    if (pantallaLauncher !== L) return;
    quitarVistaYa(); volverUI(); reanudarDescargas();
    DESCS.filter(d => d.porMant).forEach(d => { d.porMant = false; reanudarDescarga(d); });
    notificar('Terminó el mantenimiento', 'Ya puedes jugar', 'rosa');
  };
}
/* se levantan solos: el intervalo existe solo mientras haya algún mantenimiento (arranca o se para aquí) */
let tMant = 0;
function relojMant() {
  if (!LAUNCHER.mant && !JUEGOS.some(j => j.mant)) { clearInterval(tMant); tMant = 0; return; }
  if (!tMant) tMant = setInterval(ticMant, 1000);
}
function ticMant() {
  document.querySelectorAll('.marca.mant .l2[data-fin]').forEach(x => { x.textContent = faltan(x.dataset.fin - Date.now()); });
  const vencidos = JUEGOS.filter(j => j.mant && !mantActiva(j.mant));
  if (vencidos.length) {
    vencidos.forEach(j => delete j.mant);
    refrescarEstados(); pintarSim();
    vencidos.forEach(j => avisar(`Terminó el mantenimiento de ${j.nombre}`));
  } else pintarJugar();
  if (LAUNCHER.mant) {
    if (!mantActiva(LAUNCHER.mant)) levantarMantGlobal();
    else if (!(pantallaLauncher && pantallaLauncher.mant)) pantallaMantGlobal();
    else { const c = $('.mant-cuenta'), f = finMant(LAUNCHER.mant); if (c && f) c.textContent = faltan(f - Date.now()); }
  }
  relojMant();
}
function actualizarLauncher() {
  if (carga || vistaDesc || (pantallaLauncher && !pantallaLauncher.ob)) return;
  cerrarMenu(); cerrarDialogo(); cancelarPendiente();
  const capa = $('#descarga'), nueva = LAUNCHER.nueva || '4.1.0';
  pausarDescargas();
  const estadoT = h('p', { class: 'desc-estado' }, 'Actualizando'), pct = h('div', { class: 'pct' }, '0 %'), paso = h('div', { class: 'paso', 'aria-live': 'polite' }, 'Comprobando archivos');
  const { trazo, el: borde } = bordeSvg('rosa');
  const nuevo = [h('div', { class: 'velo' }), h('div', { class: 'centro-carga cdesc' }, h('img', { class: 'corona', src: CORONA, alt: '' }), h('h2', { class: 'lanz' }, 'Crownbit'), estadoT, h('p', { class: 'mono tenue' }, `${LAUNCHER.v} → ${nueva}`)), h('div', { class: 'avance' }, pct, paso), borde];
  const era = pantallaLauncher;
  capa.replaceChildren(...nuevo);
  pantallaLauncher = { capa, t: null };
  if (!era) entrarPantallaNegra(capa); else nuevo.slice(1).forEach(x => anim(x, [{ opacity: 0 }, { opacity: 1 }], { duration: 160, easing: E.llega }));
  refrescarIndicador(); esperaCursor(true);
  const L = pantallaLauncher, dur = 5000; let p = 0;
  const poner = () => { trazo.style.strokeDashoffset = 1000 * (1 - p); pct.textContent = Math.floor(p * 100) + ' %'; paso.textContent = p < .04 ? 'Comprobando archivos' : `Descargando ${Math.max(1, Math.min(30, Math.ceil(p * 30)))} de 30 archivos`; };
  const avanzar = () => {
    if (pantallaLauncher !== L) return;
    p = Math.min(1, p + 120 / dur * (.6 + Math.random() * .8)); poner();
    if (p < 1) { L.t = setTimeout(avanzar, 120); return; }
    SON.ok(); estadoT.textContent = 'Reiniciando'; paso.textContent = 'Se abrirá de nuevo en un momento';
    L.t = setTimeout(() => {
      anim(capa, [{ opacity: 1 }, { opacity: 0 }], { duration: 240, easing: E.sale, fill: 'forwards' });
      L.t = setTimeout(() => {
        LAUNCHER.v = nueva; LAUNCHER.nueva = null; LAUNCHER.obligatoria = false;
        capa.getAnimations().forEach(a => a.cancel()); capa.hidden = true; capa.replaceChildren(); capa.classList.remove('launcher');
        pantallaLauncher = null; esperaCursor(false);
        UI.forEach(s => { $(s).getAnimations().forEach(a => a.cancel()); $(s).inert = false; });
        redibujar(); entrada();
        setTimeout(() => { notificar('Actualizado', `Crownbit ${nueva}`, 'rosa'); reanudarDescargas(); }, 1300);
      }, 440);
    }, 1500); /* 1500 + 240 + 200 = 1940 ms: «Reiniciando» dura menos de 2 s */
  };
  if (window.chrome && window.chrome.webview) { /* en la app: avance real de la descarga */
    paso.textContent = 'Comprobando archivos';
    window.cbActProg = d => {
      if (pantallaLauncher !== L || !d.t) return;
      p = Math.min(1, d.r / d.t); trazo.style.strokeDashoffset = 1000 * (1 - p); pct.textContent = Math.floor(p * 100) + ' %';
      paso.textContent = `Descargando ${Math.round(d.r / 1048576)} de ${Math.round(d.t / 1048576)} MB`;
    };
    window.cbActFin = d => {
      if (pantallaLauncher !== L) return;
      if (d.ok) { p = 1; trazo.style.strokeDashoffset = 0; pct.textContent = '100 %'; SON.ok(); estadoT.textContent = 'Reiniciando'; paso.textContent = 'Se abrirá de nuevo en un momento'; return; }
      quitarVistaYa(); volverUI(); reanudarDescargas();
      avisar('No se pudo actualizar Crownbit. Prueba más tarde.');
      if (LAUNCHER.obligatoria) launcherObligatorio();
    };
    nativo({ t: 'instalarAct' }); return;
  }
  L.t = setTimeout(avanzar, 400);
}

/* ---- desinstalar ---- */
function dialogoNuevo(titulo, ...hijos) {
  abrirDialogo(titulo, ...hijos);
  if (dialogo) dialogo.capa.querySelector('.dialogo').classList.add('t-geist'); /* Geist: la fuente de píxeles es solo de JUGAR y del título del modpack */
}
function casilla(valor, etiqueta, alCambiar, desc) {
  const b = h('button', { type: 'button', class: 'casilla', role: 'checkbox', 'aria-checked': String(valor) },
    h('span', { class: 'caja', 'aria-hidden': 'true' }, pix('palomita')), h('span', {}, etiqueta, desc && h('small', {}, desc)));
  b.addEventListener('click', () => { const v = b.getAttribute('aria-checked') !== 'true'; b.setAttribute('aria-checked', String(v)); SON.inter(v); alCambiar(v); });
  return b;
}
function pedirDesinstalar(j, v) {
  SON.aviso();
  const nombreV = j.versiones.length > 1 ? `${j.nombre} ${v.nombre}` : j.nombre;
  let borrar = false;
  const SIN = 'Se conservará tu configuración del jugador (opciones del juego y de shaders).', CON = 'También se borrará tu configuración del jugador: se elimina absolutamente todo.';
  const nota = h('p', { class: 'tenue' }, SIN);
  const cas = casilla(false, 'Eliminar configuración del jugador', val => { borrar = val; nota.textContent = val ? CON : SIN; },
    'Opciones del juego y configuración de shaders. Si no la eliminas ahora, después solo podrás borrarla a mano o reinstalando.');
  const cancelar = boton({ id: 'b-cancelar-des', onclick: () => cerrarDialogo() }, 'Cancelar');
  const ok = boton({ class: 'peligro', id: 'b-confirmar-des', onclick: () => {
    if (REAL) { if (borrar) delete ajustesDe[j.id]; cerrarDialogo(); SON.cerrar(); nativo({ t: 'desinstalar', id: v.id, personal: borrar }); return; }
    v.instalada = false; delete v.act; v.restos = !borrar; delete estado.usarActual[claveV(j, v)];
    /* la configuración del jugador vive en ajustesDe[id]: solo se borra si la casilla está marcada y no queda otra versión instalada */
    if (borrar && !instalado(j)) delete ajustesDe[j.id];
    cerrarDialogo(); SON.cerrar();
    refrescarEstados(); pintarAjustes();
    notificar('Desinstalado', nombreV, 'blanco');
  } }, 'Desinstalar');
  dialogoNuevo(`¿Desinstalar ${nombreV}?`, h('p', {}, `Se borrarán los archivos de ${nombreV} (${fmtMB(v.mb)}): el modpack, mundos, mods y capturas.`),
    cas, nota, h('div', { class: 'dialogo-botones' }, ok, cancelar));
  cancelar.focus({ preventScroll: true }); /* acción destructiva: el foco empieza en Cancelar */
}

/* ---- botones de la barra #sim ---- */
function mostrarJuego(j) {
  if (estado.panel) cerrarPanel(true);
  if (estado.detalle) quitarDetalle();
  if (filaIds().includes(j.id)) estado.foco = j.id; else traerALaFila(j.id);
  pintarFila(); colocarFila(true); actualizarBarra();
}
const subeVersion = t => t.replace(/(\d+)(?!.*\d)/, n => +n + 1);
function simActualizacion() {
  if (carga || dialogo || pantallaLauncher) return;
  const j = actual() && instalado(actual()) ? actual() : juego('panolis');
  const v = version(j).instalada ? version(j) : versionInstalada(j);
  if (descDe(j, v)) { abrirVistaDesc(descDe(j, v), rectJugar()); return; }
  if (!v.act) v.act = { v: subeVersion(v.v), forzar: false, mb: 250 };
  estado.version[j.id] = v.id; estado.usarActual[claveV(j, v)] = false;
  if (vistaDesc) return;
  mostrarJuego(j);
  iniciarDescarga(j, v, 'actualizar');
}
function simInstalacion() {
  if (carga || dialogo || pantallaLauncher || vistaDesc) return;
  const j = !instalado(juego('trworld')) ? juego('trworld') : JUEGOS.find(x => !instalado(x));
  if (!j) { avisar('Todos los modpacks ya están instalados'); return; }
  const v = j.versiones.find(x => !x.instalada); estado.version[j.id] = v.id;
  if (descDe(j, v)) { abrirVistaDesc(descDe(j, v), rectJugar()); return; }
  mostrarJuego(j);
  iniciarDescarga(j, v, 'instalar');
}
function simFallo(tipo) {
  FALLO = FALLO === tipo ? null : tipo; pintarSim();
  if (FALLO && !DESCS.length) simActualizacion();
}
function simSinEspacio() {
  FALLO = 'espacio'; simActualizacion(); FALLO = null;
}

/* ---------- entradas globales ---------- */
/* segunda pulsación lenta (280-500 ms): la ficha ya se abrió, así que se retira y se lanza */
escenario.addEventListener('click', e => {
  if (ignorarClic) { ignorarClic = false; e.stopPropagation(); e.preventDefault(); return; }
  const a = abierto; abierto = null;
  if (a && estado.detalle && performance.now() - a.t0 <= 500 && Math.hypot(e.clientX - a.x, e.clientY - a.y) < 8) {
    e.stopPropagation(); e.preventDefault();
    lanzar(a.id, { deshacerDetalle: true });
  }
}, true);

let botonClicado = null; /* el foco que dejó un clic no le quita las flechas a la fila */
addEventListener('keydown', e => { if (e.key === 'Tab') botonClicado = null; }, true);
addEventListener('pointerdown', e => {
  botonClicado = e.target.closest && e.target.closest('button');
  audio();
  document.documentElement.classList.add('pulsando');
  terminarEntrada();
  if (e.button === 0 && menus.length && !e.target.closest('.menu, #version, [aria-haspopup="menu"]')) cerrarMenu();
}, true);
addEventListener('pointerup', () => document.documentElement.classList.remove('pulsando'), true);
addEventListener('pointercancel', () => document.documentElement.classList.remove('pulsando'), true);

addEventListener('contextmenu', e => {
  if (e.target.closest('input,textarea')) return;
  e.preventDefault();
  if (e.target.closest('.menu')) return;
  if (menus.length) { cerrarMenu(); return; }
  if (visor) { if (!dialogo) cerrarVisor(); return; }
  if (estado.panel && !e.target.closest('.panel>.forma, #ventana, #barra button, #carga, [role=dialog]')) cerrarPanel();
});

let tRueda = 0;
escenario.addEventListener('wheel', e => {
  if (dialogo || arrastre || estado.panel || estado.detalle || carga || vistaDesc || pantallaLauncher || menus.length) return;
  e.preventDefault();
  if (performance.now() < tRueda) return;
  const d = Math.abs(e.deltaY) > Math.abs(e.deltaX) ? e.deltaY : e.deltaX;
  if (d) { tRueda = performance.now() + 140; mover(Math.sign(d)); }
}, { passive: false });

/* «atrás»: lo usan Esc y el botón B del mando */
function atras() {
  if (pantallaLauncher) return false; /* actualizar el launcher: no hace nada */
  if (dialogo) cerrarDialogo();
  else if (vModo) cerrarVentana(false, true);
  else if (window.__mando && MANDO.tecladoAbierto()) MANDO.cerrarTeclado();
  else if (menus.length) cerrarMenu(menus.length - 1);
  else if (visor) cerrarVisor();
  else if (edicion) terminarEdicion(true);
  else if (vistaDesc) segundoPlano(); /* nunca cancela una descarga */
  else if (carga && carga.listo && jugando) verCrownbit();
  else if (carga) cancelarCarga();
  else if (estado.panel === 'ajustes' && atrasAjustes()) return true;
  else if (estado.panel) cerrarPanel();
  else if (estado.detalle) cerrarDetalle();
  else return false;
  return true;
}
addEventListener('keydown', e => {
  audio(); terminarEntrada();
  if (pantallaLauncher) return; /* actualizar el launcher: Esc no hace nada */
  if (dialogo) { if (e.key === 'Escape') cerrarDialogo(); return; }
  if (visor && !menus.length) { teclaVisor(e); return; }
  const t = e.target, escribiendo = t.matches('input,textarea');
  if (e.key === 'Escape') { if (!e.repeat) atras(); return; } /* mantener Esc no salta varios pasos */
  if (menus.length) {
    const items = [...menus[menus.length - 1].el.querySelectorAll('.item')], i = items.indexOf(document.activeElement);
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); items[(i + (e.key === 'ArrowDown' ? 1 : -1) + items.length) % items.length].focus(); }
    else if (e.key === 'ArrowRight' && i >= 0) items[i].click();
    else if (e.key === 'ArrowLeft' && menus.length > 1) cerrarMenu(menus.length - 1);
    else if (e.key === 'Tab') cerrarMenu();
    return;
  }
  if (carga || vistaDesc || escribiendo) return;
  const horizontal = { ArrowLeft: -1, ArrowRight: 1 }[e.key];
  if (estado.panel === 'ajustes') {
    if (flechaAjustes(t, e.key)) e.preventDefault();
  } else if (horizontal && estado.panel === 'todos') { e.preventDefault(); pasar(horizontal); }
  else if (horizontal && !estado.panel && estado.detalle && $('#detalle')._carrusel) { e.preventDefault(); $('#detalle')._carrusel.mover(horizontal); }
  else if (horizontal && !estado.panel && (t === document.body || t === escenario || t.closest('#fila') || t === botonClicado)) { e.preventDefault(); mover(horizontal); }
  else if (e.key === 'Enter' && !estado.panel && estado.foco !== MAS && (t === document.body || t === escenario)) { e.preventDefault(); if (!estado.detalle) abrirDetalle(); }
});

/* ---------- escenario, simulador y arranque ---------- */
const TAMANOS = ['Ventana', '1920×1080', '2560×1080', '1366×768', '1280×720', '1080×1920'];
let tamano = 'Ventana';
function medir() {
  const disponibleW = innerWidth, disponibleH = innerHeight - (window.__cb ? 0 : 36);
  /* restaurada: ventana de 1280×720 (el mínimo del diseño), sin escala si cabe */
  const [w, al] = REAL ? [disponibleW, disponibleH] : !maximizada ? [1280, 720] : tamano === 'Ventana' ? [disponibleW, disponibleH] : tamano.split('×').map(Number);
  const vert = al > w * 1.1;
  let nw, nh;
  if (vert) { nw = Math.max(1080, Math.round(w)); nh = Math.max(1680, Math.round(al * nw / w)); } /* se diseña a 1080 de ancho como mínimo y se escala */
  else { nw = Math.max(1280, Math.round(w)); nh = Math.max(720, Math.round(al)); }
  const cambia = nw !== W || nh !== H || vert !== VERTICAL;
  W = nw; H = nh; VERTICAL = vert;
  COMPACTO = !vert && (W < 1600 || H < 900); P = COMPACTO ? 3 : 4;
  ESCALA = Math.min(1, disponibleW / W, disponibleH / H);
  /* iconos de 16 px: tamaño en múltiplos enteros de píxel de pantalla, para que no haya medios píxeles */
  for (const [v, base] of [['--i3', 48], ['--i2', 32]]) document.documentElement.style.setProperty(v, Math.max(1, Math.round(base * ESCALA / 16)) * 16 / ESCALA + 'px');
  document.documentElement.style.setProperty('--ig', Math.max(1, Math.round(2 * ESCALA)) / ESCALA + 'px'); /* glifos del mando: píxeles enteros de pantalla */
  escenario.style.width = W + 'px'; escenario.style.height = H + 'px';
  escenario.style.transform = `translate(${Math.round((disponibleW - W * ESCALA) / 2)}px,${Math.round((disponibleH - H * ESCALA) / 2)}px) scale(${ESCALA})`;
  if (REAL) { const s = $('#entrada'); Object.assign(s.style, { left: '0', top: '0', right: 'auto', bottom: 'auto', width: W + 'px', height: H + 'px', transformOrigin: '0 0', transform: escenario.style.transform }); s.style.setProperty('--p', P + 'px'); }
  escenario.classList.toggle('compacto', COMPACTO);
  escenario.classList.toggle('vertical', VERTICAL);
  return cambia;
}
/* conservar: cambio de tamaño de la ventana; la pantalla que esté encima (carga, descarga, diálogo) sigue viva */
function redibujar(conservar) {
  cerrarMenu(); cancelarPendiente(); if (!conservar) cerrarDialogo();
  cerrarVisor(true);
  if (!conservar && carga) { clearTimeout(carga.t); quitarCarga(); UI.forEach(s => { $(s).getAnimations().forEach(a => a.cancel()); $(s).inert = false; }); }
  if (!conservar && (vistaDesc || pantallaLauncher)) { quitarVistaYa(); UI.forEach(s => { $(s).getAnimations().forEach(a => a.cancel()); $(s).inert = false; }); }
  const previo = estado.panel;
  $('#paneles').replaceChildren(); panelEl = null; estado.panel = null;
  pintarCab();
  for (const id of Object.keys(bloques)) { bloques[id].remove(); delete bloques[id]; }
  pilTexto = null;
  pintarFila(); pintarBarra();
  if (estado.detalle) pintarDetalle(false);
  if (previo) abrirPanel(previo, false);
  else marcarMosaicos();
  if (mantActiva(LAUNCHER.mant)) pantallaMantGlobal();
}
/* ---------- botones de ventana (simulada) ---------- */
let maximizada = true;
window.cbVentana = m => { maximizada = m; pintarVentana(); };
window.cbSalir = () => cerrarApp();
/* carga y descarga colocan cosas en píxeles: se recolocan sin reiniciar su progreso */
function recolocarCapas() {
  const bj = geo().botones.jugar, lado = Math.min(bj.h, 96);
  const d = `M${W / 2},${H - P}L${P},${H - P}L${P},${P}L${W - P},${P}L${W - P},${H - P}L${W / 2 - P},${H - P}`;
  for (const capa of [$('#carga'), $('#descarga')]) {
    capa.querySelectorAll('.borde path').forEach(x => x.setAttribute('d', d));
    const b = capa.querySelector('.cancelar, .segundo'), l = capa.querySelector('.lbl'), f = capa.querySelector('.desc-botones');
    if (b) Object.assign(b.style, { left: (W - lado) / 2 + 'px', top: bj.y + 'px', width: lado + 'px', height: lado + 'px' });
    if (l) Object.assign(l.style, { left: (W - 200) / 2 + 'px', top: (bj.y + lado + 6) + 'px' });
    if (f) f.style.top = bj.y + 'px';
  }
  if (carga) carga.r = bj;
}
function alternarMax() {
  if (salida) return;
  terminarEntrada();
  if (REAL) { nativo({ t: 'max' }); return; }
  maximizada = !maximizada;
  document.body.classList.toggle('restaurada', !maximizada);
  pintarVentana();
  if (medir()) { const f = document.activeElement; redibujar(true); recolocarCapas(); if (f && f.isConnected) f.focus({ preventScroll: true }); }
}
function minimizar(si) {
  if (salida) return;
  terminarEntrada(); cerrarMenu();
  document.body.classList.toggle('minimizada', si);
  cambioDeFoco();
  escenario.inert = si;
  $('#v-volver').hidden = !si;
  (si ? $('#v-volver') : $('#v-puntos')).focus({ preventScroll: true, focusVisible: false });
}
/* la X está en todas las pantallas: antes de salir() se retira lo que hubiera encima */
/* en la app, cerrar pregunta: segundo plano o cerrar del todo (null = preguntar; se cambia en Ajustes > Launcher) */
let alCerrar = window.__cb?.alCerrar || null, modoCierre = null;
function ponerAlCerrar(m) { alCerrar = m; nativo({ t: 'pref', k: 'alCerrar', v: m || 'preguntar' }); }
function preguntarCierre() {
  let recordar = false;
  const elegir = m => () => { if (recordar) ponerAlCerrar(m); cerrarDialogo(); cerrarYa(m); };
  nativo({ t: 'preguntando' }); SON.aviso();
  dialogoNuevo('¿Cómo cierro Crownbit?',
    h('p', { class: 'tenue' }, 'En segundo plano sigue abierto junto al reloj y las descargas no se detienen. Si lo cierras por completo, Minecraft se cierra y la descarga queda en pausa.'),
    casilla(false, 'No volver a preguntar', v => { recordar = v; }, 'Puedes cambiarlo en Ajustes > Launcher.'),
    h('div', { class: 'dialogo-botones' },
      boton({ class: 'primario', id: 'b-segundo', onclick: elegir('bandeja') }, 'Dejar en segundo plano'),
      boton({ id: 'b-cerrar-todo', onclick: elegir('cerrar') }, 'Cerrar por completo'),
      boton({ onclick: () => cerrarDialogo() }, 'Cancelar')));
}
function cerrarApp() {
  if (salida) return;
  if (REAL && !alCerrar) { preguntarCierre(); return; }
  cerrarYa(alCerrar);
}
function cerrarYa(modo) {
  if (salida) return;
  modoCierre = modo;
  cerrarDialogo(); cerrarVisor(true); pausarDescargas();
  if (carga) { clearTimeout(carga.t); quitarCarga(); esperaCursor(false); }
  if (vistaDesc) quitarVistaYa();
  if (!pantallaLauncher) UI.forEach(s => { $(s).getAnimations().forEach(a => a.cancel()); $(s).inert = false; });
  salir();
}
/* menú de ventana: 3 puntos que despliegan 3 botones. Con cursor encima es pasajero; con clic queda fijo */
let vModo = null, vTiempo = 0, vCuadro = 0, vPantalla = ''; /* null | 'paso' | 'fijo' */
const huella = () => [estado.panel, estado.pestAjustes, estado.detalle, !!carga, carga && carga.listo, !!vistaDesc, pantallaLauncher && pantallaLauncher.capa.firstChild, !!pantallaLauncher, !!dialogo, !!salida].map(x => typeof x === 'object' && x ? 1 : String(x)).join();
function abrirVentana(modo) {
  const v = $('#ventana');
  clearTimeout(vTiempo);
  vModo = modo; v.classList.remove('ya'); v.classList.add('abierta');
  $('#v-puntos').setAttribute('aria-expanded', 'true');
  vPantalla = huella(); cancelAnimationFrame(vCuadro);
  const vigilar = () => { if (huella() !== vPantalla) cerrarVentana(true); else vCuadro = requestAnimationFrame(vigilar); };
  vCuadro = requestAnimationFrame(vigilar);
}
function cerrarVentana(ya, alFoco) {
  clearTimeout(vTiempo); cancelAnimationFrame(vCuadro);
  const v = $('#ventana'), dentro = v.contains(document.activeElement);
  vModo = null; v.classList.toggle('ya', !!ya); v.classList.remove('abierta');
  $('#v-puntos').setAttribute('aria-expanded', 'false');
  if (alFoco || dentro && document.activeElement.id !== 'v-puntos') $('#v-puntos').focus({ preventScroll: true, focusVisible: !!alFoco });
}
function pintarVentana() {
  const v = $('#ventana');
  if (!v.firstChild) {
    const fila = (id, icono, fn) => {
      const accion = () => { cerrarVentana(true, true); fn(); };
      return h('div', { class: 'v-fila' }, h('span', { class: 'etq', id: id + '-etq', onclick: accion }),
        h('div', { class: 'sombra' }, boton({ id, 'aria-labelledby': id + '-etq', onclick: accion }, pix(icono))));
    };
    v.append(boton({ id: 'v-puntos', 'aria-label': 'Ventana', 'aria-haspopup': 'true', 'aria-expanded': 'false', onclick: e => {
      if (vModo === 'fijo') { cerrarVentana(); return; }
      abrirVentana('fijo');
      if (!e.detail) $('#v-min').focus({ preventScroll: true, focusVisible: true }); /* abierto con teclado */
    } }, pix('v_puntos')),
    h('div', { class: 'v-filas' }, fila('v-min', 'v_min', () => REAL ? nativo({ t: 'min' }) : minimizar(true)), fila('v-max', 'v_rest', alternarMax), fila('v-cerrar', 'v_cerrar', cerrarApp)));
    $('#v-cerrar').dataset.mantener = '1000';
    v.addEventListener('pointerenter', e => { if (e.pointerType === 'touch') return; clearTimeout(vTiempo); if (!vModo) abrirVentana('paso'); });
    v.addEventListener('pointerleave', () => { if (vModo === 'paso') vTiempo = setTimeout(cerrarVentana, 250); });
    v.addEventListener('focusout', e => { if (vModo && e.relatedTarget && !v.contains(e.relatedTarget)) cerrarVentana(); });
  }
  $('#v-min-etq').textContent = 'Minimizar';
  $('#v-max-etq').textContent = maximizada ? 'Quitar maximizado' : 'Maximizar';
  $('#v-cerrar-etq').textContent = 'Cerrar';
  const ic = $('#v-max .pix'), nuevo = pix(maximizada ? 'v_rest' : 'v_max'); ic.replaceWith(nuevo);
}
/* fijo: se cierra si el cursor se aleja más de 180 px del conjunto, con clic fuera o con Esc */
addEventListener('pointermove', e => {
  if (vModo !== 'fijo') return;
  const a = $('#v-puntos').getBoundingClientRect(), b = $('#ventana .v-filas').getBoundingClientRect();
  const lejos = r => Math.hypot(Math.max(r.left - e.clientX, 0, e.clientX - r.right), Math.max(r.top - e.clientY, 0, e.clientY - r.bottom));
  if (Math.min(lejos(a), lejos(b)) > 180) cerrarVentana();
});
addEventListener('pointerdown', e => { if (vModo && !e.target.closest('#ventana')) cerrarVentana(); }, true);
/* en captura: con el menú abierto, Esc y flechas no llegan a la pantalla de abajo */
addEventListener('keydown', e => {
  if (!vModo || !['Escape', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.key)) return;
  e.preventDefault(); e.stopImmediatePropagation();
  if (e.key === 'Escape') { cerrarVentana(false, true); return; }
  const paso = { ArrowUp: -1, ArrowDown: 1 }[e.key];
  if (!paso) return;
  const items = [...document.querySelectorAll('#ventana .v-filas .bt')], i = items.indexOf(document.activeElement);
  items[i < 0 ? (paso > 0 ? 0 : items.length - 1) : (i + paso + items.length) % items.length].focus({ preventScroll: true, focusVisible: true });
}, true);
$('#v-volver').addEventListener('click', () => minimizar(false));
escenario.addEventListener('dblclick', e => {
  const cab = $('#cab'), y = (e.clientY - escenario.getBoundingClientRect().top) / ESCALA;
  if (y <= cab.offsetTop + cab.offsetHeight && !esClicable(e.target) && !e.target.closest('.menu,.panel,.dialogo,#ventana')) alternarMax();
});

/* botones del prototipo, fuera del escenario */
function reiniciar(datos) {
  terminarEntrada();
  Object.assign(guardado, copia(datos), { recientes: RECIENTES });
  RECIENTES.splice(0, RECIENTES.length, ...datos.recientes);
  JUEGOS.forEach(j => j.fav = guardado.favs.includes(j.id));
  guardar();
  for (const k of Object.keys(ajustesDe)) delete ajustesDe[k];
  jugadosHoy.clear(); forzado = null; centroPendiente = null; filaSucia = false;
  DESCS.forEach(d => clearTimeout(d.t)); DESCS = []; FALLO = null; quitarVistaYa();
  Object.assign(LAUNCHER, { v: '4.0.0', nueva: null, obligatoria: false, mant: null }); estado.usarActual = {};
  if (simWL) { estado.cuenta = simWL; simWL = null; }
  JUEGOS.forEach(j => delete j.mant); simGlobal = 0; relojMant();
  JUEGOS.forEach(j => { j.versiones = copia(VERS0[j.id]); delete estado.version[j.id]; });
  $('#notis').replaceChildren(); pintarSim();
  Object.assign(estado, { detalle: false, panel: null, sel: null, pagina: 0, busqueda: '', packAjustes: null });
  $('#detalle').classList.remove('abierto'); $('#detalle').replaceChildren();
  $('#paneles').replaceChildren(); panelEl = null;
  if (carga) clearTimeout(carga.t);
  quitarCarga();
  UI.forEach(s => { $(s).getAnimations().forEach(a => a.cancel()); $(s).inert = false; });
  estado.foco = focoInicial();
  redibujar(); entrada();
}
let simWL = null, simGlobal = 0;
const GLOBAL_SIM = ['', ' · 3 min', ' · solo fecha', ' · sin fecha'];
/* minuto exacto siguiente a «ahora + min» */
const enMin = min => new Date(Math.ceil((Date.now() + min * 60000) / 60000) * 60000);
const enDias = n => { const d = new Date(); d.setDate(d.getDate() + n); return isoDia(d); };
function simFueraWL() {
  if (simWL) { estado.cuenta = simWL; simWL = null; } else { simWL = estado.cuenta; estado.cuenta = 'Ty_Alt'; }
  pintarSim(); pintarCab(); refrescarEstados();
  if (estado.panel === 'ajustes') pintarAjustes();
}
function simMant() {
  if (JUEGOS.some(j => j.mant)) JUEGOS.forEach(j => delete j.mant);
  else {
    const desde = Date.now(), f = enMin(135);
    const poner = (id, fecha, hora, permitidos) => { juego(id).mant = { fecha, hora, desde, permitidos }; };
    poner('fulgur', isoDia(f), fmtHora(f), ['Fulgur_Fan']);
    poner('empanada', enDias(3), null, ['Empi_Ty']);
    poner('panolis', null, null, []);
    poner('ceniza-boreal', null, fmtHora(enMin(1)), []);
  }
  relojMant(); pintarSim(); refrescarEstados();
}
function simMantGlobal() {
  if (carga || vistaDesc || (pantallaLauncher && !pantallaLauncher.mant)) { avisar('Cierra primero lo que está en pantalla'); return; }
  const v = LAUNCHER.mant ? (simGlobal + 1) % 4 : 1;
  if (!v) { levantarMantGlobal(); return; }
  const f = enMin(3);
  simGlobal = v;
  LAUNCHER.mant = { fecha: v === 1 ? isoDia(f) : v === 2 ? enDias(2) : null, hora: v === 1 ? fmtHora(f) : null, desde: Date.now() };
  pintarSim(); relojMant(); pantallaMantGlobal();
}
function pintarSim() {
  $('#sim').replaceChildren(...TAMANOS.flatMap((t, i) => [i ? h('span', { 'aria-hidden': 'true' }, '·') : null,
    h('button', { type: 'button', 'aria-pressed': String(t === tamano), onclick: () => { tamano = t; maximizada = true; document.body.classList.remove('restaurada'); pintarVentana(); pintarSim(); medir(); redibujar(); } }, t)]).filter(Boolean),
  h('span', { class: 'corte', 'aria-hidden': 'true' }, '|'),
  h('button', { type: 'button', id: 's-reiniciar', onclick: () => reiniciar(PRIMER_USO) }, 'Reiniciar (primer uso)'),
  h('button', { type: 'button', id: 's-llenar', onclick: () => reiniciar(EJEMPLOS) }, 'Llenar con ejemplos'),
  h('span', { class: 'corte', 'aria-hidden': 'true' }, '|'),
  h('button', { type: 'button', id: 's-act', onclick: simActualizacion }, 'Simular actualización'),
  h('button', { type: 'button', id: 's-inst', onclick: simInstalacion }, 'Simular instalación'),
  h('button', { type: 'button', id: 's-red', 'aria-pressed': String(FALLO === 'red'), onclick: () => simFallo('red') }, 'Sin internet'),
  h('button', { type: 'button', id: 's-serv', 'aria-pressed': String(FALLO === 'servidor'), onclick: () => simFallo('servidor') }, 'Servidor caído'),
  h('button', { type: 'button', id: 's-esp', onclick: simSinEspacio }, 'Sin espacio'),
  h('button', { type: 'button', id: 's-launcher', onclick: avisoLauncher }, 'Actualizar Crownbit'),
  h('button', { type: 'button', id: 's-launcher-ob', onclick: launcherObligatorio }, 'Crownbit obligatorio'),
  h('span', { class: 'corte', 'aria-hidden': 'true' }, '|'),
  h('button', { type: 'button', id: 's-wl', 'aria-pressed': String(!!simWL), onclick: simFueraWL }, 'Fuera de la whitelist'),
  h('button', { type: 'button', id: 's-mant', 'aria-pressed': String(JUEGOS.some(j => j.mant)), onclick: simMant }, 'Mantenimiento por modpack'),
  h('button', { type: 'button', id: 's-mant-global', 'aria-pressed': String(!!LAUNCHER.mant), onclick: simMantGlobal }, 'Mantenimiento global' + (LAUNCHER.mant ? GLOBAL_SIM[simGlobal] : '')));
}
addEventListener('resize', () => { if (medir()) redibujar(); });

/* Cursores de guante, calca de la hoja de referencia: 16x18 (assets/cursores/x2 = 32x36 px). Estados: normal, senalar, agarrar, exito, error, texto, espera_1..4 (animado). */
const CURSORES = { normal: [8, 0], senalar: [5, 1], agarrar: [8, 11], exito: [6, 9], error: [6, 9], alerta: [8, 10], texto: [7, 8], espera: [5, 1] };
const cursorCss = (n, f) => `url(assets/cursores/x2/${f || n}.png) ${CURSORES[n][0] * 2} ${CURSORES[n][1] * 2}, auto`;
let cursorTimer = 0, cursorEspera = 0;
function cursores() {
  const r = document.documentElement.style;
  Object.keys(CURSORES).filter(n => n !== 'espera').forEach(n => r.setProperty('--cursor-' + n, cursorCss(n)));
  r.setProperty('--cursor', cursorCss('normal'));
  r.setProperty('--cursor-espera', cursorCss('espera', 'espera_1'));
}
/* gesto breve (ok / pulgar arriba) y animación de espera mientras carga un modpack */
function gestoCursor(clase, ms) {
  const h_ = document.documentElement.classList;
  h_.add(clase); clearTimeout(cursorTimer); cursorTimer = setTimeout(() => h_.remove(clase), ms);
}
function esperaCursor(on) {
  const h_ = document.documentElement.classList;
  clearInterval(cursorEspera);
  if (!on) { h_.remove('c-espera'); return; }
  h_.add('c-espera'); let i = 0;
  cursorEspera = setInterval(() => { i = i % 4 + 1; document.documentElement.style.setProperty('--cursor-espera', cursorCss('espera', 'espera_' + i)); }, 125);
}

let animEntrada = [];
function terminarEntrada() { animEntrada.splice(0).forEach(a => a.finish()); if (salida) salida(); }
/* apertura: con todo ya cargado, una línea rosa recorre el borde sobre negro y, al cerrar la vuelta, el negro se deshace en cuadros */
function entrada(rapida) {
  const s = $('#entrada'), p = s.firstChild, m = P / 2;
  if (REAL) { /* suena cuando la app avisa que la ventana ya se ve (cbArranque); la música no se adelanta */
    detenerMusica(); clearTimeout(tArranque); const t = ++turno; musicaEspera = sonido;
    tArranque = setTimeout(() => { if (t === turno) soltarMusica(); }, 8000);
  } else arranque();
  p.setAttribute('d', `M${W / 2},${H - m}L${m},${H - m}L${m},${m}L${W - m},${m}L${W - m},${H - m}L${W / 2 - m},${H - m}`);
  const lienzo = h('canvas', { id: 'negro', width: W, height: H });
  escenario.append(lienzo);
  const g = lienzo.getContext('2d');
  const cel = 16 * P, cols = Math.ceil(W / cel), filas = Math.ceil(H / cel);
  const celdas = [];
  for (let y = 0; y < filas; y++) for (let x = 0; x < cols; x++) celdas.push({ x, y, d: Math.random() * .7 + .3 * (x / cols + y / filas) / 2 });
  const NEGRO = getComputedStyle(document.documentElement).getPropertyValue('--negro').trim() || '#141116';
  const LINEA = rapida ? 240 : 620, MOSAICO = rapida ? 320 : 560, CELDA = rapida ? 120 : 170, INICIO = LINEA - 40;
  const revelar = t => {
    let d = '';
    for (const c of celdas) {
      const k = Math.min(1, Math.max(0, (t - INICIO - c.d * (MOSAICO - CELDA)) / CELDA));
      if (k <= 0) continue;
      const lado = k >= 1 ? 0 : Math.ceil(cel * (1 - k * k)), o = (cel - lado) / 2, x = c.x * cel, y = c.y * cel;
      d += `M${x} ${y}h${cel}v${cel}h${-cel}z`;
      if (lado) d += `M${x + o} ${y + o}h${lado}v${lado}h${-lado}z`;
    }
    escenario.style.clipPath = d ? `path(evenodd, '${d}')` : 'inset(50%)';
  };
  const pintar = t => {
    if (REAL) { revelar(t); return; }
    g.clearRect(0, 0, W, H); g.fillStyle = NEGRO;
    for (const c of celdas) {
      const k = Math.min(1, Math.max(0, (t - INICIO - c.d * (MOSAICO - CELDA)) / CELDA));
      if (k >= 1) continue;
      const e = k * k, lado = Math.ceil(cel * (1 - e)), o = (cel - lado) / 2;
      g.fillRect(c.x * cel + o, c.y * cel + o, lado, lado);
    }
  };
  pintar(0);
  if (REAL) setTimeout(() => nativo({ t: 'listo' }), 30); /* la app enseña la ventana con el primer cuadro ya pintado */
  const mosaico = { raf: 0, listo: false, finish() { if (this.listo) return; this.listo = true; cancelAnimationFrame(this.raf); lienzo.remove(); escenario.style.clipPath = ''; } };
  animEntrada.push(mosaico);
  const t0 = performance.now() + 60; /* un instante para que el primer cuadro ya esté pintado */
  const marco = t => {
    if (mosaico.listo) return;
    const t1 = t - t0;
    if (t1 >= INICIO + MOSAICO) { mosaico.finish(); return; }
    pintar(REDUCIDO.matches ? (t1 > 120 ? 1e9 : 0) : Math.max(0, t1));
    mosaico.raf = requestAnimationFrame(marco);
  };
  mosaico.raf = requestAnimationFrame(marco);
  animEntrada.push(anim(p, [{ strokeDashoffset: 1000 }, { strokeDashoffset: 0 }], { duration: LINEA, delay: 60, easing: E.cajon, fill: 'both' }));
  animEntrada.push(s.animate([{ opacity: 1 }, { opacity: 1, offset: .75 }, { opacity: 0 }], { duration: LINEA + 60 + MOSAICO * .6, easing: 'ease' }));
}

const emblemas = [...new Set(JUEGOS.map(j => j.emb).filter(Boolean))];
Promise.all([...emblemas.map(cargar), document.fonts.load('96px "Jersey 10"').catch(() => {})]).then(() => {
  cursores(); medir(); estado.foco = focoInicial(); pintarVentana(); if (!REAL) pintarSim(); redibujar(); entrada();
  if (/rapido/.test(location.search)) terminarEntrada(); /* para capturas automáticas: salta la animación de apertura */
  setInterval(() => { if (elHora) reloj(); }, 5000);
  setInterval(ajustarMusica, 100); /* la música sigue al estado de la pantalla */
});





/* degradados en bandas con tramado; si el worklet no carga, quedan los suaves */
CSS.paintWorklet?.addModule('tramado.js').then(() => document.documentElement.classList.add('trama'));
