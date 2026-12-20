/* Degradados en bandas con tramado Bayer 4×4: los píxeles de un color se van metiendo en el siguiente,
   con el mismo píxel que los marcos (--p). Es un paint worklet: el navegador lo pinta una vez por tamaño y lo reutiliza. */
const BAYER = [[0, 8, 2, 10], [12, 4, 14, 6], [3, 11, 1, 9], [15, 7, 13, 5]];
const BANDAS = 6;
/* t de 0 a 1 → escalón; banda lisa y, hacia el final, se van metiendo los píxeles de la que sigue */
function escalon(t, x, y) {
  const s = Math.max(0, Math.min(1, t)) * BANDAS, k = Math.min(BANDAS - 1, s | 0), f = Math.max(0, Math.min(1, (s - k - .35) / .65));
  return (k + (f > (BAYER[y & 3][x & 3] + .5) / 16 ? 1 : 0)) / BANDAS;
}
const hex = c => [1, 3, 5, 7].map(i => i < c.length ? parseInt(c.slice(i, i + 2), 16) : 255);
const css = ([r, g, b, a]) => `rgba(${r | 0},${g | 0},${b | 0},${a / 255})`;
const mezcla = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t);
/* celda por celda, juntando las seguidas del mismo color */
function pintar(g, ancho, alto, p, color) {
  const cols = Math.ceil(ancho / p), filas = Math.ceil(alto / p);
  for (let y = 0; y < filas; y++) {
    let desde = 0, antes = color(0, y, cols, filas);
    for (let x = 1; x <= cols; x++) {
      const c = x < cols ? color(x, y, cols, filas) : null;
      if (c === antes) continue;
      g.fillStyle = antes; g.fillRect(desde * p, y * p, (x - desde) * p, p);
      desde = x; antes = c;
    }
  }
}
const lado = props => parseInt(props.get('--p'), 10) || 4;

/* de arriba abajo, con las paradas de --t-g: «#color posición, …» */
registerPaint('trama', class {
  static get inputProperties() { return ['--p', '--t-g']; }
  paint(g, { width, height }, props) {
    const paradas = String(props.get('--t-g')).split(',').map(s => s.trim().split(/\s+/)).filter(s => s[0]).map(([c, pos]) => [hex(c), +pos]);
    if (!paradas.length) return;
    const en = t => {
      let i = 1; while (i < paradas.length - 1 && t > paradas[i][1]) i++;
      const [a, desde] = paradas[i - 1], [b, hasta] = paradas[i] || paradas[i - 1];
      return css(mezcla(a, b, hasta > desde ? Math.max(0, Math.min(1, (t - desde) / (hasta - desde))) : 0));
    };
    const memo = new Map();
    pintar(g, width, height, lado(props), (x, y, cols, filas) => {
      const t = escalon(y / Math.max(1, filas - 1), x, y);
      if (!memo.has(t)) memo.set(t, en(t));
      return memo.get(t);
    });
  }
});

/* el fondo sin imagen: gris con dos manchas rosas y, si lleva --t-velo, la sombra de arriba y abajo ya incluida */
registerPaint('trama-fondo', class {
  static get inputProperties() { return ['--p', '--t-velo']; }
  paint(g, { width, height }, props) {
    const p = lado(props), velo = String(props.get('--t-velo')).trim() === '1';
    const rosa = [214, 61, 158], sombra = [20, 17, 22], memo = new Map();
    /* elipse: radios y centro en fracción de la caja; se apaga al 70 % */
    const mancha = (x, y, rx, ry, cx, cy, fuerza) => escalon(1 - Math.hypot((x - cx) / rx, (y - cy) / ry) / .7, this.cx, this.cy) * fuerza;
    const sombraEn = y => y < .3 ? .55 - .5 * (y / .3) : y < .65 ? .05 + .15 * (y - .3) / .35 : .2 + .6 * (y - .65) / .35;
    pintar(g, width, height, p, (x, y, cols, filas) => {
      this.cx = x; this.cy = y;
      const u = (x + .5) / cols, v = (y + .5) / filas;
      const a = mancha(u, v, .55, .45, .5, .55, .34), b = mancha(u, v, .40, .35, .82, .08, .14);
      const s = velo ? escalon(sombraEn(v) / .8, x, y) * .8 : 0, clave = a + ' ' + b + ' ' + s;
      if (!memo.has(clave)) memo.set(clave, css(mezcla(mezcla(mezcla([42, 40, 44], rosa, b), rosa, a), sombra, s).concat(255)));
      return memo.get(clave);
    });
  }
});
