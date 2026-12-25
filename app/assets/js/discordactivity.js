// What a modpack may say about itself on Discord while it is played (`discord` of a server in the distribution), in one place for
// the launcher (discordwrapper.js, which ignores what is wrong) and the Publisher (which says what is wrong).
// Limits: https://docs.discord.com/developers/events/gateway-events (activity object) and /topics/rpc (types allowed over RPC).

const TYPES = {
    playing: { id: 0, details: 'Jugando' },
    listening: { id: 2, details: 'Escuchando' },
    watching: { id: 3, details: 'Viendo' },
    competing: { id: 5, details: 'Compitiendo' }
}
const TIMES = ['elapsed', 'none']
const TEXTS = { details: 'La primera línea', state: 'La segunda línea', largeImageText: 'El texto de la imagen grande', smallImageText: 'El texto de la imagen pequeña' }
const IMAGES = { largeImageKey: 'La imagen grande', smallImageKey: 'La imagen pequeña' }
const MAX_TEXT = 128, MAX_IMAGE = 256, MAX_LABEL = 32, MAX_URL = 512, MAX_BUTTONS = 2, MAX_PARTY = 9999

const text = (value) => (typeof value === 'string' ? value.trim() : '')

function httpsUrl(value, max) {
    try {
        const url = new URL(text(value))
        return url.protocol === 'https:' && url.href.length <= max ? url.href : null
    } catch { return null }
}

/**
 * Splits what was configured into what Discord admits and what it does not.
 * @returns {{ value: object, problems: string[] }} `value` only has valid fields; `problems` says, in Spanish, what was left out.
 */
function review(raw) {
    const value = {}
    const problems = []
    const source = raw && typeof raw === 'object' ? raw : {}

    if (source.type != null && source.type !== '') {
        if (Object.hasOwn(TYPES, source.type)) value.type = source.type
        else problems.push('El tipo de actividad no es ninguno de los que admite Discord.')
    }
    if (source.time != null && source.time !== '') {
        if (TIMES.includes(source.time)) value.time = source.time
        else problems.push('El tiempo solo puede mostrarse u ocultarse.')
    }
    for (const [key, name] of Object.entries(TEXTS)) {
        const entry = text(source[key])
        if (!entry) continue
        if (entry.length < 2 || entry.length > MAX_TEXT) problems.push(`${name} debe tener entre 2 y ${MAX_TEXT} letras.`)
        else value[key] = entry
    }
    for (const [key, name] of Object.entries(IMAGES)) {
        if (!text(source[key])) continue
        const url = httpsUrl(source[key], MAX_IMAGE)
        if (url) value[key] = url
        else problems.push(`${name} debe ser un enlace https:// de hasta ${MAX_IMAGE} letras.`)
    }

    const given = (entry) => entry != null && entry !== ''
    if (given(source.partySize) || given(source.partyMax)) {
        const size = Number(source.partySize), max = Number(source.partyMax)
        if (given(source.partySize) && given(source.partyMax) && Number.isInteger(size) && Number.isInteger(max) && size >= 1 && max >= size && max <= MAX_PARTY) Object.assign(value, { partySize: size, partyMax: max })
        else problems.push(`El grupo necesita los dos números enteros: cuántos hay (1 o más) y el máximo (igual o mayor, hasta ${MAX_PARTY}).`)
    }

    const buttons = (Array.isArray(source.buttons) ? source.buttons : []).filter((button) => button && (text(button.label) || text(button.url)))
    if (buttons.length > MAX_BUTTONS) problems.push(`Discord admite ${MAX_BUTTONS} botones como mucho.`)
    const good = []
    for (const button of buttons.slice(0, MAX_BUTTONS)) {
        const label = text(button.label), url = httpsUrl(button.url, MAX_URL)
        if (!label || label.length > MAX_LABEL) problems.push(`Cada botón necesita un texto de hasta ${MAX_LABEL} letras.`)
        else if (!url) problems.push(`El botón "${label}" necesita un enlace https:// de hasta ${MAX_URL} letras.`)
        else good.push({ label, url })
    }
    if (good.length) value.buttons = good
    return { value, problems }
}

module.exports = { TYPES, review }
