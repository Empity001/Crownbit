/**
 * The list of modpacks ("versions" in the UI) and what each one looks like.
 * Reads the same distribution.json the classic launcher reads, through helios-core's DistributionAPI.
 */
const fs = require('fs')
const path = require('path')
const { ensureCore } = require('./core')
const { EngineError } = require('../ipc/server')
const { onDistroLoaded } = require('../lib/distrosync')
const profilesLib = require('../lib/profiles')
const { huellas } = require('../lib/huellas')

const VISUALS = {
    banner: ['banner.png', 'banner.gif', 'banner.apng', 'banner.webp', 'banner.jpg', 'banner.jpeg', 'banner.avif', 'logo.png', 'logo.gif', 'logo.apng', 'logo.webp'],
    background: ['background.png', 'background.gif', 'background.apng', 'background.webp', 'background.jpg', 'background.jpeg', 'background.avif'],
    bannerPreview: ['banner-preview.webp', 'banner-preview.png', 'banner-preview.jpg', 'logo-preview.webp', 'logo-preview.png', 'logo-preview.jpg'],
    backgroundPreview: ['background-preview.webp', 'background-preview.png', 'background-preview.jpg'],
    theme: ['theme.json', 'launcher-theme.json']
}

function flatten(modules, acc = []) {
    for (const module of modules || []) {
        acc.push(module)
        if (module.subModules && module.subModules.length) flatten(module.subModules, acc)
    }
    return acc
}
const relPath = (module) => String((module.rawModule || module).artifact?.path || (module.rawModule || module).id || '').replaceAll('\\', '/').toLowerCase()

function findModule(server, names) {
    const wanted = names.map((n) => n.toLowerCase())
    return flatten(server.modules).find((m) => { const p = relPath(m); return wanted.some((n) => p === n || p.endsWith('/' + n)) }) || null
}

const MOD_TYPES = new Set(['ForgeMod', 'FabricMod', 'LiteMod'])

/** How many mods the modpack brings and which loader runs them (what the interface's styles show as facts; nothing is downloaded for it). */
function describeContents(server) {
    const all = flatten(server.modules).map((m) => m.rawModule || m)
    const mods = all.filter((m) => MOD_TYPES.has(m.type)).length
    const base = all.find((m) => m.type === 'Fabric' || m.type === 'Forge' || m.type === 'ForgeHosted')
    const loader = !base ? 'Vanilla' : base.type === 'Fabric' ? 'Fabric' : /neoforge/i.test(String(base.id || '')) ? 'NeoForge' : 'Forge'
    return { mods, loader }
}

function isWhitelisted(raw) {
    return [raw.whitelist, raw.meta?.whitelist, raw.metadata?.whitelist, raw.serverMeta?.whitelist].some((v) => v === true || String(v).toLowerCase() === 'true')
}

function describeVisual(ConfigManager, server, module) {
    if (!module) return null
    const raw = module.rawModule || module
    const artifact = raw.artifact || {}
    let local = null
    if (artifact.path) {
        const candidate = path.resolve(ConfigManager.getInstanceDirectory(), server.rawServer.id, ...String(artifact.path).replaceAll('\\', '/').split('/'))
        // una copia vieja en disco (mismo nombre, otro tamaño) no vale: se usa la publicada
        try { if (!artifact.size || fs.statSync(candidate).size === artifact.size) local = candidate } catch { /* not downloaded */ }
    }
    return { path: artifact.path || null, url: artifact.url || null, local, size: artifact.size || null, md5: artifact.MD5 || artifact.sha1 || null }
}

