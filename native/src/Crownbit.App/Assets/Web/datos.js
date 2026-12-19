/* Datos de ejemplo del prototipo */
const PALETAS = {
  'noche-rosa': ['#1A1022', '#3A1840', '#8E2468', '#D63D9E', '#F07CC4'],
  hielo: ['#0E1626', '#1F3550', '#3F6E8C', '#8FC1D4', '#E4F2F5'],
  ambar: ['#1C120C', '#4A2616', '#9A4E1E', '#E09A3A', '#F6D98A'],
  musgo: ['#0E1710', '#1E3320', '#3E6233', '#7FA24A', '#CFE08C'],
  cobre: ['#170F10', '#3B1E1A', '#7A3A26', '#C46A3C', '#F0B080'],
  end: ['#0B0A14', '#1E1A33', '#43386B', '#8F7FC8', '#E8E1A8']
};

const uno = (v, extra = {}) => [{ id: 'unica', nombre: 'Versión', v, nota: '', instalada: true, mb: 1000, ...extra }];

const JUEGOS = [
  { id: 'panolis', whitelist: true, wl: ['Empi_Ty', 'Pan_Olis'], nombre: 'Panolis', real: 'cover_panolis.png', pal: 'noche-rosa', emb: 'base_ui_18', fav: true, versiones: [
    { id: 'completa', nombre: 'Completa', v: 'v1.0.5', nota: 'Todos los mods', instalada: true, mb: 1400, act: { v: 'v1.0.6', forzar: false, mb: 250 } },
    { id: 'lite', nombre: 'Lite', v: 'v3.0.14 beta', nota: 'Más ligera', instalada: true, mb: 900, act: { v: 'v3.0.15 beta', forzar: true, mb: 180 } }] },
  { id: 'fulgur', whitelist: true, wl: ['Empi_Ty', 'Fulgur_Fan'], nombre: 'Fulgur', real: 'cover_fulgur.png', pal: 'ambar', emb: 'base_habilidades_07', fav: true, versiones: uno('v0.17.1', { mb: 2100 }) },
  { id: 'trworld', nombre: 'TR world project', real: 'cover_trworld.png', pal: 'hielo', emb: 'exp4_minecraft_h2_f01_c06', versiones: uno('v1.0.0', { instalada: false, mb: 1400 }) },
  { id: 'empanada', nombre: 'Empanada Craft', real: 'cover_empanada.png', pal: 'cobre', emb: 'base_aventura_05', versiones: uno('v2.1.0', { mb: 800, act: { v: 'v2.1.1', forzar: false, mb: 120 } }) }
];

[
  ['Ceniza Boreal', 'v2.3.0', 'noche-rosa', 'montes', 'base_habilidades_01'],
  ['Reino Coral', 'v1.4.2', 'hielo', 'mar', 'base_habilidades_02'],
  ['Hollín y Hierro', 'v0.9.8', 'cobre', 'ciudad', 'base_equipo_12'],
  ['Últimos Faroles', 'v1.1.0', 'ambar', 'ciudad', 'base_habilidades_31'],
  ['Bruma de Obsidiana', 'v3.0.1', 'end', 'montes', 'base_magia_pociones_19'],
  ['Cosecha Lenta', 'v1.0.3', 'musgo', 'respaldo', 'base_recursos_29'],
  ['Vigía del Páramo', 'v2.0.0', 'ambar', 'dunas', 'base_ui_23'],
  ['Mareas de Cobre', 'v1.6.4', 'cobre', 'mar', 'base_ui_17'],
  ['Nido de Wyvern', 'v0.5.0 beta', 'noche-rosa', 'montes', 'exp4_minecraft_h1_f01_c13'],
  ['Sal y Pólvora', 'v1.2.7', 'cobre', 'dunas', 'exp4_minecraft_h2_f01_c10'],
  ['Jardín Sculk', 'v1.0.0', 'end', 'bosque', 'base_habilidades_26'],
  ['Cartógrafos', 'v2.2.1', 'ambar', 'respaldo', 'base_aventura_01'],
  ['Hielo Antiguo', 'v1.3.0', 'hielo', 'montes', 'base_habilidades_06'],
  ['Forja Estelar', 'v4.1.0', 'end', 'vacia', 'base_habilidades_28'],
  ['Raíces del End', 'v1.0.9', 'end', 'bosque', 'base_habilidades_25'],
  ['Pueblo Lunar', 'v2.5.3', 'hielo', 'ciudad', 'base_tesoro_10'],
  ['Arcilla Roja', 'v1.1.4', 'cobre', 'respaldo', 'base_aventura_07'],
  ['Cuerda y Engranaje', 'v0.8.2', 'ambar', 'ciudad', 'base_ui_21'],
  ['Alquimia Rota', 'v1.7.0', 'noche-rosa', 'vacia', 'base_magia_pociones_12'],
  ['Valle Ámbar', 'v2.0.4', 'ambar', 'bosque', 'exp4_minecraft_h1_f01_c12'],
  ['Huerto Carmesí', 'v1.0.1', 'musgo', 'bosque', 'exp4_minecraft_h1_f01_c11']
].forEach(([nombre, v, pal, escena, emb], i) => JUEGOS.push({
  id: nombre.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/ /g, '-'),
  nombre, pal, escena, emb,
  /* demo: cada tercer modpack sin instalar; el primero tiene una actualización de 300 MB */
  versiones: uno(v, { instalada: i % 3 !== 2, mb: 700 + (i * 53) % 900, ...(i === 0 ? { act: { v: 'v2.3.1', forzar: false, mb: 300 } } : {}) })
}));

