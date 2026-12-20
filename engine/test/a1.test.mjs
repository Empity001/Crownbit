// node --test engine/test/a1.test.mjs
// Cancel, pause, resume, install without launching, closing Minecraft and finding it again. The real engine over its pipe, with a
// local index and stand-ins for the download, Java and Minecraft (fixtures/fake-runtime.js). Everything lives in temporary folders.
import test from 'node:test'
import assert from 'node:assert/strict'
import http from 'node:http'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import childProcess from 'node:child_process'
import { createRequire } from 'node:module'
import { fileURLToPath } from 'node:url'
import { startEngine } from './harness.mjs'

const require = createRequire(import.meta.url)
const gameproc = require('../src/lib/gameproc.js')
const here = path.dirname(fileURLToPath(import.meta.url))
const ID = 'Pack-1.21.11'
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms))
const alive = gameproc.alive

let version = '1.0.0'
const web = http.createServer((_request, response) => response.end(JSON.stringify({
    version: '1.0.0',
    servers: [{
        id: ID, name: 'Pack', description: '', version, address: 'localhost:25565', minecraftVersion: '1.21.11', mainServer: true, autoconnect: false,
        javaOptions: { supported: '>=21 <22', suggestedMajor: 21, distribution: 'TEMURIN' },
        modules: [{ id: 'pack.txt', name: 'pack.txt', type: 'File', artifact: { size: 1, MD5: 'd41d8cd98f00b204e9800998ecf8427e', url: 'http://127.0.0.1/pack.txt', path: 'config/pack.txt' } }]
    }]
})))
await new Promise((resolve) => web.listen(0, '127.0.0.1', resolve))
test.after(() => web.close())

const V1 = [
    { area: 'instance', path: 'mods/old-a.jar', content: 'old mod a'.repeat(20) },
    { area: 'instance', path: 'mods/old-b.jar', content: 'old mod b'.repeat(20) },
    { area: 'instance', path: 'config/pack.txt', content: 'settings as shipped v1' },
    { area: 'common', path: 'libraries/lib-v1.jar', content: 'library one'.repeat(20) }
]
const V2 = [
    { area: 'instance', path: 'mods/new-a.jar', content: 'new mod a'.repeat(20) },
    { area: 'instance', path: 'config/new-in-v2.txt', content: 'brand new setting' },
    { area: 'instance', path: 'config/pack.txt', content: 'settings as shipped v2' },
    { area: 'common', path: 'libraries/lib-v2.jar', content: 'library two'.repeat(20) },
    { area: 'instance', path: 'mods/new-b.jar', content: 'new mod b'.repeat(20) }
]

/** A scratch world: an engine, its folders, and the knobs of the stand-in download. */
async function world() {
    version = '1.0.0'
    const scratch = fs.mkdtempSync(path.join(os.tmpdir(), 'empi-a1-spec-'))
    const files = { spec: path.join(scratch, 'spec.json'), log: path.join(scratch, 'written.log'), launched: path.join(scratch, 'launched') }
    const setSpec = (list, delayMs = 400) => fs.writeFileSync(files.spec, JSON.stringify({ files: list, delayMs, log: files.log, launched: files.launched }))
    setSpec(V1)
    const env = { EMPI_ENGINE_TEST: '1', EMPI_DISTRO_URL: `http://127.0.0.1:${web.address().port}/distribution.json`, EMPI_FAKE_RUNTIME: path.join(here, 'fixtures', 'fake-runtime.js'), EMPI_FAKE_SPEC: files.spec, EMPI_STOP_GRACE_MS: '500' }
    const w = { setSpec, files, engine: await startEngine({ label: 'a1', env }) }
    const root = w.engine.root
    w.instance = (p = '') => path.join(root, 'data', 'instances', ID, p)
    w.data = (p) => path.join(root, 'data', p)
    w.put = (file, text) => { fs.mkdirSync(path.dirname(file), { recursive: true }); fs.writeFileSync(file, text) }
    w.read = (file) => (fs.existsSync(file) ? fs.readFileSync(file, 'utf8') : null)
    w.written = () => (w.read(files.log) ?? '').split('\n').filter(Boolean)
    w.call = async (method, params) => { const reply = await w.engine.call(method, params); assert.ok(reply.ok, `${method}: ${JSON.stringify(reply.error)}`); return reply.result }
    w.event = async (name, ms = 20000) => { const hit = await w.engine.waitFor((e) => e.event === name, ms); assert.ok(hit, `no ${name}\n${w.engine.output().slice(-2000)}`); return hit.data }
    w.forget = () => { w.engine.events.length = 0 }
    w.until = async (condition, what) => { for (let i = 0; i < 200; i++) { if (condition()) return; await sleep(50) } assert.fail(`never happened: ${what}\n${w.engine.output().slice(-2000)}`) }
    w.restart = async () => { await Promise.race([w.engine.call('engine.shutdown'), sleep(1500)]); for (let i = 0; i < 50 && alive(w.engine.pid); i++) await sleep(100); await w.engine.stop({ keep: true }); w.engine = await startEngine({ label: 'a1', env, root }); await w.call('distro.load') }
    w.close = async () => {
        const status = await w.engine.call('game.status')
        if (status.result?.pid) { try { process.kill(status.result.pid) } catch { /* gone */ } }
        await w.engine.stop()
        fs.rmSync(scratch, { recursive: true, force: true })
    }
    await w.call('distro.load')
    return w
}