/** `everyRaw`: the raw servers of the whole index, for what depends on the others (profiles). */
function describeServer(ConfigManager, server, everyRaw = []) {
    const raw = server.rawServer
    const visuals = {}
    for (const [kind, names] of Object.entries(VISUALS)) visuals[kind] = describeVisual(ConfigManager, server, findModule(server, names))
    return {
        id: raw.id, name: raw.name, description: raw.description || '', icon: raw.icon || null,
        minecraftVersion: raw.minecraftVersion, version: raw.version,
        whitelist: isWhitelisted(raw), address: raw.address || null,
        accent: raw.accent || raw.theme?.accent || raw.theme?.color || null,
        javaOptions: raw.javaOptions || null,
        discord: raw.discord || null,
        // it lists other modpacks as its profiles / it is one of another modpack's profiles (the interface shows it inside that one)
        profiles: profilesLib.describe(raw, everyRaw),
        profileOf: profilesLib.hostOf(raw, everyRaw),
        ...describeContents(server),
        visuals
    }
}

function describeDistribution(ConfigManager, distro) {
    return {
        selectedServer: ConfigManager.getSelectedServer(),
        servers: distro.servers.map((s, _index, all) => describeServer(ConfigManager, s, all.map((other) => other.rawServer)))
    }
}

/** Same trick as the classic launcher: a throwaway query parameter forces the remote index past any HTTP cache. */
async function refreshWithoutCache(DistroAPI) {
    const original = DistroAPI['remoteUrl']
    if (typeof original !== 'string' || original.length === 0) return DistroAPI.refreshDistributionOrFallback()
    const clean = original.replace(/([?&])_empiRefresh=\d+(&?)/, (_m, prefix, suffix) => (suffix ? prefix : ''))
    DistroAPI['remoteUrl'] = `${clean}${clean.includes('?') ? '&' : '?'}_empiRefresh=${Date.now()}`
    try { return await DistroAPI.refreshDistributionOrFallback() } finally { DistroAPI['remoteUrl'] = clean }
}

/** A published JSON file, past any cache. null when it does not exist (404); anything else that goes wrong throws. */
async function fetchPublished(address, timeout) {
    const response = await fetch(`${address}${address.includes('?') ? '&' : '?'}_empi=${Date.now()}`, { headers: { 'User-Agent': 'EmpiLauncher' }, cache: 'no-store', signal: AbortSignal.timeout(timeout) })
    if (response.status === 404) return null
    if (!response.ok) throw new Error(`HTTP ${response.status}`)
    return response.json()
}

/** Where the index, huellas.json and avisos.json are published (the last two sit next to the first). */
function publishedUrls({ DistroAPI, REMOTE_DISTRO_URL }) {
    const testing = process.env.EMPI_ENGINE_TEST === '1'
    const index = String(DistroAPI['remoteUrl'] || REMOTE_DISTRO_URL).replace(/\?.*$/, '')
    const sibling = (name) => index.replace(/[^/]*$/, name)
    return {
        index,
        huellas: (testing && process.env.EMPI_HUELLAS_URL) || sibling('huellas.json'),
        avisos: (testing && process.env.EMPI_NOTICES_URL) || sibling('avisos.json')
    }
}

// an install, a download or a launch is reading the index: it is not replaced under its feet (a running game is fine)
const isBusy = (game) => !!game && (!['idle', 'running'].includes(game.phase) || !!(game.op && !game.op.closing))

/**
 * One look at huellas.json. The index in memory is only replaced when what was downloaded adds up to the published fingerprints
 * (the cache of GitHub Pages can serve a new huellas.json next to an old distribution.json); otherwise nothing is kept and the
 * next call tries again.
 */
