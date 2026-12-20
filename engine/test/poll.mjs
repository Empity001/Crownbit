// node engine/test/poll.mjs
// distro.poll against a local server with distribution.json, avisos.json and huellas.json (scratch folders only).
import http from 'node:http'
import { createRequire } from 'node:module'
import { startEngine, check } from './harness.mjs'

const require = createRequire(import.meta.url)
const { huellas } = require('../src/lib/huellas.js')

const pack = (id, extra = {}) => ({ id, name: id, description: '', version: '1.0.0', address: 'localhost:25565', minecraftVersion: '1.20.1', modules: [], ...extra })
let dist = { version: '1.0.0', servers: [pack('A')] }
let avisos = { version: 1, generatedAt: '2026-01-01T00:00:00Z', launcher: {}, notices: [], modpacks: {} }
let marks = null            // huellas.json; null = it does not exist
let delay = 0
const publish = () => { marks = huellas(dist, avisos) }

const web = http.createServer((req, res) => {
    const name = req.url.split('?')[0].slice(1)
    const body = name === 'distribution.json' ? dist : name === 'avisos.json' ? avisos : name === 'huellas.json' ? marks : null
    if (!body) { res.writeHead(404); return res.end() }
    setTimeout(() => { res.writeHead(200, { 'content-type': 'application/json' }); res.end(JSON.stringify(body)) }, name === 'distribution.json' ? delay : 0)
})
await new Promise((r) => web.listen(0, '127.0.0.1', r))
const base = `http://127.0.0.1:${web.address().port}`
const engine = await startEngine({ label: 'poll', env: { EMPI_ENGINE_TEST: '1', EMPI_DISTRO_URL: `${base}/distribution.json`, EMPI_HUELLAS_URL: `${base}/huellas.json`, EMPI_NOTICES_URL: `${base}/avisos.json` } })
const poll = async () => (await engine.call('distro.poll')).result
const names = async () => (await engine.call('distro.load')).result.servers.map((s) => s.name).join()
const refreshed = () => engine.events.filter((e) => e.event === 'distro.refreshed').length
const same = (name, got, want) => check(name, Object.entries(want).every(([k, v]) => JSON.stringify(got?.[k]) === JSON.stringify(v)), JSON.stringify(got))

try {
    await engine.call('distro.load')
    same('without huellas.json it says so and nothing changes', await poll(), { cambio: false, soportado: false })
    publish()
    same('the first look at what is already loaded is no change', await poll(), { cambio: false, soportado: true })
    same('the same id is no change', await poll(), { cambio: false })

    dist = { version: '1.0.0', servers: [pack('A', { name: 'Renombrado' }), pack('B')] }
    publish()
    same('a rename and a new modpack reload', await poll(), { cambio: true, nuevos: ['B'], quitados: [], cambiados: ['A'] })
    check('the index in memory is the new one and the app was told', (await names()) === 'Renombrado,B' && refreshed() === 1)

    avisos = { ...avisos, modpacks: { B: { maintenance: { active: true, message: 'x' } } } }
    publish()
    same('maintenance marks only that modpack', await poll(), { cambio: true, cambiados: ['B'], nuevos: [] })

    const next = { version: '1.0.0', servers: [pack('B')] }
    marks = huellas(next, avisos)      // huellas.json ahead of distribution.json (the cache of Pages)
    same('files that do not add up are not kept', await poll(), { cambio: false, atrasado: true })
    check('and the index is the same as before', (await names()) === 'Renombrado,B')
    dist = next
    same('once they add up it reloads', await poll(), { cambio: true, quitados: ['A'], cambiados: [] })

    dist = { version: '1.0.0', servers: [pack('B', { version: '2.0.0' })] }
    publish()
    delay = 2500
    await engine.call('game.start', { mode: 'play' })
    same('nothing is replaced while a launch or download is going on', await poll(), { cambio: false, ocupado: true })
    delay = 0
} finally {
    await engine.stop()
    web.closeAllConnections()
    web.close()
}