const noFailure = (w) => assert.equal(w.engine.events.find((e) => e.event === 'game.failure'), undefined)

test('install downloads and never launches', async (t) => {
    const w = await world(); t.after(w.close)
    w.setSpec(V1, 20)
    assert.equal((await w.call('game.start')).mode, 'install')
    await w.event('game.done')
    assert.equal(w.read(w.instance('mods/old-a.jar')), V1[0].content)
    assert.equal(w.read(w.files.launched), null)
    const status = await w.call('pack.status')
    assert.equal(status.installed, true)
    assert.equal((await w.call('game.start', { mode: 'install' })).reason, 'installed')
})

test('cancelling an install deletes only what it put', async (t) => {
    const w = await world(); t.after(w.close)
    w.put(w.instance('saves/world/level.dat'), 'my world')
    w.put(w.instance('screenshots/a.png'), 'my screenshot')
    w.put(w.data('instances/Other-1.0/saves/w/level.dat'), 'other world')
    w.put(w.data('common/assets/already-here'), 'already here')
    await w.call('game.start')
    await w.until(() => w.written().length >= 1 && fs.existsSync(w.instance('mods/old-b.jar')), 'second file half written')
    assert.equal((await w.call('game.cancel')).cancelled, true)
    await w.event('game.cancelled')
    await sleep(1200)
    assert.equal(fs.existsSync(w.instance('mods')), false)
    assert.equal(fs.existsSync(w.instance('config')), false)
    assert.equal(fs.existsSync(w.data('common/libraries/lib-v1.jar')), false)
    assert.equal(fs.existsSync(w.instance('.crownbit')), false)
    assert.equal(w.read(w.instance('saves/world/level.dat')), 'my world')
    assert.equal(w.read(w.instance('screenshots/a.png')), 'my screenshot')
    assert.equal(w.read(w.data('instances/Other-1.0/saves/w/level.dat')), 'other world')
    assert.equal(w.read(w.data('common/assets/already-here')), 'already here')
    assert.equal(w.read(w.files.launched), null)
    assert.equal((await w.call('pack.status')).installed, false)
    assert.equal((await w.call('game.status')).phase, 'idle')
    noFailure(w)
})

test('pause keeps what was downloaded and resume fetches only the rest', async (t) => {
    const w = await world(); t.after(w.close)
    await w.call('game.start')
    await w.until(() => w.written().length >= 2, 'two files')
    assert.equal((await w.call('game.pause')).paused, true)
    assert.equal((await w.event('game.paused')).installing, true)
    const before = w.written().length
    await sleep(1200)
    assert.equal(w.written().length, before, 'nothing is written while paused')
    const status = await w.call('pack.status')
    assert.deepEqual([status.paused, status.installed], [true, false])
    assert.equal((await w.call('game.status')).paused[0].serverId, ID)
    w.forget()
    w.setSpec(V1, 20)
    await w.call('game.resume')
    await w.event('game.done')
    assert.equal(w.written().filter((f) => f === 'mods/old-a.jar').length, 1)
    assert.equal(w.read(w.instance('mods/old-b.jar')), V1[1].content)
    assert.equal((await w.call('pack.status')).installed, true)
    assert.equal(w.read(w.files.launched), null)
    assert.equal(fs.existsSync(w.instance('.crownbit/pendiente.json')), false)
})

