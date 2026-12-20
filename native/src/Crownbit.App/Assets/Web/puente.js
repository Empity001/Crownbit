/* Versión B: conecta los botones del prototipo con el motor. */
const AYUDA_SKIN = 'Pega el id de la skin (16 letras y números) o su enlace namemc.com/skin/…. Por nombre de jugador no se puede: NameMC no lo permite.';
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
  /* Jugar otro modpack con Minecraft abierto: hay que cerrar el actual (normal, guardando) y esperar a que termine */
  let preguntaJuego = null; /* el diálogo sobre el juego abierto: se quita solo si Minecraft se cierra */
  const nombreDe = (j, v) => j.versiones.length > 1 ? `${j.nombre} ${v.nombre}` : j.nombre;
  const dialogoCambiar = (j, v) => {
    SON.aviso();
    dialogoNuevo(`Tienes que cerrar ${jugando.nombre} para jugar ${nombreDe(j, v)}`,
      h('p', {}, 'Minecraft se cierra como siempre, guardando tu mundo. Cuando termine, abro el otro.'),
      h('div', { class: 'dialogo-botones' },
        boton({ class: 'primario', onclick: () => {
          cerrarDialogo();
          if (!jugando) { lanzar(j.id); return; }
          jugando.despues = { id: j.id, vid: v.id };
          nativo({ t: 'parar' });
          if (carga) pintarJuego(); else volverAJuego();
        } }, 'Cerrar y jugar'),
        boton({ onclick: () => cerrarDialogo() }, 'Seguir jugando')));
    preguntaJuego = dialogo;
  };
  window.cbSinRespuesta = d => {
    const despues = jugando?.despues || null;
    if (jugando) { jugando.despues = null; pintarJuego(); }
    cerrarDialogo(); SON.error();
    const seguir = forzar => () => {
      cerrarDialogo();
      if (jugando) jugando.despues = despues;
      nativo(d.saliendo ? { t: 'cerrar', modo: forzar ? 'forzar' : 'cerrar' } : { t: 'parar', forzar });
      pintarJuego();
    };
    dialogoNuevo('Minecraft no responde',
      h('p', {}, `${jugando?.nombre || 'Minecraft'} todavía no se cierra. Puede que siga guardando. Si lo fuerzas, puedes perder el avance que no se haya guardado.`),
      h('div', { class: 'dialogo-botones' },
        boton({ class: 'primario', onclick: seguir(false) }, 'Seguir esperando'),
        boton({ class: 'peligro', onclick: seguir(true) }, 'Forzar cierre')));
    preguntaJuego = dialogo;
  };
  const juegoCerrado = () => {
    const despues = jugando.despues;
    jugando = null; viendo = false;
    if (dialogo && dialogo === preguntaJuego) cerrarDialogo();
    if (carga && carga.real) cerrarJuego();
    pintarCab(); actualizarBarra();
    if (despues) setTimeout(() => { estado.version[despues.id] = despues.vid; actualizarBarra(); lanzar(despues.id); }, 600);
  };
  const volverProto = window.cbVolver;
  window.cbVolver = m => { if (!m?.rapido) viendo = false; volverProto(m); }; /* al reabrir, primero lo que se está jugando */
  lanzar = (id, opciones) => {
    if (jugando) {
      if (carga && !carga.listo || dialogo) return;
      const otro = juego(id);
      if (jugando.vid === version(otro).id) { volverAJuego(); return; }
      if (!['bloqueado', 'mantenimiento'].includes(modoJugar(otro))) { dialogoCambiar(otro, version(otro)); return; }
    }
    const j = juego(id), bajando = descDe(j, version(j));
    if (bajando) { if (bajando.estado === 'pausa') reanudarDescarga(bajando); abrirVistaDesc(bajando, rectJugar()); return; }
    if (!version(j).instalada) { iniciarDescarga(j); return; }
    canceladas.delete(version(j).id);
    lanzarProto(id, opciones);
  };
  window.cbNoArranco = () => { if (carga && carga.motor && !carga.listo) cancelarCarga(false); };
  /* instalar solo descarga; actualizar usa lo que toque. Ninguno abre el juego. */
  const midiendo = new Set();
  iniciarDescarga = async (j, v = version(j)) => {
    if (fueraWL(j)) { avisar(motivoWL(j)); return; }
    if (midiendo.has(v.id)) return;
    canceladas.delete(v.id);
    SON.ok(); avisar(`Preparando ${j.nombre}…`);
    if (!v.instalada) {
      midiendo.add(v.id);
      const d = await medir(v.id);
      midiendo.delete(v.id);
      if (d && d.libre < d.necesario) { sinEspacio(j, v, 'instalar', d.necesario, d.libre); return; }
    }
    enviar({ t: 'instalar', host: j.id, id: v.id });
  };

  /* disco: lo que ocupa (o necesita) cada versión, medido por el motor */
  const disco = {}, esperaDisco = {};
  const pedirDisco = id => enviar({ t: 'disco', id });
  const medir = id => new Promise(ok => { (esperaDisco[id] ||= []).push(ok); pedirDisco(id); setTimeout(() => ok(null), 5000); });
  const filaDisco = v => {
    const d = disco[v.id], t = v.instalada ? 'Ocupando' : 'Espacio necesario';
    if (!d) return [t, '…'];
    if (v.instalada) return [t, fmtMB(d.usado)];
    /* corto: la columna de la ficha corta lo que pase de ~30 letras */
    return [t, h('span', d.libre < d.necesario ? { style: 'color:var(--error)' } : {}, `${fmtMB(d.necesario)} (${fmtMB(d.libre)} libres)`)];
  };
  /* solo cambia ese dato: repintar la ficha cada pocos segundos quitaría el foco */
  window.cbDisco = d => {
    disco[d.id] = d;
    (esperaDisco[d.id] || []).splice(0).forEach(f => f(d));
    const j = estado.detalle && juego(estado.foco);
    if (!j || version(j).id !== d.id) return;
    const dt = [...document.querySelectorAll('#detalle .datos dt')].find(x => x.textContent === 'Ocupando' || x.textContent === 'Espacio necesario');
    if (!dt) return;
    const [t, valor] = filaDisco(version(j));
    dt.textContent = t; dt.nextElementSibling.replaceChildren(valor);
  };
  setInterval(() => { /* los mundos crecen con el juego abierto */
    const j = estado.detalle && juego(estado.foco); if (!j || j.quitado) return;
    const v = version(j);
    if (jugando || (carga && carga.real) || descDe(j, v)?.estado === 'activa') pedirDisco(v.id);
  }, 5000);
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
    const [j, v] = buscarVersion(g.id);
    /* mientras se cierra sigue siendo «jugando»: si no responde, vuelve a estar en marcha */
    const abierto = g.corriendo || (g.fase === 'stopping' && !!jugando);
    if (abierto && j) jugando = { id: j.id, vid: v.id, nombre: nombreDe(j, v), cerrando: !g.corriendo, despues: jugando?.despues || null };
    else if (!abierto && !g.busy && jugando) { juegoCerrado(); return; }
    if (!j) return;
    if (carga && carga.motor && !carga.listo) { /* Jugar en marcha */
      if (carga.vid !== v.id) return;
      if (g.corriendo) { viendo = false; carga.fin(); return; }
      if (g.busy && g.fase === 'launching') { carga.visto = true; carga.poner(g.pct / 100, g.texto); return; }
      if (g.busy && g.fase !== 'stopping') { esperaCursor(false); quitarCarga(); volverUI(); } /* antes hay que actualizar o reparar */
      else { if (!g.busy && carga.visto) cancelarCarga(false); return; }
    }
    if (abierto) {
      if (carga) { pintarJuego(); return; }
      DESCS.filter(d => d.real).forEach(quitarDesc); quitarVistaYa();
      if (viendo) { pintarCab(); actualizarBarra(); } else volverAJuego();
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
    delete disco[v.id];
    if (estado.detalle && estado.foco === j.id && version(j) === v) pedirDisco(v.id);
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
    c.recomendada = d.rec ?? null;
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
    if (!j.quitado) {
      if (pedir || !f) enviar({ t: 'ficha', id: v.id });
      if (pedir || !disco[v.id]) pedirDisco(v.id);
    }
    const x = (hay, texto) => !f ? '…' : hay ? texto() : '—';
    return [
      ['Última partida', x(f && f.segundos != null, () => f.ultima ? haceCuanto(f.ultima) : f.segundos ? 'Hace más de 2 meses' : 'Sin jugar')],
      ['Tiempo jugado', x(true, () => jugadoEn(f.segundos))],
      filaDisco(v),
      ['Mods opcionales', x(f && f.mods, () => f.mods.total ? `${f.mods.activos} de ${f.mods.total}` : 'Ninguno')],
      ['Memoria', x(f && f.memoria, () => f.memoria.toLocaleString('es-ES') + ' GB' + (f.recomendada ? ` (recomendada ${f.recomendada.toLocaleString('es-ES')} GB)` : ''))],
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
  window.memRecomendada = j => cfg(j.id).recomendada ?? null;

  window.quitarCuenta = n => { const c = cuentas.find(x => x.nombre === n); if (c) enviar({ t: 'quitarCuenta', id: c.id }); };

  /* skin de NameMC: solo para quien juega sin conexión */
  const skin = { texto: '', estado: '', error: false };
  const pintarCuenta = () => { if (estado.panel === 'ajustes' && estado.pestAjustes === 'cuenta') ajustesProto(); };
  const decirSkin = (texto, error = false) => { skin.estado = texto; skin.error = error; pintarCuenta(); };
  window.hojaPiel = () => {
    const c = cuentas.find(x => x.nombre === estado.cuenta);
    if (!c?.sinConexion) return null;
    const usar = () => {
      if (!skin.texto) { SON.error(); decirSkin('Pega el id de la skin o su enlace de NameMC.', true); return; }
      SON.ok(); decirSkin('Aplicando skin…'); enviar({ t: 'piel', texto: skin.texto });
    };
    return [h('div', { class: 'ajuste alto' }, h('span', { class: 'rot' }, 'Skin (NameMC)'), h('span', { class: 'des' }, AYUDA_SKIN),
      entradaTexto(skin.texto, 'Skin de NameMC', v => skin.texto = v.trim(), '', { placeholder: 'Id o enlace de la skin', onkeydown: e => { if (e.key === 'Enter') usar(); } }),
      h('div', { class: 'der' },
        c.frente && h('img', { src: c.frente, alt: 'Tu skin actual', style: 'width:48px;height:96px;image-rendering:pixelated' }),
        boton({ onclick: usar }, 'Usar skin'),
        c.piel && boton({ onclick: () => { SON.cerrar(); decirSkin('Quitando skin…'); enviar({ t: 'pielQuitar' }); } }, 'Quitar skin')),
      h('span', { class: 'des', role: 'status', style: skin.error ? 'color:var(--error)' : '' }, skin.estado))];
  };
  window.cbPiel = d => {
    if (d.ok) skin.texto = '';
    else if (!(estado.panel === 'ajustes' && estado.pestAjustes === 'cuenta')) { SON.error(); avisar(d.error); }
    decirSkin(d.ok ? (d.id ? 'Skin lista. La verás al jugar.' : 'Skin quitada.') : d.error, !d.ok);
  };

  /* modpacks en vivo: la app avisa que cambiaron; la fila sigue siendo del jugador */
  window.cbRecarga = si => { const e = document.querySelector('#recarga'); if (e) e.hidden = !si; };
  const enUso = id => DESCS.some(d => d.id === id) || carga?.id === id || vistaDesc?.d.id === id
    || (estado.detalle && estado.foco === id) || (estado.panel === 'ajustes' && estado.packAjustes === id);
  const repintar = () => {
    const hay = id => JUEGOS.some(j => j.id === id);
    for (const lista of [RECIENTES, guardado.favs]) for (let i = lista.length - 1; i >= 0; i--) if (!hay(lista[i])) lista.splice(i, 1);
    guardar();
    if (centroPendiente && !hay(centroPendiente)) centroPendiente = null;
    if (forzado && !hay(forzado)) forzado = null;
    if (estado.sel && !hay(estado.sel)) estado.sel = null;
    if (estado.packAjustes && !hay(estado.packAjustes)) estado.packAjustes = null;
    if (estado.foco !== MAS && !hay(estado.foco)) estado.foco = focoInicial();
    fondoActual = null; /* el fondo puede ser otro con el mismo juego */
    if (estado.panel) filaSucia = true;
    pintarFila(); actualizarBarra(); refrescarEstados();
    if (estado.detalle) pintarDetalle(false);
    if (estado.panel === 'ajustes') ajustesProto();
    else if (estado.panel === 'todos') pintarTodos();
  };
  /* los que ya no se publican pero estaban en uso: se van al soltarlos */
  let tQuitar = 0;
  const purgar = () => {
    let fuera = false;
    for (let i = JUEGOS.length - 1; i >= 0; i--) if (JUEGOS[i].quitado && !enUso(JUEGOS[i].id)) { JUEGOS.splice(i, 1); fuera = true; }
    if (!JUEGOS.some(j => j.quitado)) { clearInterval(tQuitar); tQuitar = 0; }
    return fuera;
  };
  window.cbJuegos = d => {
    if (!d.juegos.length) return;
    NOVEDADES.splice(0, NOVEDADES.length, ...d.novedades);
    const tocados = new Set([...d.cambiados, ...d.nuevos]);
    d.juegos.forEach(n => {
      const j = juego(n.id);
      if (!j) { const nuevo = window.aJuego(n, JUEGOS.length); nuevo.fav = false; JUEGOS.push(nuevo); return; }
      const bajando = v => DESCS.some(x => x.vid === v.id);
      const versiones = n.versiones.map(nv => {
        const v = j.versiones.find(x => x.id === nv.id);
        if (!v) return nv;
        return Object.assign(v, bajando(v) ? { nombre: nv.nombre } : nv); /* la que se está bajando no se toca */
      });
      versiones.push(...j.versiones.filter(v => bajando(v) && !versiones.includes(v)));
      Object.assign(j, { nombre: n.nombre, desc: n.desc || '', icono: n.icono, banner: n.banner, fondo: n.fondo, versiones });
      delete j.quitado;
      if (bloques[j.id]) bloques[j.id]._marca = null; /* la tarjeta se vuelve a dibujar */
      /* un modpack con perfiles puede haber cambiado solo en uno de ellos */
      if ([j.id, ...versiones.map(v => v.id)].some(id => tocados.has(id))) {
        const c = cfg(j.id); c.cargado = null;
        versiones.forEach(v => { delete fichas[v.id]; delete modsReales[v.id]; delete disco[v.id]; });
      }
    });
    JUEGOS.forEach(j => { if (!d.juegos.some(n => n.id === j.id)) j.quitado = true; });
    purgar();
    if (!tQuitar && JUEGOS.some(j => j.quitado)) tQuitar = setInterval(() => { if (purgar()) repintar(); }, 1000);
    repintar();
  };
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
      if (!pantallaLauncher) pantallaMantGlobal();
      relojMant();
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
      h('p', { class: 'tenue' }, AYUDA_SKIN),
      h('div', { class: 'dialogo-botones' },
        boton({ class: 'primario', onclick: () => { if (!/^\w{3,16}$/.test(nombre)) { avisar('Usa de 3 a 16 letras, números o guion bajo'); return; } cerrarDialogo(); nativo({ t: 'offline', nombre, piel }); } }, 'Entrar'),
        boton({ onclick: () => cerrarDialogo() }, 'Cancelar')));
  };
}
