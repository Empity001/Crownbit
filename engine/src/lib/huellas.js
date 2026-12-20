/**
 * Huellas de los modpacks: lo que el launcher compara cada 30 s para saber si algo cambió (huellas.json en Crownpacks).
 * El Publisher las escribe y el motor las recalcula con este mismo módulo, así que ambos deben ver exactamente lo mismo.
 *
 *   mid  huella de un modpack: su entrada de distribution.json (las imágenes entran por MD5 y tamaño) y sus ajustes de avisos.json
 *   id   huella general: los mid en su orden y el resto de avisos.json (sin generatedAt, que cambia sin que cambie nada)
 */
const crypto = require('crypto')

/** JSON sin espacios y con las claves ordenadas; los arreglos conservan su orden. */
function canon(x) {
    if (Array.isArray(x)) return `[${x.map((v) => (v === undefined ? 'null' : canon(v))).join(',')}]`
    if (x && typeof x === 'object') return `{${Object.keys(x).filter((k) => x[k] !== undefined).sort().map((k) => `${JSON.stringify(k)}:${canon(x[k])}`).join(',')}}`
    return JSON.stringify(x) ?? 'null'
}

const h = (x) => crypto.createHash('sha256').update(canon(x)).digest('hex').slice(0, 16)

// mainServer no cuenta: helios-core lo reescribe en memoria al cargar el índice
const mid = (server, avisos) => h({ s: { ...server, mainServer: undefined }, a: avisos?.modpacks?.[server.id] ?? null })

function huellas(distribution, avisos) {
    const list = (distribution?.servers || []).map((s) => [s.id, mid(s, avisos)])
    let g = null
    if (avisos) g = { ...avisos, generatedAt: undefined, modpacks: undefined }
    return { v: 1, id: h({ p: list, g }), packs: Object.fromEntries(list) }
}

module.exports = { canon, h, mid, huellas }