async function poll(state) {
    const core = ensureCore(state)
    const { ConfigManager, DistroAPI } = core
    const urls = publishedUrls(core)
    const no = (extra = {}) => ({ cambio: false, soportado: true, ...extra })
    try {
        const published = await fetchPublished(urls.huellas, 7000)
        if (published === null) return no({ soportado: false })
        if (published.v !== 1 || typeof published.id !== 'string') return no({ atrasado: true })
        if (published.id === state.huellaId) return no()
        if (isBusy(state.game)) return no({ ocupado: true })

        const current = await DistroAPI.getDistribution()
        const avisos = await fetchPublished(urls.avisos, 7000)
        // the first time, what is compared against is what this launcher already has loaded
        const before = state.huellaPacks ? null : huellas(DistroAPI['rawDistribution'], avisos)
        const known = state.huellaPacks || before.packs
        if (before && before.id === published.id) {
            state.huellaId = before.id
            state.huellaPacks = before.packs
            return no()
        }

        const raw = await fetchPublished(urls.index, 30000)
        if (!raw || !Array.isArray(raw.servers) || raw.servers.length === 0) return no({ atrasado: true })
        const local = huellas(raw, avisos)
        if (local.id !== published.id) return no({ atrasado: true })
        if (isBusy(state.game)) return no({ ocupado: true })

        // built first: an index helios-core cannot read throws here and leaves the current one in place
        const next = new current.constructor(structuredClone(raw), DistroAPI['commonDir'], DistroAPI['instanceDir'])
        DistroAPI['rawDistribution'] = next.rawDistribution
        DistroAPI['distribution'] = next
        await DistroAPI['writeDistributionToDisk'](raw)
        onDistroLoaded(ConfigManager, next)
        state.distroSynced = true
        if (state.ipc) state.ipc.broadcast('distro.refreshed', describeDistribution(ConfigManager, next))
        state.huellaId = local.id
        state.huellaPacks = local.packs
        const ids = Object.keys(local.packs)
        return {
            cambio: true, soportado: true, id: local.id,
            nuevos: ids.filter((id) => !(id in known)),
            quitados: Object.keys(known).filter((id) => !(id in local.packs)),
            cambiados: ids.filter((id) => id in known && known[id] !== local.packs[id])
        }
    } catch (err) {
        state.log.debug('The fingerprints could not be checked.', err)
        return no({ sinRed: true })
    }
}

function register(handlers, state) {
    // every 30 s from the app; a call that arrives while one is still running gets that one's answer
    let polling = null
    handlers.set('distro.poll', async () => (polling ??= poll(state).finally(() => { polling = null })))

    handlers.set('distro.load', async ({ refresh = false } = {}) => {
        const { ConfigManager, DistroAPI } = ensureCore(state)
        const t0 = Date.now()
        const distro = refresh ? await refreshWithoutCache(DistroAPI) : await DistroAPI.getDistribution()
        if (!distro) throw new EngineError('no_distribution', 'the distribution index could not be loaded')
        onDistroLoaded(ConfigManager, distro)
        state.distroSynced = true
        return { tookMs: Date.now() - t0, ...describeDistribution(ConfigManager, distro) }
    })

    handlers.set('distro.select', async ({ id }) => {
        const { ConfigManager, DistroAPI } = ensureCore(state)
        const distro = await DistroAPI.getDistribution()
        if (!distro.getServerById(id)) throw new EngineError('no_server', `no such modpack: ${id}`)
        ConfigManager.setSelectedServer(id)
        ConfigManager.save()
        return { selectedServer: id }
    })

    /** The launcher theme (accent colour). Remote first with a short timeout, then the local copy, like the classic launcher. */
    handlers.set('distro.theme', async ({ id }) => {
        const { ConfigManager, DistroAPI } = ensureCore(state)
        const distro = await DistroAPI.getDistribution()
        const server = distro.getServerById(id)
        if (!server) throw new EngineError('no_server', `no such modpack: ${id}`)
        const module = findModule(server, VISUALS.theme)
        const visual = describeVisual(ConfigManager, server, module)
        if (visual && visual.url) {
            try {
                const url = new URL(visual.url)
                url.searchParams.set('empiVersion', server.rawServer.version || '0')
                url.searchParams.set('empiHash', visual.md5 || visual.size || 'theme')
                const response = await fetch(url, { cache: 'no-store', signal: AbortSignal.timeout(1800) })
                if (response.ok) return { source: 'remote', theme: await response.json() }
            } catch { /* fall through to the local copy */ }
        }
        if (visual && visual.local) {
            try { return { source: 'local', theme: JSON.parse(fs.readFileSync(visual.local, 'utf8')) } } catch { /* unreadable */ }
        }
        return { source: 'none', theme: null }
    })
}

module.exports = { register, flatten, describeDistribution, describeServer, refreshWithoutCache, isWhitelisted }
