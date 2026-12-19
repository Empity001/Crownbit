/* Versión B: conecta los botones del prototipo con el motor. */
if (window.__cb) {
  const enviar = m => window.chrome.webview.postMessage(m);
  document.body.classList.add('real');
  document.querySelector('#mundo').append(document.querySelector('#entrada')); /* fuera del recorte de la entrada: la línea corre sobre el escritorio */
  let cuentas = window.__cb.cuentas, actualCuenta = window.__cb.cuenta;
  const nombres = () => cuentas.map(c => c.nombre);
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
  lanzar = id => {
    const j = juego(id), bajando = descDe(j, version(j));
    if (bajando) { abrirVistaDesc(bajando, rectJugar()); return; }
    if (!estado.cuenta) { SON.error(); avisar('Añade una cuenta en Ajustes para jugar'); return; }
    SON.ok(); avisar(`Preparando ${j.nombre}…`);
    enviar({ t: 'jugar', host: j.id, id: version(j).id });
  };
  iniciarDescarga = j => lanzar(j.id);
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
    const [j, v] = buscarVersion(g.id); if (!j) return;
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
    if (!g.busy || g.fase === 'stopping') return;
    let d = descDe(j, v);
    if (!d) {
      if (g.fase === 'launching' && v.instalada && !v.act) { if (g.texto) avisar(g.texto); return; }
      const tipo = v.instalada ? 'actualizar' : 'instalar';
      d = { id: j.id, vid: v.id, tipo, real: true, desde: v.v, hasta: v.act ? v.act.v : v.v, mb: 0, archivos: 0, p: 0, texto: '', estado: 'activa', fallo: null, t: null };
      DESCS.push(d); refrescarEstados(); abrirVistaDesc(d, rectJugar());
    }
    d.p = Math.min(1, Math.max(0, g.pct / 100));
    d.mb = g.total ? Math.round(g.total / 1048576) : d.mb;
    d.texto = g.texto + (g.total ? ` · ${fmtMB(Math.round((g.rec || 0) / 1048576))} de ${fmtMB(d.mb)}` : '');
    if (vistaDesc && vistaDesc.d === d && d.tipo === 'instalar' && d.mb && vistaDesc.sub) vistaDesc.sub.textContent = `${d.hasta} · ${fmtMB(d.mb)}`;
    progresoUI(d);
  };
  /* estado instalado tras terminar (o fallar, o desinstalar) */
  window.cbVersion = n => {
    const [j, v] = buscarVersion(n.id); if (!j) return;
    const d = DESCS.find(x => x.real && x.vid === v.id);
    Object.assign(v, { v: n.v, instalada: n.instalada, act: n.act, capturas: n.capturas });
    if (d) {
      quitarDesc(d);
      if (n.instalada && !n.act) { SON.descargaLista(); notificar(d.tipo === 'instalar' ? 'Instalado' : 'Actualizado', d.tipo === 'instalar' ? j.nombre : `${j.nombre} ${n.v}`, d.tipo === 'instalar' ? 'blanco' : 'verde', true); }
    }
    refrescarEstados(); if (estado.panel === 'ajustes') pintarAjustes();
  };

  /* ajustes que guarda el motor */
  window.cbJava = d => {
    const [j] = buscarVersion(d.id); if (!j) return;
    const c = cfg(j.id); c.cargado = d.id; c.memoria = d.max; c.args = d.args; c.auto = d.auto;
    if (estado.panel === 'ajustes' && estado.pestAjustes === 'java') pintarAjustes();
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