async function installedThenUpdated(w) {
    w.setSpec(V1, 20)
    await w.call('game.start')
    await w.event('game.done')
    w.forget()
    w.put(w.instance('config/pack.txt'), 'settings the player edited')
    w.put(w.instance('options.txt'), 'fov:90')
    w.put(w.instance('saves/world/level.dat'), 'my world')
    version = '2.0.0'
    w.setSpec(V2)
    await w.call('distro.load', { refresh: true })
}
async function assertOldVersionIntact(w) {
    assert.equal(w.read(w.instance('mods/old-a.jar')), V1[0].content)
    assert.equal(w.read(w.instance('mods/old-b.jar')), V1[1].content)
    for (const gone of ['mods/new-a.jar', 'mods/new-b.jar', 'config/new-in-v2.txt']) assert.equal(fs.existsSync(w.instance(gone)), false, gone)
    assert.equal(fs.existsSync(w.data('common/libraries/lib-v2.jar')), false)
    assert.equal(w.read(w.data('common/libraries/lib-v1.jar')), V1[3].content)
    assert.equal(w.read(w.instance('config/pack.txt')), 'settings the player edited')
    assert.equal(w.read(w.instance('options.txt')), 'fov:90')
    assert.equal(w.read(w.instance('saves/world/level.dat')), 'my world')
    const status = await w.call('pack.status')
    assert.deepEqual([status.installed, status.installedVersion, status.needsUpdate, status.modified], [true, '1.0.0', true, false])
    assert.equal(w.read(w.files.launched), null)
}

test('cancelling an update leaves the old version whole', async (t) => {
    const w = await world(); t.after(w.close)
    await installedThenUpdated(w)
    await w.call('game.start')
    await w.until(() => w.written().includes('config/pack.txt'), 'new mods and settings written')
    await w.call('game.cancel')
    await w.event('game.cancelled')
    await assertOldVersionIntact(w)
    noFailure(w)
})

test('a paused update can be resumed after restarting, or cancelled', async (t) => {
    const w = await world(); t.after(w.close)
    await installedThenUpdated(w)
    await w.call('game.start')
    await w.until(() => w.written().includes('mods/new-a.jar'), 'first new mod')
    await w.call('game.pause')
    await w.restart()
    w.setSpec(V2, 20)
    await w.call('game.start')   // the button: it resumes
    await w.event('game.done')
    assert.equal(w.written().filter((f) => f === 'mods/new-a.jar').length, 1)
    assert.equal(fs.existsSync(w.instance('mods/old-a.jar')), false)
    assert.equal(w.read(w.instance('mods/new-b.jar')), V2[4].content)
    assert.equal(w.read(w.instance('config/pack.txt')), 'settings the player edited')
    assert.equal((await w.call('pack.status')).installedVersion, '2.0.0')
})

test('closing the engine mid download pauses it; killing it can still be undone', async (t) => {
    const w = await world(); t.after(w.close)
    await installedThenUpdated(w)
    await w.call('game.start')
    await w.until(() => w.written().includes('mods/new-a.jar'), 'first new mod')
    await w.call('engine.shutdown')
    const count = w.written().length
    await sleep(1500)
    assert.equal(w.written().length, count, 'the download did not carry on')
    await w.restart()
    assert.equal((await w.call('game.status')).paused.length, 1)
    fs.rmSync(w.files.log, { force: true })
    await w.call('game.resume')
    await w.until(() => w.written().length >= 1, 'writing again')
    childProcess.execFileSync('taskkill', ['/PID', String(w.engine.pid), '/T', '/F'], { stdio: 'ignore' })
    await w.restart()
    assert.equal((await w.call('game.cancel', { serverId: ID })).cancelled, true)
    await assertOldVersionIntact(w)
})

async function readyToPlay(w) {
    w.setSpec(V1, 20)
    await w.call('game.start')
    await w.event('game.done')
    w.forget()
    await w.call('offline.set', { name: 'Tester' })
    await w.call('config.server.set', { serverId: ID, key: 'javaExecutable', value: process.execPath })
}