const NOVEDADES = [
  { j: 'panolis', etq: 'v1.0.6', f: '2026-12-16', h: '20:00', t: 'La luna de sangre ya no perdona',
    x: 'Las noches rojas traen oleadas más largas y un jefe nuevo en las ruinas.\n- Lleva *antorchas de sobra*\n- No duermas al raso\n- El jefe suelta el _Corazón carmesí_\n\n1. Junta a tu grupo\n2. Bajen a las ruinas antes de medianoche\n3. Si caen, el botín los espera 5 minutos\n\nOjo: los cofres de las ruinas se rellenan en cada luna de sangre, no cada día.' },
  { j: 'panolis', etq: 'Servidor', f: '2026-12-16', h: '09:00', nivel: 'importante', t: 'Mantenimiento esta noche',
    x: 'El server de Panolis se apaga de *03:00 a 05:00*. Guarda tu inventario antes de esa hora.' },
  { j: 'panolis', etq: 'Normas', f: '2026-12-01', t: 'Normas actualizadas',
    x: 'Se valen las granjas automáticas si las apagas al desconectarte. El resto de las normas no cambia.' },
  { j: 'panolis', etq: 'v1.0.5', f: '2026-11-30', t: 'Ajustes de equilibrio',
    x: 'Cofres con botín más variado y menos repetido. No hace falta empezar mundo nuevo.' },
  { j: 'panolis', etq: 'v1.0.4', f: '2026-11-18', t: 'Archivos al día',
    x: 'Corrige cierres al cambiar de dimensión y carga más rápido.\nSi ves <b>esto</b> con todo y signos, es a propósito: el HTML se muestra como texto.' },
  { j: 'fulgur', etq: 'Servidor', f: '2026-12-18', h: '09:40', nivel: 'critica', t: 'Server caído',
    x: 'El server de Fulgur no responde desde las 09:30. Ya lo estamos revisando y tu mundo está a salvo. Avisamos aquí en cuanto vuelva.' },
  { j: 'fulgur', etq: 'Servidor', f: '2026-12-17', h: '22:15', nivel: 'importante', t: 'Lag en las noches',
    x: 'Las tormentas grandes están dando lag entre las 22:00 y la 01:00. Bajamos la frecuencia de rayos mientras lo arreglamos.' },
  { j: 'fulgur', etq: 'v0.17.1', f: '2026-12-11', t: 'Tormentas que cargan tus máquinas',
    x: 'Los pararrayos ahora alimentan la red de energía. Una buena tormenta puede tener la fundición prendida toda la noche.' },
  { j: 'fulgur', etq: 'Comunidad', f: '2026-12-09', t: 'Copias de seguridad diarias',
    x: 'Los mundos del server se respaldan cada madrugada y se guardan siete días.' },
  { j: 'trworld', etq: 'v1.0.0', f: '2026-12-08', t: 'Se abre el continente del norte',
    x: 'Tres biomas helados, puertos abandonados y una ruta comercial que conecta las aldeas. El mapa antiguo se conserva.' },
  { j: 'empanada', etq: 'Evento', f: '2026-12-13', h: '20:00', nivel: 'importante', t: 'Torneo de construcción el fin de semana',
    x: 'Torneo en el server de la comunidad. El tema se anuncia el *viernes a las 20:00*.' },
  { j: 'empanada', etq: 'v2.1.1', f: '2026-12-05', t: 'Cocina de temporada',
    x: 'Catorce recetas de invierno, un horno de leña y mesas para comer en grupo y repartir los efectos.' },
  { j: 'ceniza-boreal', etq: 'v2.3.0', f: '2026-12-02', t: 'Refugios bajo la ceniza',
    x: 'La ceniza se junta en los techos que no barres. Barre a tiempo o construye con pendiente.' },
  { j: 'forja-estelar', etq: 'v4.1.0', f: '2026-11-28', t: 'Aleaciones de meteorito',
    x: 'Los restos que caen del cielo se funden en la forja estelar para hacer herramientas que no se rompen.' }
];

