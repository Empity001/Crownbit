'use strict';
/* Crownbit · control con mando (informes/diseno-mando.md). No simula teclas: llama a las mismas funciones de app.js */

const MANDO = (() => {
  const CFG = { activa: .50, suelta: .35, centro: .30, retraso: 380, repetir: 120, rapido: 70, rapidoTras: 8,
    gatillo: .50, gatilloSuelta: .30, rsMuerta: .20, rsVel: 1400, retrasoLT: 500, repetirLT: 250,
    retrasoX: 400, repetirX: 80, antirebote: 250, mantener: 1000, pasos: 8, umbralMouse: 6 };
  const BOT = { A: 0, B: 1, X: 2, Y: 3, LB: 4, RB: 5, LT: 6, RT: 7, VISTA: 8, MENU: 9, LS: 10, RS: 11, ARRIBA: 12, ABAJO: 13, IZQ: 14, DER: 15 };
  const DIRS = { 12: 'arriba', 13: 'abajo', 14: 'izq', 15: 'der' };
  const raiz = document.documentElement;
  const ayudas = $('#ayudas'), tecladoEl = $('#teclado');

  let modo = 'puntero', fam = 'xbox', raf = 0, tAntes = 0, avisadoMapeo = false;
  let previos = [], nav = { dir: null, n: 0, sig: 0, mudo: false }, stickDir = null, rep = {}, restoScroll = 0, desplazado = null;
  let clave = '', tCambio = -1e4, ctxAntes = '', memo = null, pend = null, pintado = '';
  let antesVentana = null, origenCarga = null, marcada = null;
  const zonas = {};

  /* ---------- utilidades ---------- */
  function familia(id) {
    const s = String(id || '').toLowerCase();
    if (/054c|dualsense|dualshock|playstation|wireless controller/.test(s) && !/xbox|045e/.test(s)) return 'ps';
    if (/045e|xbox|xinput|x-box/.test(s)) return 'xbox';
    if (/057e|nintendo|pro controller|joy-con/.test(s)) return 'switch';
    return 'xbox'; /* desconocido: como Xbox, igual que Windows */
  }
  const mandos = () => [...(navigator.getGamepads ? navigator.getGamepads() : [])].filter(g => g && g.connected);
  const foco = () => document.activeElement;
  const visible = el => !!(el && el.isConnected && el.getClientRects().length && getComputedStyle(el).visibility !== 'hidden' && !el.closest('[inert], [hidden]'));
  const enfocarEl = el => { if (el) el.focus({ preventScroll: true, focusVisible: false }); };
  const contenedor = el => {
    for (let e = el; e && e !== escenario && e !== document.body; e = e.parentElement) {
      const o = getComputedStyle(e).overflowY;
      if ((o === 'auto' || o === 'scroll') && e.scrollHeight > e.clientHeight + 1) return e;
    }
    return null;
  };
  /* sin scrollIntoView: movería también los contenedores con overflow oculto */
  function alaVista(el) {
    const c = contenedor(el.parentElement);
    if (!c) return;
    const r = el.getBoundingClientRect(), s = c.getBoundingClientRect(), m = 10;
    if (r.top - m < s.top) c.scrollTop -= (s.top - r.top + m) / ESCALA;
    else if (r.bottom + m > s.bottom) c.scrollTop += (r.bottom + m - s.bottom) / ESCALA;
  }
  function ir(el, mudo) {
    if (!el) return;
    soltarMantener();
    if (!mudo && el !== foco()) SON.foco();
    enfocarEl(el); alaVista(el);
  }

  /* ---------- contexto y ámbito ---------- */
  function contexto() {
    if (salida) return 'salida';
    if (document.body.classList.contains('cerrada')) return 'cerrada';
    if (document.body.classList.contains('minimizada')) return 'minimizado';
    if (vModo && !dialogo) return 'ventana'; /* los 3 puntos van por encima de mantenimiento y obligatorio */
    if (pantallaLauncher) return pantallaLauncher.mant ? 'mant' : 'launcher';
    if (dialogo) return 'dialogo';
    if (menus.length) return 'menu';
    if (teclado) return 'teclado';
    if (visor) return 'visor';
    if (vistaDesc) return 'descarga';
    if (carga) return 'carga';
    if (estado.panel) return estado.panel;
    return estado.detalle ? 'ficha' : 'inicio';
  }
  const PANELES = ['ajustes', 'todos', 'novedades', 'galeria'];
  function raices(c = contexto()) {
    if (c === 'dialogo') return [dialogo.capa];
    if (c === 'ventana') return [$('#ventana .v-filas')];
    if (c === 'menu') return [menus[menus.length - 1].el];
    if (c === 'visor') return [visor.capa];
    if (c === 'teclado') return [tecladoEl];
    if (c === 'descarga' || c === 'launcher' || c === 'mant') return [$('#descarga')];
    if (c === 'carga' || c === 'cerrada') return [$('#carga')];
    if (c === 'minimizado') return [$('#v-volver')];
    const comunes = [$('#barra'), $('#cab'), $('#v-puntos')];
    if (PANELES.includes(c)) return [panelEl, ...comunes];
    if (c === 'ficha') return [$('#detalle'), ...comunes];
    if (c === 'inicio') return [$('#cab'), bloques[estado.foco], $('#barra'), $('#v-puntos')];
    return [];
  }
  const SEL = 'button:not([disabled]), [role=slider], [role=switch], [role=checkbox], input:not([type=file]), textarea, [tabindex="0"]';
  function candidatos(rs = raices()) {
    const lista = [];
    for (const r of rs) {
      if (!r) continue;
      if (r.matches(SEL)) lista.push(r);
      lista.push(...r.querySelectorAll(SEL));
    }
    return lista.filter(el => !el.matches('[role=tab][tabindex="-1"]') && !el.closest('#sim') && visible(el));
  }
  const enAmbito = el => !!el && raices().some(r => r && r.contains(el));
  const valido = el => !!el && el !== document.body && el !== escenario && visible(el) && enAmbito(el);
  function zona(el) {
    if (!el) return 'otro';
    if (el.classList.contains('bloque')) return 'fila';
    if (el.closest('#barra')) return 'barra';
    if (el.closest('#cab') || el.id === 'v-puntos') return 'cab';
    if (el.closest('.rejilla')) return 'rejilla';
    if (el.closest('.galeria')) return 'galeria';
    if (el.closest('.col')) return 'col';
    if (el.closest('.zona')) return 'zona';
    if (el.closest('#detalle')) return 'ficha';
    if (el.closest('.panel')) return 'panel';
    return 'otro';
  }

  function inicial(c = contexto()) {
    const primero = () => candidatos()[0];
    if (c === 'inicio') return bloques[estado.foco];
    if (c === 'ficha') { const f = $('#detalle .fila-v[aria-pressed=true]'); return visible(f) ? f : candidatos([$('#detalle')])[0]; }
    if (c === 'todos') return candidatos([panelEl]).find(e => e.matches('.tarjeta-juego[aria-pressed=true]')) || candidatos([panelEl._cont]).find(e => e.matches('.tarjeta-juego')) || primero();
    if (c === 'novedades') return candidatos([panelEl._cont])[0] || primero();
    if (c === 'galeria') return candidatos([panelEl._cont])[0] || primero();
    if (c === 'visor') return candidatos().find(e => e.matches('.copiar')) || primero();
    if (c === 'ajustes') return panelEl.querySelector('[role=tab][aria-selected=true]');
    if (c === 'ventana') return $('#v-min');
    if (c === 'teclado') return teclado.filas[0][0];
    if (c === 'dialogo') return candidatos().find(e => e.id === 'b-cancelar-des') || primero();
    if (c === 'descarga') return candidatos().find(e => e.matches('.segundo, .desc-botones .bt')) || primero();
    return primero();
  }

  /* ---------- navegación espacial (§3.1) ---------- */
  function masCercano(desde, lista, dir, peso = 2) {
    const a = desde.getBoundingClientRect(), cx = a.left + a.width / 2, cy = a.top + a.height / 2;
    let mejor = null, puntos = Infinity;
    for (const el of lista) {
      if (el === desde) continue;
      const r = el.getBoundingClientRect();
      const lado = { der: r.left >= cx - 1, izq: r.right <= cx + 1, abajo: r.top >= cy - 1, arriba: r.bottom <= cy + 1 }[dir];
      if (!lado) continue;
      const horiz = dir === 'der' || dir === 'izq';
      const principal = Math.max(0, { der: r.left - a.right, izq: a.left - r.right, abajo: r.top - a.bottom, arriba: a.top - r.bottom }[dir]);
      const desfase = horiz ? Math.max(0, r.top - a.bottom, a.top - r.bottom) : Math.max(0, r.left - a.right, a.left - r.right);
      const p = principal + peso * desfase;
      if (p < puntos) { puntos = p; mejor = el; }
    }
    return mejor;
  }
  function espacial(desde, dir, lista) {
    const propio = contenedor(desde.parentElement), vertical = dir === 'arriba' || dir === 'abajo';
    if (propio && vertical) {
      const dentro = masCercano(desde, lista.filter(e => propio.contains(e)), dir);
      if (dentro) return dentro;
      lista = lista.filter(e => !propio.contains(e));
    }
    /* lo que está recortado por el scroll de otro contenedor no cuenta */
    lista = lista.filter(e => {
      const c = contenedor(e.parentElement);
      if (!c || c === propio) return true;
      const r = e.getBoundingClientRect(), s = c.getBoundingClientRect();
      return r.bottom > s.top + 4 && r.top < s.bottom - 4;
    });
    return masCercano(desde, lista, dir);
  }
  const recordado = z => { const e = zonas[z]; return valido(e) ? e : null; };
  const zonaDeContenido = () => {
    const c = contexto();
    if (c === 'inicio') return bloques[estado.foco];
    return recordado(c === 'ficha' ? 'ficha' : 'panel') || inicial(c);
  };

  function moverFoco(dir) {
    const c = contexto(), a = foco(), paso = { arriba: -1, izq: -1, abajo: 1, der: 1 }[dir], vert = dir === 'arriba' || dir === 'abajo';
    if (c === 'salida' || c === 'minimizado') return;
    if (c === 'teclado') return moverTecla(dir);
    if (!valido(a)) return ir(inicial(c));
    /* editando un valor: ←→ cambian y ↑↓ no sacan */
    if (edicion && edicion.el === a) {
      if (!vert) a.dispatchEvent(new KeyboardEvent('keydown', { key: dir === 'izq' ? 'ArrowLeft' : 'ArrowRight', bubbles: true }));
      return;
    }
    if (c === 'menu' || c === 'ventana') {
      const items = c === 'menu' ? [...menus[menus.length - 1].el.querySelectorAll('.item')] : [...document.querySelectorAll('#ventana .v-filas .bt')];
      const i = items.indexOf(a);
      if (vert) ir(items[i < 0 ? 0 : (i + paso + items.length) % items.length]);
      else if (c === 'menu' && dir === 'der' && a.querySelector('.fin .pix')) a.click();
      else if (c === 'menu' && dir === 'izq' && menus.length > 1) cerrarMenu(menus.length - 1);
      return;
    }
    const z = zona(a), todos = candidatos();
    if (c === 'todos' && dir === 'abajo' && a.matches('input') && !tarjetas().length) return ir(panelEl.querySelector('.vacio button'));
    if (z === 'fila') {
      if (!vert) { mover(paso); ir(bloques[estado.foco], true); }
      else if (dir === 'abajo') ir(recordado('barra') || (valido(barra.jugar) ? barra.jugar : candidatos([$('#barra')])[0]));
      else ir(cercaEnX(a, candidatos([$('#cab'), $('#v-puntos')])));
      return;
    }
    if (z === 'barra') {
      const enBarra = candidatos([$('#barra')]);
      if (!vert || VERTICAL || dir === 'abajo') {
        const t = espacial(a, dir, enBarra);
        if (t) return ir(t);
        if (dir !== 'arriba') return;
      }
      if (dir === 'arriba') ir(zonaDeContenido());
      return;
    }
    if (z === 'cab') {
      if (dir === 'abajo') ir(zonaDeContenido());
      else if (!vert) ir(espacial(a, dir, candidatos([$('#cab'), $('#v-puntos')])));
      return;
    }
    if (z === 'rejilla') return moverRejilla(a, dir, todos);
    if (z === 'galeria') { /* primero se agotan las fotos; después, el filtro o la barra */
      const hoja = a.closest('.galeria');
      return ir(espacial(a, dir, candidatos([hoja])) || (dir === 'arriba' ? panelEl._extra.querySelector('button') : conMemoria(z, espacial(a, dir, todos.filter(e => !hoja.contains(e))))));
    }
    if (z === 'col') {
      const i = PESTANAS.findIndex(p => p[0] === estado.pestAjustes);
      const cambia = VERTICAL ? !vert : vert;
      if (cambia && PESTANAS[i + paso]) return pasarPestana(paso);
      const enZona = candidatos([panelEl.querySelector('.zona')]);
      if (dir === (VERTICAL ? 'abajo' : 'der')) return ir(VERTICAL ? espacial(a, dir, enZona) : cercaEnY(a, enZona));
      return ir(espacial(a, dir, todos.filter(e => !enZona.includes(e))));
    }
    if (z === 'zona') {
      if (!vert && a.getAttribute('role') === 'slider') { if (dir === 'izq') ir(panelEl.querySelector('[role=tab][aria-selected=true]')); return; }
      if (dir === 'izq') return ir(espacial(a, dir, candidatos([a.closest('.zona')])) || panelEl.querySelector('[role=tab][aria-selected=true]'));
      /* vertical: primero se agota la hoja (aunque el control esté a un lado); solo después barra o cabecera */
      const hoja = a.closest('.zona'), dentro = vert && masCercano(a, candidatos([hoja]), dir, .25);
      return ir(dentro || conMemoria(z, espacial(a, dir, todos.filter(e => !e.closest('.col') && !(vert && hoja.contains(e))))));
    }
    ir(conMemoria(z, espacial(a, dir, todos)));
  }
  /* al volver a la barra por la cruceta se regresa al último botón usado */
  const conMemoria = (desde, t) => t && desde !== 'barra' && zona(t) === 'barra' ? recordado('barra') || t : t;
  const cercaEnX = (a, l) => { const x = e => { const r = e.getBoundingClientRect(); return r.left + r.width / 2; }; return l.sort((p, q) => Math.abs(x(p) - x(a)) - Math.abs(x(q) - x(a)))[0]; };
  const cercaEnY = (a, l) => { const y = e => { const r = e.getBoundingClientRect(); return r.top + r.height / 2; }; return l.sort((p, q) => Math.abs(y(p) - y(a)) - Math.abs(y(q) - y(a)))[0]; };

  /* la rejilla de Todos cambia tras 120 ms: se enfoca cuando ya está la nueva */
  const luego = (fn, ms = 150) => { pend = { t: performance.now() + ms, fn }; };
  const tarjetas = () => candidatos([panelEl && panelEl._cont]).filter(e => e.matches('.tarjeta-juego'));
  function filasRejilla() {
    const filas = [];
    for (const t of tarjetas()) {
      const y = t.closest('.rejilla > *').offsetTop;
      (filas.find(f => f.y === y) || filas[filas.push({ y, t: [] }) - 1]).t.push(t);
    }
    return filas.map(f => f.t);
  }
  function moverRejilla(a, dir, todos) {
    const filas = filasRejilla(), f = filas.findIndex(x => x.includes(a));
    if (f < 0) return;
    if (dir === 'izq' || dir === 'der') {
      const d = dir === 'der' ? 1 : -1, vecina = filas[f][filas[f].indexOf(a) + d];
      if (vecina) return ir(vecina);
      const antes = estado.pagina;
      pasar(d);
      if (estado.pagina !== antes) luego(() => { const n = filasRejilla(), fila = n[Math.min(f, n.length - 1)]; if (fila) ir(d > 0 ? fila[0] : fila[fila.length - 1], true); });
      return;
    }
    const otra = filas[f + (dir === 'abajo' ? 1 : -1)];
    if (otra) return ir(otra[Math.min(filas[f].indexOf(a), otra.length - 1)]);
    if (dir === 'arriba') ir(panelEl._extra.querySelector('input'));
    else ir(valido(barra.jugar) ? barra.jugar : espacial(a, dir, todos));
  }

  /* ---------- acciones ---------- */
  const tarjetaEnfocada = () => { const a = foco(); return a && a.matches('.bloque, .tarjeta-juego') && a.dataset.id !== MAS ? a : null; };
  function confirmar() {
    const el = foco();
    if (!valido(el)) return ir(inicial());
    if (el.hasAttribute('data-mantener')) return mantener(el, 'mando');
    if (el.matches('input:not([type=file]), textarea')) return abrirTeclado(el);
    if (el.id === 'v-puntos') antesVentana = el;
    if (el._aj) return alternarEdicion(el);
    el.click();
  }
  const SECCIONES = ['novedades', null, 'todos', 'galeria', 'ajustes'];
  function seccion(d) {
    const i = SECCIONES.indexOf(estado.panel) + d;
    if (i < 0 || i >= SECCIONES.length) return;
    if (SECCIONES[i] === null) { const antes = estado.panel; cerrarPanel(); volverAlContenido(antes); } else abrirPanel(SECCIONES[i]);
  }
  /* al cerrar ficha o panel con el mando, el foco no se queda en la barra o la cabecera (§3.3) */
  function volverAlContenido(antes) {
    if (antes !== 'ficha' && !PANELES.includes(antes)) return;
    const c = contexto();
    if (c === 'inicio') ir(bloques[estado.foco], true);
    else if (c === 'ficha' && zona(foco()) === 'cab') ir(inicial(c), true);
  }
  function pagina(d) {
    const c = contexto();
    if (c === 'todos') {
      const i = tarjetas().indexOf(foco()), antes = estado.pagina;
      pasar(d);
      if (estado.pagina !== antes && i >= 0) luego(() => { const l = tarjetas(); ir(l[Math.min(i, l.length - 1)], true); });
    } else if (c === 'ajustes') pasarPestana(d);
    else if (c === 'galeria') pasarFiltro(d);
    else if (c === 'ficha' && $('#detalle')._carrusel) $('#detalle')._carrusel.mover(d);
    else if (c === 'novedades' && panelEl._carrusel) panelEl._carrusel.mover(d);
    else if (c === 'inicio' && zona(foco()) === 'fila') { const l = filaIds(); enfocar(l[d < 0 ? 0 : l.length - 1]); ir(bloques[estado.foco], true); }
  }
  function ventana() {
    if (vModo) return cerrarVentana(false, true);
    if (['dialogo', 'menu', 'teclado', 'minimizado', 'salida', 'cerrada'].includes(contexto()) || !visible($('#v-puntos'))) return;
    antesVentana = foco();
    SON.abrir(); abrirVentana('fijo');
    enfocarEl($('#v-min'));
  }
  function opciones() {
    const c = contexto();
    if (c === 'teclado') return aceptar();
    if (c === 'ventana') return cerrarVentana(false, true);
    if (!['inicio', 'ficha', 'todos'].includes(c)) return;
    const t = c === 'ficha' ? bloques[estado.foco] : tarjetaEnfocada();
    if (!t || t.dataset.id === MAS) return;
    const r = t.getBoundingClientRect();
    menuJuego(t.dataset.id, { clientX: r.left + r.width / 2, clientY: r.top + r.height / 2 });
  }
  function accion(b) {
    const c = contexto(), d = b === BOT.RB || b === BOT.RT ? 1 : -1;
    if (c === 'salida') return terminarEntrada();
    switch (b) {
      case BOT.A: return confirmar();
      case BOT.B:
        if (c === 'teclado') return cerrarTeclado();
        if (c === 'ventana') return cerrarVentana(false, true);
        if (c === 'inicio') { if (foco() !== bloques[estado.foco]) ir(bloques[estado.foco]); return; }
        atras(); return volverAlContenido(c);
      case BOT.X:
        if (c === 'teclado') return borrar();
        if (c === 'todos') {
          const t = tarjetaEnfocada();
          if (t) seleccionar(t.dataset.id); /* manda la tarjeta enfocada, no la seleccionada antes */
          else if (!estado.sel) return;
          origenCarga = foco(); return jugar();
        }
        if (c === 'inicio' || c === 'ficha') { origenCarga = foco(); jugar(); }
        return;
      case BOT.Y: {
        if (c === 'teclado') return escribir(' ');
        if (!['inicio', 'ficha', 'todos'].includes(c)) return;
        const t = tarjetaEnfocada(), j = c === 'ficha' ? actual() : t ? juego(t.dataset.id) : actual();
        if (j) favorito(j.id);
        return;
      }
      case BOT.LB: case BOT.RB:
        if (c === 'teclado') return cursor(d);
        if (c === 'visor') return pasarFoto(d);
        if (c === 'inicio' || c === 'ficha' || PANELES.includes(c)) seccion(d);
        return;
      case BOT.LT: case BOT.RT: return c === 'visor' ? pasarFoto(d) : pagina(d);
      case BOT.VISTA: return ventana();
      case BOT.MENU: return opciones();
      case BOT.LS: if (c === 'teclado') mayus(); return;
    }
  }

  /* ---------- mantener para cerrar (§3.9) ---------- */
  let sost = null, permitido = false;
  function mantener(el, origen) {
    if (sost) return;
    sost = { el, origen, n: 0, t: 0 };
    el.style.setProperty('--llenado', 0); el.classList.add('manteniendo'); ayudas.style.setProperty('--llenado', 0);
    sost.t = setInterval(() => {
      if (!sost) return;
      if (!sost.el.isConnected || foco() !== sost.el) return soltarMantener();
      sost.n++; sost.el.style.setProperty('--llenado', sost.n); ayudas.style.setProperty('--llenado', sost.n);
      if (sost.n < CFG.pasos) { SON.foco(); return; }
      const b = sost.el;
      soltarMantener(); SON.cerrar();
      permitido = true; b.click(); permitido = false;
    }, CFG.mantener / CFG.pasos);
  }
  function soltarMantener() {
    if (!sost) return;
    clearInterval(sost.t);
    sost.el.classList.remove('manteniendo'); sost.el.style.removeProperty('--llenado'); ayudas.style.removeProperty('--llenado');
    sost = null;
  }
  addEventListener('click', e => {
    if (!e.detail && !permitido && e.target.closest && e.target.closest('[data-mantener]')) { e.preventDefault(); e.stopImmediatePropagation(); }
  }, true);
  const teclaDeActivar = e => (e.key === 'Enter' || e.key === ' ') && e.target.closest && e.target.closest('[data-mantener]');
  addEventListener('keydown', e => { const el = teclaDeActivar(e); if (el) { e.preventDefault(); if (!e.repeat) mantener(el, 'tecla'); } }, true);
  addEventListener('keyup', e => { if (teclaDeActivar(e)) e.preventDefault(); if (sost && sost.origen === 'tecla' && (e.key === 'Enter' || e.key === ' ')) soltarMantener(); }, true);
  addEventListener('blur', soltarMantener);

  /* ---------- teclado en pantalla (§3.7) ---------- */
  let teclado = null;
  const LETRAS = ['1234567890', 'qwertyuiop', 'asdfghjklñ'], SIMBOLOS = ['1234567890', '-.,:;/\\+=*', '()[]{}@!?%'];
  function tipoDe(el) {
    if (el.getAttribute('inputmode') === 'numeric') return 'numero';
    return el.getAttribute('maxlength') === '16' ? 'cuenta' : 'texto';
  }
  const permite = ch => !teclado || (teclado.tipo === 'numero' ? /^\d$/.test(ch) : teclado.tipo === 'cuenta' ? /^[A-Za-z0-9_]$/.test(ch) : true);
  function abrirTeclado(el) {
    teclado = { el, tipo: tipoDe(el), pos: el.value.length, simbolos: false, may: 0, tMay: 0, filas: [] };
    pintarTeclado(); SON.abrir();
    ir(teclado.tipo === 'numero' ? teclado.filas[0][0] : teclado.filas[1][0], true);
  }
  function cerrarTeclado(sinFoco) {
    if (!teclado) return;
    const el = teclado.el;
    teclado = null; tecladoEl.hidden = true; tecladoEl.replaceChildren();
    SON.cerrar();
    if (!sinFoco && visible(el)) enfocarEl(el);
  }
  function aceptar() {
    const el = teclado.el;
    cerrarTeclado();
    el.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
  }
  function tecla(texto, ancho, fn, extra = {}) {
    const b = boton({ class: 'tecla', ...extra, onclick: fn }, texto);
    b.style.gridColumn = 'span ' + ancho;
    return b;
  }
  function pintarTeclado() {
    const num = teclado.tipo === 'numero';
    const caracter = ch => {
      const c = teclado.may && !teclado.simbolos ? ch.toUpperCase() : ch;
      const b = tecla(c, 1, () => escribir(c), { 'data-c': ch });
      if (!permite(ch)) { b.classList.add('apagada'); b.setAttribute('aria-disabled', 'true'); }
      return b;
    };
    const mayT = () => tecla('⇧', 1, mayus, { class: 'tecla' + (teclado.may ? ' activo' : ''), 'data-c': 'may', 'aria-label': 'Mayúsculas' });
    const borraT = () => tecla('⌫', 1, borrar, { 'data-c': 'borrar', 'aria-label': 'Borrar' });
    const okT = n => tecla('Aceptar', n, aceptar, { 'data-c': 'ok' });
    let filas;
    if (num) filas = [['1', '2', '3'].map(caracter), ['4', '5', '6'].map(caracter), ['7', '8', '9'].map(caracter), [borraT(), caracter('0'), okT(1)]];
    else {
      const s = teclado.simbolos;
      filas = (s ? SIMBOLOS : LETRAS).map(f => [...f].map(caracter));
      filas.push([mayT(), ...[...(s ? '"\'#&<>~|' : 'zxcvbnm_')].map(caracter), borraT()]);
      filas.push([tecla(s ? 'abc' : '#+=', 2, () => { if (teclado.tipo === 'cuenta') return; teclado.simbolos = !teclado.simbolos; repintar(); }, { 'data-c': 'sim' }), tecla('Espacio', 5, () => escribir(' '), { 'data-c': ' ' }), okT(3)]);
      const apagar = e => { e.classList.add('apagada'); e.setAttribute('aria-disabled', 'true'); };
      if (!permite(' ')) apagar(filas[4][1]);
      if (teclado.tipo === 'cuenta') { apagar(filas[4][0]); }
    }
    teclado.filas = filas;
    teclado.tira = h('div', { class: 'tira mono', 'aria-live': 'polite' });
    tecladoEl.className = num ? 'numero' : '';
    tecladoEl.replaceChildren(teclado.tira, h('div', { class: 'teclas' }, filas.flat()));
    tecladoEl.hidden = false;
    pintarTira();
  }
  function repintar() {
    const c = foco() && foco().dataset ? foco().dataset.c : null;
    const f = teclado.filas.findIndex(x => x.includes(foco())), i = f < 0 ? 0 : teclado.filas[f].indexOf(foco());
    pintarTeclado();
    ir(teclado.filas.flat().find(b => b.dataset.c === c) || teclado.filas[Math.max(0, f)][i] || teclado.filas[0][0], true);
  }
  function pintarTira() {
    const v = teclado.el.value, p = teclado.pos = Math.min(teclado.pos, v.length);
    teclado.tira.replaceChildren(h('span', {}, v.slice(0, p)), h('i', { class: 'cursor-bloque' }), h('span', {}, v.slice(p)));
  }
  function poner(valor, pos) {
    const el = teclado.el;
    el.value = valor; teclado.pos = pos;
    el.dispatchEvent(new Event('input', { bubbles: true }));
    if (el.setSelectionRange) el.setSelectionRange(teclado.pos, teclado.pos);
    pintarTira();
  }
  function escribir(ch) {
    if (!teclado || !permite(ch)) return;
    const v = teclado.el.value, max = +teclado.el.getAttribute('maxlength') || Infinity;
    if (v.length >= max) return;
    SON.foco();
    poner(v.slice(0, teclado.pos) + ch + v.slice(teclado.pos), teclado.pos + ch.length);
    if (teclado.may === 1) { teclado.may = 0; repintar(); }
  }
  function borrar() {
    if (!teclado || !teclado.pos) return;
    const v = teclado.el.value;
    SON.foco();
    poner(v.slice(0, teclado.pos - 1) + v.slice(teclado.pos), teclado.pos - 1);
  }
  function cursor(d) { teclado.pos = Math.max(0, Math.min(teclado.el.value.length, teclado.pos + d)); pintarTira(); SON.foco(); }
  /* una pulsación: una letra; doble toque: bloqueo */
  function mayus() {
    if (!teclado || teclado.tipo === 'numero') return;
    const t = performance.now();
    teclado.may = teclado.may === 0 ? 1 : teclado.may === 1 && t - teclado.tMay < 400 ? 2 : 0;
    teclado.tMay = t; SON.foco(); repintar();
  }
  function moverTecla(dir) {
    const filas = teclado.filas, a = foco();
    let f = filas.findIndex(x => x.includes(a));
    if (f < 0) return ir(filas[0][0]);
    const vale = b => !b.classList.contains('apagada');
    if (dir === 'izq' || dir === 'der') {
      const fila = filas[f].filter(vale), i = fila.indexOf(a);
      return ir(fila[(i + (dir === 'der' ? 1 : -1) + fila.length) % fila.length]);
    }
    const d = dir === 'abajo' ? 1 : -1;
    for (f += d; filas[f]; f += d) { const l = filas[f].filter(vale); if (l.length) return ir(cercaEnX(a, l)); }
  }
  /* con el teclado en pantalla abierto, el teclado físico escribe en el campo */
  addEventListener('keydown', e => {
    if (!teclado || !e.isTrusted || e.ctrlKey || e.metaKey || e.altKey) return;
    const enCampo = e.target === teclado.el;
    let fn = e.key === 'Escape' ? () => cerrarTeclado() : e.key === 'Enter' ? aceptar : null;
    if (!fn && !enCampo) fn = e.key === 'Backspace' ? borrar : e.key === 'ArrowLeft' ? () => cursor(-1) : e.key === 'ArrowRight' ? () => cursor(1) : e.key.length === 1 ? () => escribir(e.key) : null;
    if (!fn) return;
    e.preventDefault(); e.stopImmediatePropagation(); fn();
  }, true);
  addEventListener('input', e => { if (teclado && e.target === teclado.el && e.isTrusted) { teclado.pos = e.target.selectionStart ?? e.target.value.length; pintarTira(); } });

  /* ---------- Elegir Java (§3.8) ---------- */
  function elegirJava(entrada) {
    const j = juego(estado.packAjustes);
    const usar = (nombre, propio) => {
      cerrarDialogo();
      if (propio) {
        const v = javaDe(j);
        if (!guardado.java.includes(v)) { guardado.java.push(v); guardar(); }
        cfg(j.id).java = `Java ${v} (recomendado)`;
      } else cfg(j.id).java = 'Personalizado: ' + nombre;
      SON.ok(); avisar('Java elegido: ' + nombre); pintarAjustes();
    };
    const opcion = (texto, fn) => boton({ class: 'java-op mono', onclick: fn }, texto);
    const rutas = ['C:\\Program Files\\Java\\jdk-21\\bin\\javaw.exe', 'C:\\Program Files\\Eclipse Adoptium\\jdk-17\\bin\\javaw.exe'];
    abrirDialogo('Elegir Java', h('div', { class: 'versiones' },
      rutas.map(r => opcion(r, () => usar(r))),
      opcion('Instalar el Java de Crownbit', () => usar('Java de Crownbit', true)),
      opcion('Buscar en carpetas (necesitas el mouse)', () => {
        if (modo === 'mando') { avisar('Para buscar en carpetas usa el mouse'); return; }
        cerrarDialogo(); entrada.click();
      })));
  }

  /* ---------- modo de entrada ---------- */
  let px = null, py = null, recorrido = 0;
  function ponerModo(m) {
    if (m === modo) return;
    modo = m;
    if (m === 'puntero') terminarEdicion();
    raiz.classList.toggle('modo-mando', m === 'mando');
    ayudas.hidden = true; pintado = '';
    if (m !== 'mando') { marcar(null); if (sost && sost.origen === 'mando') soltarMantener(); }
  }
  addEventListener('pointermove', e => {
    if (!e.isTrusted) return;
    if (px != null) recorrido += Math.hypot(e.clientX - px, e.clientY - py);
    px = e.clientX; py = e.clientY;
    if (recorrido > CFG.umbralMouse) ponerModo('puntero');
  }, true);
  addEventListener('pointerdown', e => { if (e.isTrusted) ponerModo('puntero'); }, true);
  /* keyup además: con el menú de ventana abierto, app.js se queda con el keydown de Esc y flechas */
  for (const t of ['keydown', 'keyup']) addEventListener(t, e => { if (e.isTrusted) ponerModo('teclado'); }, true);
  addEventListener('focusin', e => {
    const el = e.target;
    if (!(el instanceof Element)) return;
    const z = zona(el);
    zonas[z] = el;
    if (['rejilla', 'col', 'zona', 'panel'].includes(z) || el.closest('.panel')) zonas.panel = el;
  });

  /* ---------- barra de ayudas (§4) ---------- */
  const PILDORAS = { xbox: { 4: 'LB', 5: 'RB', 6: 'LT', 7: 'RT', 10: 'LS' }, ps: { 4: 'L1', 5: 'R1', 6: 'L2', 7: 'R2', 8: 'Create', 9: 'Options', 10: 'L3' }, generico: { 4: 'L1', 5: 'R1', 6: 'L2', 7: 'R2', 10: 'L3' }, switch: { 4: 'L', 5: 'R', 6: 'ZL', 7: 'ZR', 8: '−', 9: '+', 10: 'LS' } };
  const CARAS_G = { xbox: ['g_a', 'g_b', 'g_x', 'g_y'], ps: ['g_cruz', 'g_circulo', 'g_cuadro', 'g_triangulo'], generico: ['g_sur', 'g_este', 'g_oeste', 'g_norte'], switch: ['g_a', 'g_b', 'g_x', 'g_y'] };
  function icono(nombre) {
    const s = pix(nombre);
    s.style.width = s.style.height = 'calc(var(--ig) * 9)';
    s.setAttribute('data-g', nombre);
    return s;
  }
  const pildora = t => h('span', { class: 'pildora-boton' }, t);
  function glifo(k) {
    if (k === 'cruceta') return [icono('g_cruceta')];
    if (k === 'rs') return [icono('g_stick'), pildora('R')];
    if (k < 4) return [icono(CARAS_G[fam][k])];
    if (PILDORAS[fam][k]) return [pildora(PILDORAS[fam][k])];
    return [icono(k === 8 ? 'g_vista' : 'g_menu')];
  }
  /* la ayuda «X Jugar» solo si X de verdad puede jugar, instalar o actualizar */
  function puedeJugar(c) {
    const t = c === 'todos' && tarjetaEnfocada(), j = c !== 'todos' ? actual() : t ? juego(t.dataset.id) : estado.sel && juego(estado.sel);
    return !!j && !['bloqueado', 'mantenimiento'].includes(modoJugar(j));
  }
  function lista() {
    const c = contexto(), a = foco();
    const A = t => [[0], t], B = t => [[1], t], X = puedeJugar(c) && [[2], 'Jugar'], Y = [[3], 'Favorito'], SEC = [[4, 5], 'Secciones'], RS = [['rs'], 'Desplazar'];
    const CERRAR = [[0], 'Cerrar Crownbit', 'Mantén'];
    const sosten = a && a.hasAttribute && a.hasAttribute('data-mantener');
    switch (c) {
      case 'inicio': return zona(a) === 'fila' ? [A('Abrir'), X, Y, [[9], 'Opciones'], SEC] : [A('Elegir'), B('Volver'), X, SEC];
      case 'ficha': return [A('Elegir'), B('Volver'), X, Y, $('#detalle')._carrusel && [[6, 7], 'Novedades']];
      case 'todos': return [A('Seleccionar'), X, Y, [[6, 7], 'Página'], B('Cerrar')];
      case 'novedades': return a && a.matches('.nov-lista') ? [RS, B('Cerrar')] : [A('Elegir'), B('Cerrar'), RS, SEC];
      case 'ajustes': {
        if (edicion && edicion.el === a) return [B('Cancelar'), A('Listo'), [['cruceta'], '◀▶ Cambiar']];
        const r = a && a.getAttribute('role');
        const primera = A(r === 'slider' ? 'Editar' : r === 'switch' ? 'Cambiar' : a && a.matches('input, textarea') ? 'Escribir' : 'Elegir');
        return [primera, B(a && a.closest('.zona') ? 'Volver' : 'Cerrar'), [[6, 7], 'Pestaña'], RS];
      }
      case 'menu': return [A('Elegir'), B('Atrás')];
      case 'galeria': return [A('Ver'), B('Cerrar'), [[6, 7], 'Modpack'], RS, SEC];
      case 'visor': return [A('Elegir'), B('Volver'), [[4, 5], 'Anterior / siguiente']];
      case 'ventana': return [sosten ? CERRAR : A('Elegir'), B('Cerrar menú')];
      case 'dialogo': return [A('Elegir'), B('Cancelar')];
      case 'teclado': return [A('Escribir'), [[2], 'Borrar'], [[3], 'Espacio'], [[9], 'Aceptar'], B('Salir')];
      case 'carga': return carga.listo ? (visible($('#b-cerrar-mc')) ? [A('Elegir'), jugando && B('Ver Crownbit')] : []) : [B('Cancelar')];
      case 'descarga': return [A('Elegir'), B('Segundo plano')];
      case 'launcher': return [sosten ? CERRAR : A('Elegir')];
      case 'mant': return [CERRAR];
      default: return [];
    }
  }
  function pintarAyudas() {
    if (modo !== 'mando') return;
    const l = lista().filter(Boolean).slice(0, 5);
    const firma = fam + '|' + l.map(x => x.join(':')).join('|');
    if (firma === pintado) return;
    pintado = firma;
    /* row-reverse: la primera (más importante) queda a la derecha */
    ayudas.replaceChildren(...l.map(([ks, texto, antes]) => h('div', { class: antes ? 'ayuda sosten' : 'ayuda' }, antes && h('span', {}, antes), ks.flatMap(glifo), h('span', {}, texto))));
    ayudas.hidden = !l.length;
  }

  /* marcas de tarjeta abiertas en la tarjeta enfocada (§3.6) */
  function marcar(el) {
    if (marcada === el) return;
    if (marcada) marcada.classList.remove('marcas-abiertas');
    marcada = el;
    if (!el) return;
    el.classList.add('marcas-abiertas');
    el.querySelectorAll('.tip').forEach(t => t.style.setProperty('--tw', Math.ceil(t.querySelector('.tip-txt').offsetWidth / 6) * 6 + 'px'));
  }

  /* ---------- vigilancia por cuadro ---------- */
  function vigilar(ahora) {
    const c = contexto();
    const huellaSinPestana = huella().split(',');
    huellaSinPestana.splice(1, 1);
    const k = c + '|' + huellaSinPestana.join();
    if (k !== clave) {
      clave = k; tCambio = ahora; soltarMantener();
      if (nav.dir) nav.mudo = true;
      for (const r of Object.values(rep)) r.mudo = true;
    }
    if (teclado && (!visible(teclado.el) || dialogo || carga || vistaDesc || pantallaLauncher || vModo || menus.length)) cerrarTeclado(true);
    if (modo !== 'mando' || c === 'salida') { if (c === 'salida') ayudas.hidden = true, pintado = ''; return; }
    const cambio = c !== ctxAntes, veniaDe = ctxAntes;
    ctxAntes = c;
    if (pend) {
      if (ahora < pend.t) return;
      const fn = pend.fn; pend = null;
      if (c === 'todos') fn();
    }
    let a = foco();
    if (cambio && (veniaDe === 'ventana' || veniaDe === 'minimizado') && visible(antesVentana) && enAmbito(antesVentana) && (a === $('#v-puntos') || !valido(a))) ir(antesVentana, true);
    if (cambio && veniaDe === 'carga' && visible(origenCarga) && enAmbito(origenCarga)) { ir(origenCarga, true); origenCarga = null; }
    a = foco();
    if (!valido(a)) {
      let destino = null;
      if (memo && memo.c === c) destino = valido(memo.el) ? memo.el : (c === 'inicio' && memo.fila) || c === 'ficha' ? null : candidatos()[memo.i];
      ir(destino || inicial(c), true);
      a = foco();
    }
    if (valido(a)) memo = { c, el: a, i: candidatos().indexOf(a), fila: a.classList.contains('bloque') };
    marcar(c === 'ficha' || (c === 'inicio' && a && a.classList.contains('bloque')) ? bloques[estado.foco] : c === 'todos' && a && a.matches('.tarjeta-juego') ? a : null);
    pintarAyudas();
  }

  /* al soltar el stick derecho, si el foco quedó fuera de la vista pasa al primer control visible de ese lado */
  function recogerFoco(c) {
    const a = foco(), s = c.getBoundingClientRect();
    const cabe = e => { const r = e.getBoundingClientRect(); return r.top >= s.top - 4 && r.bottom <= s.bottom + 4; };
    if (!a || a === c || !c.contains(a) || cabe(a)) return;
    const l = candidatos([c]).filter(e => e !== c && cabe(e));
    ir(a.getBoundingClientRect().top < s.top ? l[0] : l[l.length - 1], true);
  }

  /* ---------- lectura ---------- */
  function reposo() { previos = []; nav = { dir: null, n: 0, sig: 0, mudo: false }; stickDir = null; rep = {}; }
  function leer() {
    const pads = mandos(), t = performance.now();
    if (!pads.length) { parar(); reposo(); return; }
    const dt = Math.min(.05, Math.max(0, (t - tAntes) / 1000)); tAntes = t;
    if (document.hidden || !document.hasFocus()) { reposo(); soltarMantener(); return; }
    const reciente = pads.reduce((a, b) => b.timestamp > a.timestamp ? b : a);
    fam = window.__famSteam || familia(reciente.id);   /* Steam disfraza el mando de Xbox: él sabe cuál es */
    const ahora = performance.now();
    vigilar(ahora);

    const abajo = [];
    for (let i = 0; i < 17; i++) {
      abajo[i] = pads.some(p => {
        /* Nintendo tiene A a la derecha y X arriba: se cruzan para que cada botón haga lo que dice su letra */
        const b = p.buttons[i < 4 && familia(p.id) === 'switch' ? i ^ 1 : i];
        if (!b) return false;
        return i === BOT.LT || i === BOT.RT ? b.value >= (previos[i] ? CFG.gatilloSuelta : CFG.gatillo) : b.pressed;
      });
    }
    const flancos = abajo.map((v, i) => v && !previos[i]);
    const sueltos = abajo.map((v, i) => !v && previos[i]);
    previos = abajo;

    /* stick izquierdo: zona muerta radial con histéresis */
    const [x = 0, y = 0, , ry = 0] = reciente.axes, m = Math.hypot(x, y);
    if (m < (stickDir ? CFG.suelta : CFG.activa) || m < CFG.centro) stickDir = null;
    else stickDir = Math.abs(x) > Math.abs(y) ? (x > 0 ? 'der' : 'izq') : (y > 0 ? 'abajo' : 'arriba');
    const cruz = [12, 13, 14, 15].find(i => abajo[i]);
    const dir = cruz !== undefined ? DIRS[cruz] : stickDir;
    const scroll = Math.abs(ry) > CFG.rsMuerta;

    const hayEntrada = flancos.some(Boolean) || (dir && dir !== nav.dir) || scroll;
    if (hayEntrada || abajo.some(Boolean) || dir) recorrido = 0;
    if (sueltos[BOT.A] && sost && sost.origen === 'mando') soltarMantener();

    if (hayEntrada && (modo !== 'mando' || contexto() === 'salida')) {
      audio();
      const c = contexto();
      terminarEntrada();
      if (c !== 'salida') {
        /* el primer botón solo despierta: enseña el foco y las ayudas */
        ponerModo('mando');
        if (!avisadoMapeo && reciente.mapping !== 'standard') { avisadoMapeo = true; avisar('Este mando no tiene mapeo estándar: los botones pueden no coincidir'); }
      }
      nav = { dir, n: 0, sig: Infinity, mudo: true };
      for (let i = 0; i < 17; i++) if (abajo[i]) rep[i] = { sig: Infinity, mudo: true };
      vigilar(ahora);
      return;
    }
    if (modo !== 'mando') { if (!dir) nav = { dir: null, n: 0, sig: 0, mudo: false }; return; }
    if (hayEntrada) {
      audio(); terminarEntrada();
      if (!avisadoMapeo && reciente.mapping !== 'standard') { avisadoMapeo = true; avisar('Este mando no tiene mapeo estándar: los botones pueden no coincidir'); }
    }

    /* cruceta / stick: repetición con aceleración */
    if (dir !== nav.dir) {
      nav = { dir, n: 0, sig: ahora + CFG.retraso, mudo: false };
      if (dir) { moverFoco(dir); vigilar(ahora); }
    } else if (dir && !nav.mudo && ahora >= nav.sig) {
      nav.n++;
      const paso = nav.n >= CFG.rapidoTras ? CFG.rapido : CFG.repetir;
      nav.sig = Math.max(nav.sig + paso, ahora + paso / 2); /* un cuadro lento no suelta una ráfaga */
      moverFoco(dir); vigilar(ahora);
    }

    for (let i = 0; i < 12; i++) {
      if (!abajo[i]) { delete rep[i]; continue; }
      const gatillo = i === BOT.LT || i === BOT.RT, borra = i === BOT.X && contexto() === 'teclado';
      if (flancos[i]) {
        if (i === BOT.A && ahora - tCambio < CFG.antirebote) continue;
        rep[i] = { sig: ahora + (gatillo ? CFG.retrasoLT : CFG.retrasoX), mudo: !gatillo && !borra };
        accion(i); vigilar(performance.now());
      } else if (rep[i] && !rep[i].mudo && ahora >= rep[i].sig) {
        rep[i].sig += gatillo ? CFG.repetirLT : CFG.repetirX;
        accion(i); vigilar(performance.now());
      }
    }

    /* stick derecho: desplaza el contenedor activo */
    if (scroll) {
      const a = foco();
      let cont = a && a !== document.body ? contenedor(a) : null;
      if (!cont) for (const r of raices()) { if (r) cont = [r, ...r.querySelectorAll('*')].find(e => contenedor(e) === e); if (cont) break; }
      if (cont) {
        restoScroll += Math.sign(ry) * ((Math.abs(ry) - CFG.rsMuerta) / (1 - CFG.rsMuerta)) ** 2 * CFG.rsVel * dt;
        const px_ = Math.trunc(restoScroll);
        if (px_) { cont.scrollTop += px_; restoScroll -= px_; }
        desplazado = cont;
      }
    } else {
      restoScroll = 0;
      if (desplazado) { recogerFoco(desplazado); desplazado = null; }
    }
  }
  /* temporizador y no requestAnimationFrame: un cuadro lento al abrir un panel se tragaba las pulsaciones cortas */
  function arrancar() { if (!raf && mandos().length) { tAntes = performance.now(); raf = setInterval(leer, 8); } }
  function parar() { clearInterval(raf); raf = 0; }
  addEventListener('gamepadconnected', () => { avisar('Mando conectado'); arrancar(); });
  addEventListener('gamepaddisconnected', () => {
    if (mandos().length) return;
    parar(); reposo(); soltarMantener(); cerrarTeclado(true);
    ponerModo('puntero'); avisar('Mando desconectado');
  });
  arrancar();

  window.__mando = { contexto, ambito: () => raices(), get modo() { return modo; }, familia: () => fam, cfg: CFG, activo: () => !!raf };
  return { get modo() { return modo; }, tecladoAbierto: () => !!teclado, abrirTeclado, cerrarTeclado, elegirJava };
})();