test('cancelling the download before Play never opens the game; only one start at a time', async (t) => {
    const w = await world(); t.after(w.close)
    await readyToPlay(w)
    // same modpack, but two shared files are missing: Play downloads them first
    const extra = [{ area: 'common', path: 'libraries/extra-a.jar', content: 'extra a'.repeat(20) }, { area: 'common', path: 'libraries/extra-b.jar', content: 'extra b'.repeat(20) }]
    w.setSpec([...V1, ...extra], 700)
    const replies = await Promise.all([w.engine.call('game.start', { mode: 'play' }), w.engine.call('game.start', { mode: 'play' })])
    assert.deepEqual(replies.map((r) => r.ok).sort(), [false, true], JSON.stringify(replies))
    assert.equal(replies.find((r) => r.ok).result.started, true)
    await w.until(() => fs.existsSync(w.data('common/libraries/extra-b.jar')), 'downloading')
    await w.call('game.stop')   // what today's Cancel button sends
    await w.event('game.cancelled')
    await sleep(1500)
    for (const file of extra) assert.equal(fs.existsSync(w.data(`common/${file.path}`)), false, file.path)
    assert.equal(w.read(w.instance('mods/old-a.jar')), V1[0].content)
    assert.equal(w.read(w.files.launched), null)
    assert.equal((await w.call('pack.status')).action, 'play')
    noFailure(w)
})

test('a game left running by an earlier session is found, not opened twice, and can be closed', async (t) => {
    const w = await world(); t.after(w.close)
    await readyToPlay(w)
    await w.call('game.start', { mode: 'play' })
    await w.until(() => w.read(w.files.launched) === 'x', 'launched')
    const pid = (await w.call('game.status')).pid
    await w.restart()
    const status = await w.call('game.status')
    assert.deepEqual([status.phase, status.pid], ['running', pid])
    const again = await w.engine.call('game.start', { mode: 'play' })
    assert.equal(again.error?.code, 'running')
    // the stand-in ignores the polite request: nothing is forced until the player says so
    assert.deepEqual(await w.call('game.stop'), { stopped: false, unresponsive: true })
    assert.equal(alive(pid), true)
    assert.equal((await w.call('game.status')).phase, 'running')
    assert.equal((await w.call('game.stop', { force: true })).stopped, true)
    assert.equal(alive(pid), false)
    assert.equal((await w.call('game.status')).phase, 'idle')
    assert.equal(w.read(w.files.launched), 'x')
})

test('closing Minecraft asks and never forces on its own', async () => {
    const calls = []
    const exec = async (_f, args) => { calls.push(args.join(' ')); if (args.includes('/F')) up = false }
    let up = false
    const polite = await gameproc.terminate({ pid: 7 }, { platform: 'win32', exec, isAlive: () => up })
    assert.deepEqual([polite, calls], [{ gone: true, forced: false }, ['/PID 7']])
    calls.length = 0
    up = true
    const stuck = await gameproc.terminate({ pid: 7 }, { platform: 'win32', gracefulMs: 200, retryMs: 50, exec, isAlive: () => up })
    assert.deepEqual([stuck, calls], [{ gone: false, forced: false }, ['/PID 7']])
    // no window to ask: it keeps asking, and still does not force
    calls.length = 0
    const windowless = await gameproc.terminate({ pid: 7 }, { platform: 'win32', gracefulMs: 200, retryMs: 50, isAlive: () => true, exec: async (_f, args) => { calls.push(args.join(' ')); throw new Error('no window') } })
    assert.equal(windowless.gone, false)
    assert.ok(calls.length > 1 && calls.every((c) => c === '/PID 7'), calls.join(' | '))
    // only the player's choice forces
    calls.length = 0
    const forced = await gameproc.terminate({ pid: 7 }, { platform: 'win32', force: true, exec, isAlive: () => up })
    assert.deepEqual([forced, calls], [{ gone: true, forced: true }, ['/PID 7 /T /F']])
})

test('a recorded process is only recognised if it is the same one', async (t) => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'empi-a1-record-'))
    t.after(() => fs.rmSync(dir, { recursive: true, force: true }))
    const record = { pid: process.pid, exe: 'javaw.exe', serverId: ID, recordedAt: 1000000 }
    const look = async (info) => { gameproc.remember(dir, record); return gameproc.recall(dir, { query: async () => info }) }
    assert.equal((await look({ name: 'javaw', startedAt: 1000500 }))?.pid, process.pid)
    assert.equal(await look({ name: 'chrome', startedAt: 1000500 }), null)
    assert.equal(await look({ name: 'javaw', startedAt: 9000000 }), null)
    const real = await gameproc.describe(process.pid)
    assert.equal(real.name.toLowerCase(), 'node')
    assert.ok(Math.abs(real.startedAt - (Date.now() - process.uptime() * 1000)) < 5000)
})