const NOTAS = [
  { v: '4.0.0', f: '18 dic 2026', t: 'Ahora somos Crownbit', l: ['Nuevo nombre y nueva corona. Tus modpacks, cuentas y ajustes siguen donde estaban.', 'Las marcas de whitelist y mantenimiento ahora salen en cada tarjeta.', 'Avisos y Novedades se juntaron en un solo lugar: Novedades.'] },
  { v: '3.10.2', f: '12 dic 2026', t: 'Arranque más rápido', l: ['Abre antes en equipos con disco lento.', 'Corregido el conteo de mods al verificar archivos.'] },
  { v: '3.10.1', f: '3 dic 2026', t: 'Arreglos de Java', l: ['Java 21 se instala aunque la ruta tenga acentos.', 'La memoria elegida se guarda por modpack.'] },
  { v: '3.10.0', f: '22 nov 2026', t: 'Mods opcionales', l: ['Buscador y grupos en la lista de mods.', 'Las capturas se abren desde los ajustes de Juego.'] },
  { v: '3.9.4', f: '4 nov 2026', t: 'Descargas', l: ['Las descargas cortadas siguen donde se quedaron.'] },
  { v: '3.9.3', f: '20 oct 2026', t: 'Menos memoria', l: ['Usa menos memoria con muchos modpacks en Todos.'] },
  { v: '3.9.2', f: '2 oct 2026', t: 'Arreglos de sonido', l: ['Los sonidos de la interfaz respetan el silencio al abrir.'] }
];

const MODS = [
  ['Sodium', 'Rendimiento', 'Dibuja el mundo más deprisa', true],
  ['Lithium', 'Rendimiento', 'Optimiza la lógica del juego', true],
  ['FerriteCore', 'Rendimiento', 'Reduce el uso de memoria', true],
  ['Entity Culling', 'Rendimiento', 'No dibuja lo que no ves', false],
  ['Continuity', 'Visual', 'Cristales y bloques con texturas conectadas', true],
  ['Not Enough Animations', 'Visual', 'Más animaciones en primera persona', false],
  ['Falling Leaves', 'Visual', 'Hojas que caen de los árboles', false],
  ['JEI', 'Utilidad', 'Consulta recetas dentro del inventario', true],
  ['Xaero’s Minimap', 'Utilidad', 'Minimapa con puntos de ruta', true],
  ['AppleSkin', 'Utilidad', 'Muestra lo que alimenta cada comida', true],
  ['Presence Footsteps', 'Sonido', 'Pasos distintos según el suelo', false],
  ['Sound Physics', 'Sonido', 'Eco y amortiguación en cuevas', false],
  ['AmbientSounds', 'Sonido', 'Ambiente propio de cada bioma', true]
];

const BASE_MODS = ['Create', 'Farmer’s Delight', 'Waystones', 'Supplementaries', 'Quark', 'Botania', 'Tom’s Storage', 'Alex’s Mobs', 'Terralith', 'Tectonic', 'YUNG’s Better Dungeons', 'Chef’s Delight', 'Aquaculture', 'Iron Chests', 'Comforts', 'Corpse', 'Architectury', 'Cloth Config', 'GeckoLib', 'Curios', 'Patchouli', 'Balm', 'Bookshelf', 'Citadel', 'Moonlight Lib', 'Zeta', 'Kotlin for Forge', 'Mouse Tweaks', 'Jade', 'Carry On', 'Easy Villagers', 'Trash Cans', 'Simple Voice Chat', 'Handcrafted', 'Chipped', 'Macaw’s Bridges', 'Macaw’s Roofs', 'Nature’s Compass'];

/* Material de ejemplo por modpack: Java que pide, fondo de instancia, logo, icono de tarjeta y descripción */
const DESC = {
  panolis: 'Supervivencia nocturna con ruinas, jefes y lunas de sangre. Para jugar en grupo y volver a la base antes de que anochezca.',
  fulgur: 'Tecnología movida por tormentas: redes de energía, fundiciones y automatización que crece contigo.',
  trworld: 'Un mapa persistente con comercio entre aldeas, puertos y un continente helado por explorar.',
  empanada: 'Cocina, huertos y construcción tranquila. Recetas de temporada y mesas para comer en grupo.'
};
JUEGOS.forEach((j, i) => {
  j.java = ['fulgur', 'trworld'].includes(j.id) || i % 4 === 2 ? 17 : 21;
  j.fondo = !(j.id === 'trworld' || i % 5 === 4);
  j.logo = ['panolis', 'empanada', 'ceniza-boreal'].includes(j.id);
  j.desc = DESC[j.id] || 'Modpack de ejemplo: exploración, construcción y unos cuantos jefes repartidos por el mapa.';
});
/* Rutas relativas a assets/: tarjeta (carátula), banner (cabecera), fondo (escenario). */
Object.assign(JUEGOS.find(j => j.id === 'trworld'), {
  tarjeta: 'tarjeta_trworld.svg',
  banner: 'banner_trworld.svg',
  fondo: 'banner_trworld.svg'
});
