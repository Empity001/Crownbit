/* Versión B: conecta los botones del prototipo con el motor. */
if (window.__cb) {
  const enviar = m => window.chrome.webview.postMessage(m);
  document.body.classList.add('real');
  document.querySelector('#mundo').append(document.querySelector('#entrada')); /* fuera del recorte de la entrada: la línea corre sobre el escritorio */
  if (window.__cb.version) LAUNCHER.v = window.__cb.version;
  let cuentas = window.__cb.cuentas, actualCuenta = window.__cb.cuenta;
  const nombres = () => cuentas.map(c => c.nombre);
  window.etiquetaCuenta = n => cuentas.find(c => c.nombre === n)?.sinConexion ? 'Sin conexión' : 'Cuenta de Microsoft';
  const ponerCuentas = () => { estado.cuentas = nombres(); estado.cuenta = actualCuenta; };
  ponerCuentas();
  NOVEDADES.splice(0, NOVEDADES.length, ...window.__cb.novedades);

  const arteProto = arte;
  arte = (j, ancho) => {
    if (!j.icono) return j.real ? arteProto(j, ancho) : respaldo(j);
    const img = h('img', { class: 'real', src: j.icono, alt: '' });
    const d = h('div', { class: 'arte' }, img);
    img.onerror = () => d.replaceWith(respaldo(j));
    return d;
  };

  /* Jugar / Instalar / Actualizar: lo hace el motor */
  const lanzarProto = lanzar; /* la pantalla de carga del prototipo */
  let mcAbierto = false; /* un Minecraft que ya corría (de otra sesión) */
  window.cbYaAbierto = () => { mcAbierto = true; notificar('Minecraft ya está abierto', 'No hace falta abrirlo otra vez', 'rosa'); };
  lanzar = (id, opciones) => {
    if (mcAbierto) { SON.error(); avisar('Minecraft ya está abierto'); return; }
    const j = juego(id), bajando = descDe(j, version(j));
    if (bajando) { if (bajando.estado === 'pausa') reanudarDescarga(bajando); abrirVistaDesc(bajando, rectJugar()); return; }
    if (!version(j).instalada) { iniciarDescarga(j); return; }
    canceladas.delete(version(j).id);
    lanzarProto(id, opciones);
  };
  window.cbNoArranco = () => { if (carga && carga.motor && !carga.listo) cancelarCarga(false); };
  /* instalar solo descarga; actualizar usa lo que toque. Ninguno abre el juego. */
  iniciarDescarga = (j, v = version(j)) => {
    if (fueraWL(j)) { avisar(motivoWL(j)); return; }
    canceladas.delete(v.id);
    SON.ok(); avisar(`Preparando ${j.nombre}…`);
    enviar({ t: 'instalar', host: j.id, id: v.id });
  };
  irAVerificar = id => { const j = juego(id) || actual(); if (j) enviar({ t: 'reparar', host: j.id, id: version(j).id }); };

  /* desinstalar: primero el tamaño real, luego el diálogo del prototipo */
  const desinstalarProto = pedirDesinstalar;
  let porDesinstalar = null;
  pedirDesinstalar = (j, v) => { porDesinstalar = { j, v }; enviar({ t: 'desinstalar_ver', id: v.id }); };
  window.cbDesinstalar = d => { const p = porDesinstalar; if (!p || p.v.id !== d.id) return; p.v.mb = d.mb; desinstalarProto(p.j, p.v); };
  window.cbDesinstalado = d => { const p = porDesinstalar; porDesinstalar = null; if (p) notificar('Desinstalado', `${p.j.nombre} · ${fmtMB(d.mb)}`, 'blanco'); };

  /* progreso real: la misma cola y pantalla de descarga del prototipo, movida por el motor */
  const buscarVersion = id => { for (const j of JUEGOS) { const v = j.versiones.find(v => v.id === id); if (v) return [j, v]; } return []; };
  const quitarDesc = d => { DESCS.splice(DESCS.indexOf(d), 1); if (vistaDesc && vistaDesc.d === d) { esperaCursor(false); cerrarVista(false); } };
  window.cbJuego = g => {
    if (!g.corriendo) mcAbierto = false;
    const [j, v] = buscarVersion(g.id); if (!j) return;
    if (carga && carga.motor && !carga.listo) { /* Jugar en marcha */
      if (carga.vid !== v.id) return;
      if (g.corriendo) { carga.fin(); return; }
      if (g.busy && g.fase === 'launching') { carga.visto = true; carga.poner(g.pct / 100, g.texto); return; }
      if (g.busy && g.fase !== 'stopping') { esperaCursor(false); quitarCarga(); volverUI(); } /* antes hay que actualizar o reparar */
      else { if (!g.busy && carga.visto) cancelarCarga(false); return; }
    }
    if (g.corriendo) {
      if (carga) return;
      DESCS.filter(d => d.real).forEach(quitarDesc); quitarVistaYa();
      UI.forEach(s => { $(s).getAnimations().forEach(a => a.cancel()); $(s).inert = true; $(s).style.visibility = 'hidden'; });
      const c = carga = { id: j.id, real: true, r: rectJugar(), velo: h('div'), capa: $('#carga'), t: null, listo: true };
      c.capa.hidden = false; ocultarLauncher(c);
      UI.forEach(s => { $(s).style.visibility = ''; });
      return;
    }
    if (carga && carga.real) cerrarJuego();
    if (!g.busy || g.fase === 'stopping' || canceladas.has(v.id)) return;
    let d = descDe(j, v);
    if (d && d.estado === 'pausa') return; /* un último aviso de la que se acaba de pausar */
    if (!d) {
      if (g.fase === 'launching' && v.instalada && !v.act) { if (g.texto) avisar(g.texto); return; }
      d = descarga(j, v, 'activa'); d.java = g.modo === 'java';
      DESCS.push(d); refrescarEstados(); abrirVistaDesc(d, rectJugar());
    }
    d.p = Math.min(1, Math.max(0, g.pct / 100));
    d.mb = g.total ? Math.round(g.total / 1048576) : d.mb;
    d.texto = g.texto + (g.total ? ` · ${fmtMB(Math.round((g.rec || 0) / 1048576))} de ${fmtMB(d.mb)}` : '');
    if (vistaDesc && vistaDesc.d === d && d.tipo === 'instalar' && d.mb && vistaDesc.sub) vistaDesc.sub.textContent = `${d.hasta} · ${fmtMB(d.mb)}`;
    progresoUI(d);
  };
  const descarga = (j, v, estado) => ({ id: j.id, vid: v.id, tipo: v.instalada ? 'actualizar' : 'instalar', real: true, desde: v.v, hasta: v.act ? v.act.v : v.v, mb: 0, archivos: 0, p: 0, texto: '', estado, fallo: null, t: null });
  /* el motor confirma la cancelación (fallo: no se pudo, así que la que estaba en pausa vuelve a su sitio) */
  window.cbCancelado = n => {
    const d = canceladas.get(n.id);
    setTimeout(() => canceladas.delete(n.id), n.fallo ? 0 : 1500);
    if (n.fallo && d && !DESCS.includes(d)) { d.estado = 'pausa'; DESCS.push(d); refrescarEstados(); }
  };
  window.cbPausado = n => {
    const d = DESCS.find(x => x.real && x.vid === n.id);
    if (!n.paused && d && d.estado === 'pausa') { d.estado = 'activa'; estadoPausa(d); refrescarEstados(); } /* ya estaba terminando */
  };
  /* descargas que quedaron en pausa en otra sesión */
  JUEGOS.forEach(j => j.versiones.forEach(v => { if (v.pausa) DESCS.push(descarga(j, v, 'pausa')); }));
  if (DESCS.length) { refrescarEstados(); setTimeout(() => notificar('Descarga en pausa', 'Puedes reanudarla cuando quieras', 'rosa'), 2500); }
  /* estado instalado tras terminar (o fallar, o desinstalar) */
  window.cbVersion = n => {
    const [j, v] = buscarVersion(n.id); if (!j) return;
    const d = DESCS.find(x => x.real && x.vid === v.id);
    Object.assign(v, { v: n.v, instalada: n.instalada, act: n.act, capturas: n.capturas });
    if (n.pausa && !canceladas.has(v.id)) { /* se quedó a medias (pausa o fallo): sigue ahí para reanudar o cancelar */
      if (!d) DESCS.push(descarga(j, v, 'pausa')); else if (d.estado !== 'pausa') { d.estado = 'pausa'; estadoPausa(d); }
    } else if (d) {
      quitarDesc(d);
      /* lo instaló a propósito: entra en su fila (si no estaba) */
      if (!d.java && d.tipo === 'instalar' && n.instalada && !RECIENTES.includes(j.id)) { RECIENTES.unshift(j.id); guardar(); if (!estado.panel) { pintarFila(); actualizarBarra(); } else filaSucia = true; }
      if (!d.java && n.instalada && !n.act) { SON.descargaLista(); notificar(d.tipo === 'instalar' ? 'Instalado' : 'Actualizado', d.tipo === 'instalar' ? j.nombre : `${j.nombre} ${n.v}`, d.tipo === 'instalar' ? 'blanco' : 'verde', true); }
    }
    refrescarEstados(); if (estado.panel === 'ajustes') pintarAjustes();
  };

  /* ajustes que guarda el motor */
  window.cbJava = d => {
    const [j] = buscarVersion(d.id); if (!j) return;
    const c = cfg(j.id); c.cargado = d.id; c.memoria = d.max; c.args = d.args; c.auto = d.auto;
    j.java = d.major; c.java = d.ruta ? 'Personalizado: ' + d.ruta.split(/[\\/]/).slice(-3).join('\\') : `Java ${d.major} (recomendado)`;
    if (estado.panel === 'ajustes' && estado.pestAjustes === 'java') pintarAjustes();
  };
  /* la ficha: datos reales, que la app junta al abrirla */
  const fichas = {};
  const haceCuanto = iso => {
    if (!iso) return 'Sin jugar';
    const [a, m, d] = iso.split('-').map(Number), hoy = new Date();
    const n = Math.round((new Date(hoy.getFullYear(), hoy.getMonth(), hoy.getDate()) - new Date(a, m - 1, d)) / 864e5);
    return n <= 0 ? 'Hoy' : n === 1 ? 'Ayer' : n < 30 ? `Hace ${n} días` : fmtFecha(iso);
  };
  const jugadoEn = s => s == null ? '—' : s < 60 ? '0 min' : s < 3600 ? `${Math.floor(s / 60)} min` : `${Math.floor(s / 3600)} h ${Math.floor(s % 3600 / 60)} min`;
  datosDe = (j, pedir) => {
    const v = version(j), f = fichas[v.id];
    if (pedir || !f) enviar({ t: 'ficha', id: v.id });
    const x = (hay, texto) => !f ? '…' : hay ? texto() : '—';
    return [
      ['Última partida', x(f && f.segundos != null, () => f.ultima ? haceCuanto(f.ultima) : f.segundos ? 'Hace más de 2 meses' : 'Sin jugar')],
      ['Tiempo jugado', x(true, () => jugadoEn(f.segundos))],
      ['Ocupa en disco', x(f && f.disco != null, () => !v.instalada ? 'No instalado' : fmtMB(Math.round(f.disco / 1048576)))],
      ['Mods opcionales', x(f && f.mods, () => f.mods.total ? `${f.mods.activos} de ${f.mods.total}` : 'Ninguno')],
      ['Memoria', x(f && f.memoria, () => f.memoria.toLocaleString('es-ES') + ' GB')],
      ['Minecraft', x(f && f.mc, () => f.mc)],
      ['Java', x(f && f.java, () => f.java.ok ? String(f.java.major) : f.java.auto ? `${f.java.major} (se instala solo)` : `Falta ${f.java.major}`)]
    ];
  };
  window.cbFicha = d => {
    fichas[d.id] = d;
    const j = estado.detalle && juego(estado.foco);
    if (j && version(j).id === d.id) pintarDetalle(false);
  };

  /* falta Java: el diálogo de Crownbit, no uno de Windows */
  window.cbPideJava = n => {
    if (dialogo) return;
    const [j] = buscarVersion(n.id);
    SON.error();
    dialogoNuevo(`Falta Java ${n.major}`,
      h('p', {}, `${j ? j.nombre : 'Este modpack'} necesita Java ${n.major} y no está en este equipo.`),
      h('div', { class: 'dialogo-botones' },
        boton({ class: 'primario', onclick: () => { cerrarDialogo(); enviar({ t: 'instalarJava' }); avisar(`Instalando Java ${n.major}…`); } }, 'Instalar Java'),
        boton({ onclick: () => { cerrarDialogo(); enviar({ t: 'noJava' }); } }, 'Ahora no')));
  };
  /* notas de versión: las de GitHub. El cuerpo es lo que se escribió en «Qué cambia» del Publisher */
  const lineas = texto => {
    let l = String(texto || '').split(/\r?\n/);
    const i = l.findIndex(x => /^\W*qu[eé] cambia/i.test(x));
    if (i >= 0) l = l.slice(i + 1);
    return l.map(cruda => {
      const marca = cruda.match(/^\s*(#{1,6}|[-*•+]|\d+[.)])\s+/);
      const x = cruda.slice(marca ? marca[0].length : 0).replace(/\*\*|__|`/g, '').replace(/\[([^\]]+)\]\([^)]+\)/g, '$1').trim();
      if (!x || /^(crownbit\s+)?v?\d+(\.\d+)+$/i.test(x)) return null; /* la versión ya es el título */
      if (marca && marca[1][0] !== '#') return x;
      return { c: marca || !/[.!?…]$/.test(x) ? 'tit' : 'txt', x };
    }).filter(Boolean);
  };
  const libre = () => !dialogo && !pantallaLauncher && !carga && !vistaDesc && !salida;
  const novedadesDeVersion = () => {
    const n = NOTAS.find(x => x.v === LAUNCHER.v), CLAVE_VISTA = 'crownbit.vista';
    let vista = null; try { vista = localStorage.getItem(CLAVE_VISTA); } catch (e) { return; }
    if (!n || vista === n.v) return;
    const nuevo = !vista && !RECIENTES.length && !guardado.favs.length; /* primer uso: no hay «nuevo» */
    if (!nuevo) {
      if (!libre()) { setTimeout(novedadesDeVersion, 3000); return; }
      dialogoNuevo(`Nuevo en Crownbit ${n.v}`, h('ul', { class: 'notas' }, n.l.map(itemNota)),
        h('div', { class: 'dialogo-botones' }, boton({ class: 'primario', onclick: () => cerrarDialogo() }, 'Entendido')));
    }
    try { localStorage.setItem(CLAVE_VISTA, n.v); } catch (e) { /* sin almacenamiento */ }
  };
  window.cbNotas = d => {
    NOTAS.splice(0, NOTAS.length, ...d.map(e => {
      const v = String(e.version).replace(/^v/, ''), t = String(e.name || '').replace(/^v/, '');
      return { v, t: t === v ? '' : t, f: e.date ? fmtFecha(e.date.slice(0, 10)) : '', l: lineas(e.body) };
    }));
    if (estado.panel === 'ajustes') pintarAjustes();
    setTimeout(novedadesDeVersion, 2500);
  };
  window.cbMods = d => { modsReales[d.id] = d; if (estado.panel === 'ajustes' && estado.pestAjustes === 'mods') pintarAjustes(); };

  /* cuentas: cambiar, añadir y cerrar sesión pasan por la app */
  const cabProto = pintarCab;
  pintarCab = (...a) => {
    if (estado.cuenta !== actualCuenta) {
      const c = cuentas.find(x => x.nombre === estado.cuenta);
      const quitada = !nombres().every(n => estado.cuentas.includes(n));
      if (quitada) enviar({ t: 'salir' }); else if (c) enviar({ t: 'cuenta', id: c.id });
      actualCuenta = estado.cuenta;
    }
    return cabProto(...a);
  };
  const ajustesProto = pintarAjustes;
  pintarAjustes = (...a) => {
    if (estado.nuevaCuenta) { estado.nuevaCuenta = false; enviar({ t: 'anadir' }); }
    return ajustesProto(...a);
  };

  window.cbCuentas = d => { cuentas = d.cuentas; actualCuenta = d.cuenta; ponerCuentas(); cabProto(); if (estado.panel === 'ajustes') ajustesProto(); };
  window.cbAviso = t => avisar(t);
  window.cbVerificar = () => { };
}

/* Restaurada: se arrastra por la franja de arriba (sin tocar botones), como cualquier ventana. */
if (window.chrome && window.chrome.webview) {
  addEventListener('pointerdown', e => {
    if (e.button !== 0 || e.clientY > innerHeight * .16) return;
    if (e.target.closest('button,a,input,select,[role="button"],.bt,.foco,#paneles,#capa-menu')) return;
    window.chrome.webview.postMessage({ t: 'arrastrar' });
  }, true);
}

window.cbMandoSteam = d => { window.__famSteam = d && d.fam; };

/* la cara real: cuadro 8x8 de la skin más su capa de sombrero */
{
  const caraEjemplo = caraDe;
  window.__caras = {};
  caraDe = (nombre, cls) => {
    const lienzo = caraEjemplo(nombre, cls), piel = window.__caras[nombre];
    if (piel) {
      const img = new Image();
      img.onload = () => {
        const g = lienzo.getContext('2d');
        g.clearRect(0, 0, 8, 8);
        g.drawImage(img, 8, 8, 8, 8, 0, 0, 8, 8);
        g.drawImage(img, 40, 8, 8, 8, 0, 0, 8, 8);
      };
      img.src = piel;
    }
    return lienzo;
  };
  window.cbCaras = d => {
    if (JSON.stringify(d) === JSON.stringify(window.__caras)) return;
    window.__caras = d;
    cabProto();
    if (estado.panel === 'ajustes') ajustesProto();
  };
}

/* actualización de Crownbit y mantenimiento, con los datos reales */
{
  const z = n => String(n).padStart(2, '0');
  const aMant = m => {
    if (!m.until) return {};
    if (!m.untilHasTime) return { fecha: String(m.until).slice(0, 10) };
    const x = new Date(m.until);
    return { fecha: `${x.getFullYear()}-${z(x.getMonth() + 1)}-${z(x.getDate())}`, hora: `${z(x.getHours())}:${z(x.getMinutes())}` };
  };
  let ofrecida = null;
  window.cbNueva = d => {
    if (d.actual) LAUNCHER.v = d.actual;
    if (!LAUNCHER.nueva) avisoLauncher(d.v); else LAUNCHER.nueva = d.v;
    if (ofrecida === d.v && !d.pedida) return;
    ofrecida = d.v;
    if (!pantallaLauncher && !dialogo && !carga && !vistaDesc) dialogoLauncher();
  };
  window.cbAvisos = d => {
    const packs = d.packs || {};
    JUEGOS.forEach(j => {
      const m = packs[j.id] && packs[j.id].mantenimiento;
      if (m) j.mant = { ...aMant(m), permitidos: m.allowed ? [estado.cuenta] : [] }; else delete j.mant;
    });
    JUEGOS.forEach(j => {
      const a = packs[j.id] && packs[j.id].acceso, lista = a ? a.enLista : null;
      j.whitelist = lista !== null && lista !== undefined; j.wl = lista ? [estado.cuenta] : [];
    });
    refrescarEstados(); pintarJugar(); relojMant();
    if (d.mantenimientoGlobal) {
      LAUNCHER.mant = aMant(d.mantenimientoGlobal);
      if (!pantallaLauncher) pantallaMantGlobal(); else relojMant();
    } else if (LAUNCHER.mant) levantarMantGlobal();
    if (d.launcher && d.launcher.blocked && !pantallaLauncher) {
      LAUNCHER.nueva = LAUNCHER.nueva || d.launcher.minVersion;
      launcherObligatorio();
    }
  };
}

/* ajustes del juego, avisos sueltos, fallos y cuenta sin conexión */
{
  const CAMPOS = { gameWidth: 'ancho', gameHeight: 'alto', fullscreen: 'completa', autoConnect: 'conectar', launchDetached: 'separar' };
  window.ajusteJuego = (k, v) => {
    JUEGOS.forEach(j => cfg(j.id)[CAMPOS[k]] = v);
    if ((k === 'gameWidth' || k === 'gameHeight') && !(+v >= 100)) return;
    nativo({ t: 'ajuste', k, v: k === 'gameWidth' || k === 'gameHeight' ? +v : v });
  };
  window.cbAjustes = d => JUEGOS.forEach(j => Object.entries(CAMPOS).forEach(([k, c]) => { if (d[k] !== undefined && d[k] !== null) cfg(j.id)[c] = typeof d[k] === 'number' ? String(d[k]) : d[k]; }));
  window.__jugadores = {};
  window.cbJugadores = d => { window.__jugadores[d.id] = d.texto; };
  const libre = () => !dialogo && !pantallaLauncher && !carga && !vistaDesc;
  const vistos = new Set();
  window.cbAvisoSuelto = d => {
    if (!libre() || vistos.has(d.id)) return;
    vistos.add(d.id);
    dialogoNuevo(d.titulo, ...(d.texto ? [h('p', {}, d.texto)] : []), h('div', { class: 'dialogo-botones' },
      boton({ class: 'primario', onclick: () => { cerrarDialogo(); nativo({ t: 'leido', id: d.id }); } }, 'Entendido')));
  };
  window.cbFallo = d => {
    cerrarDialogo();
    dialogoNuevo('Minecraft se cerró con un error',
      h('p', {}, 'Este es el informe. No se envía a ningún lado: cópialo o guárdalo para pasarlo tú.'),
      h('pre', { style: 'max-height:40vh;overflow:auto;white-space:pre-wrap;font-size:12px;user-select:text' }, d.texto),
      h('div', { class: 'dialogo-botones' },
        boton({ class: 'primario', onclick: () => nativo({ t: 'informe', como: 'copiar' }) }, 'Copiar informe'),
        boton({ onclick: () => nativo({ t: 'informe', como: 'guardar' }) }, 'Guardar informe'),
        boton({ onclick: () => cerrarDialogo() }, 'Cerrar')));
  };
  window.dialogoSinConexion = () => {
    let nombre = '', piel = '';
    dialogoNuevo('Jugar sin conexión',
      h('p', {}, 'Nombre de 3 a 16 letras, números o guion bajo.'),
      entradaTexto('', 'Nombre de jugador', v => nombre = v.trim(), '', { placeholder: 'Nombre de jugador', maxlength: '16' }),
      entradaTexto('', 'Skin de NameMC', v => piel = v.trim(), '', { placeholder: 'Skin de NameMC (opcional)' }),
      h('div', { class: 'dialogo-botones' },
        boton({ class: 'primario', onclick: () => { if (!/^\w{3,16}$/.test(nombre)) { avisar('Usa de 3 a 16 letras, números o guion bajo'); return; } cerrarDialogo(); nativo({ t: 'offline', nombre, piel }); } }, 'Entrar'),
        boton({ onclick: () => cerrarDialogo() }, 'Cancelar')));
  };
}
