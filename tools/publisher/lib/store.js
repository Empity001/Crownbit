/**
 * The private files the author cannot rebuild (notices, whitelist). A file that cannot be read is never treated as empty (the next save
 * would wipe everything): it is an error, with a copy put aside. Writing goes through a temporary file and keeps the previous one as .bak.
 */
const fs = require('fs')
const path = require('path')

/** `valid` says whether what was read has the expected shape. Returns `empty` only when the file does not exist yet. */
function read(file, empty, valid) {
    let text
    try { text = fs.readFileSync(file, 'utf8') } catch (err) {
        if (err.code === 'ENOENT') return empty
        throw new Error(`No pude leer ${file} (${err.code}). No se cambió nada: cierra lo que lo esté usando e inténtalo de nuevo.`)
    }
    try {
        const data = JSON.parse(text.replace(/^\uFEFF/, ''))
        if (data && valid(data)) return data
    } catch { /* told below */ }
    fs.copyFileSync(file, `${file}.roto`)
    throw new Error(`${path.basename(file)} está dañado y no se cambió nada. Está en ${path.dirname(file)}: hay una copia en ${path.basename(file)}.roto y la versión anterior, si existe, en ${path.basename(file)}.bak.`)
}

function write(file, data) {
    fs.mkdirSync(path.dirname(file), { recursive: true })
    fs.writeFileSync(`${file}.tmp`, JSON.stringify(data, null, 2))
    if (fs.existsSync(file)) fs.copyFileSync(file, `${file}.bak`)
    fs.renameSync(`${file}.tmp`, file)
}

module.exports = { read, write }
