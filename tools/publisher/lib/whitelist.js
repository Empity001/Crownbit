/**
 * The whitelist of each modpack. Names and account ids are kept only on this PC (the private folder of the notices drafts, outside every
 * repository); avisos.json carries one hash per account, never the name or the id (see lib/notices.js).
 */
const fs = require('fs')
const path = require('path')
const crypto = require('crypto')
const config = require('./config')
const nebula = require('./nebula')
const store = require('./store')

const { compactUuid } = require('../../../engine/src/lib/notices.js')

const FOLDER = path.join(config.HOME, '.empilauncher-publisher-avisos')
const FILE = path.join(FOLDER, 'whitelist.json')
const MAX_NAMES = 200

/** A player's Minecraft name to the id the launcher recognises. Asked to Mojang, only when the author types a name. */
async function lookupUuid(name) {
    const clean = String(name || '').trim()
    if (!/^[A-Za-z0-9_]{3,16}$/.test(clean)) throw new Error('Un nombre de Minecraft tiene de 3 a 16 letras, números o guion bajo.')
    const response = await fetch(`https://api.mojang.com/users/profiles/minecraft/${encodeURIComponent(clean)}`, { signal: AbortSignal.timeout(8000) })
    if (response.status === 204 || response.status === 404) throw new Error(`No existe ninguna cuenta de Minecraft que se llame ${clean}.`)
    if (!response.ok) throw new Error(`Mojang no contestó (${response.status}). Inténtalo de nuevo.`)
    const data = await response.json()
    return { name: data.name, uuid: compactUuid(data.id) }
}

/** { packId: [{ name, uuid, addedAt }] }. A missing file is an empty list; a broken one is an error (lib/store.js). */
const read = () => store.read(FILE, { packs: {} }, (data) => data.packs && typeof data.packs === 'object').packs
const write = (packs) => store.write(FILE, { version: 1, packs })

const list = (packId) => (read()[packId] || []).map(({ name, uuid }) => ({ name, uuid })).sort((a, b) => a.name.localeCompare(b.name, 'es', { sensitivity: 'base' }))

/** What the tab shows: the names, and whether the modpack has the whitelist turned on. */
const view = (current, packId) => ({ names: list(packId), whitelistOn: nebula.getPack(current, packId).whitelist === true })

async function add(packId, name) {
    if (!nebula.listPacks(config.load()).some((p) => p.id === packId)) throw new Error(`No existe el modpack "${packId}".`)
    const found = await module.exports.lookupUuid(name)
    // read after asking Mojang: two names added at once must not overwrite each other
    const packs = read()
    const entries = packs[packId] || []
    if (entries.some((e) => e.uuid === found.uuid)) throw new Error(`${found.name} ya está en la lista.`)
    if (entries.length >= MAX_NAMES) throw new Error(`La lista ya tiene ${MAX_NAMES} nombres. Quita alguno para agregar otro.`)
    packs[packId] = [...entries, { name: found.name, uuid: found.uuid, addedAt: new Date().toISOString() }]
    write(packs)
    return list(packId)
}

function remove(packId, uuid) {
    const packs = read()
    const id = compactUuid(uuid)
    const entries = packs[packId] || []
    const left = entries.filter((e) => e.uuid !== id)
    if (left.length === entries.length) throw new Error('Ese jugador ya no está en la lista.')
    if (left.length) packs[packId] = left
    else delete packs[packId]
    write(packs)
    return list(packId)
}

/** Crownbit 4.0.0 computes exactly this for the player who is signed in. The modpack id inside keeps the hashes different per modpack. */
const hashOf = (packId, uuid) => crypto.createHash('sha256').update(`crownbit-whitelist:v1:${packId}:${compactUuid(uuid)}`, 'utf8').digest('hex')
/** Sorted, so the order in which players were added is not published. */
const hashesFor = (packId, entries) => entries.map((e) => hashOf(packId, e.uuid)).sort()

module.exports = { lookupUuid, read, list, view, add, remove, hashOf, hashesFor }
