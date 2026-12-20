// node --test tools/publisher/test/*.test.js
// huellas.json: what running launchers compare to know whether to reload. Same content, same fingerprint; any visible change, another one.
const test = require('node:test')
const assert = require('node:assert')
const fs = require('fs')
const os = require('os')
const path = require('path')
const { execFileSync } = require('child_process')
const { Readable } = require('stream')

const home = fs.mkdtempSync(path.join(os.tmpdir(), 'publisher-huellas-'))
process.env.EMPI_PUBLISHER_HOME = home   // before anything loads lib/config.js
const { huellas } = require('../../../engine/src/lib/huellas')
const nebula = require('../lib/nebula')
const largeAssets = require('../lib/largeAssets')
const packs = require('../lib/packs')
const notices = require('../lib/notices')

test.after(() => fs.rmSync(home, { recursive: true, force: true }))

const server = (id, extra = {}) => ({ id, name: id, version: '1.0.0', mainServer: false, modules: [{ id: 'banner', type: 'File', artifact: { path: 'banner.png', size: 4, MD5: 'aa', url: 'https://x/banner.png' } }], ...extra })
const dist = (...servers) => ({ version: '1.0.0', servers })
const avisos = (extra = {}) => ({ version: 1, generatedAt: '2026-01-01T00:00:00Z', launcher: {}, notices: [], modpacks: {}, ...extra })

test('same content gives the same fingerprints, whatever the key order, generatedAt or the mainServer flag', () => {
    const base = huellas(dist(server('A'), server('B')), avisos())
    const reordered = Object.fromEntries(Object.entries(server('A', { mainServer: true })).reverse())
    assert.deepStrictEqual(huellas(dist(reordered, server('B')), avisos({ generatedAt: '2030-01-01T00:00:00Z' })), base)
    assert.match(base.id, /^[0-9a-f]{16}$/)
})

test('a change of name, maintenance or banner changes only that modpack and the id', () => {
    const base = huellas(dist(server('A'), server('B')), avisos())
    const banner = server('A')
    banner.modules[0].artifact.MD5 = 'bb'
    for (const changed of [
        huellas(dist(server('A', { name: 'Otro' }), server('B')), avisos()),
        huellas(dist(banner, server('B')), avisos()),
        huellas(dist(server('A'), server('B')), avisos({ modpacks: { A: { maintenance: { active: true } } } }))
    ]) {
        assert.notStrictEqual(changed.id, base.id)
        assert.notStrictEqual(changed.packs.A, base.packs.A)
        assert.strictEqual(changed.packs.B, base.packs.B)
    }
    assert.notStrictEqual(huellas(dist(server('B'), server('A')), avisos()).id, base.id, 'the order counts')
    assert.notStrictEqual(huellas(dist(server('A'), server('B')), avisos({ notices: [{ id: 'n' }] })).id, base.id, 'a notice counts')
})

test('a new icon image under the same address changes the icon URL, and so the MID', () => {
    const repo = fs.mkdtempSync(path.join(home, 'icon-'))
    fs.mkdirSync(path.join(repo, 'servers', 'A-1.0.0'), { recursive: true })
    const icon = path.join(repo, 'servers', 'A-1.0.0', 'icon.png')
    const stamp = (bytes) => {
        fs.writeFileSync(icon, bytes)
        const d = dist(server('A', { icon: 'https://x.github.io/packs/servers/A-1.0.0/icon.png?v=old' }), server('B', { icon: 'https://elsewhere/i.png' }))
        assert.strictEqual(packs.stampIcons(d, repo, 'https://x.github.io/packs/'), 1)
        return d
    }
    const one = stamp('uno')
    const two = stamp('dos')
    assert.match(one.servers[0].icon, /^https:\/\/x\.github\.io\/packs\/servers\/A-1\.0\.0\/icon\.png\?v=[0-9a-f]{12}$/)
    assert.strictEqual(one.servers[1].icon, 'https://elsewhere/i.png')
    assert.notStrictEqual(huellas(one, null).packs.A, huellas(two, null).packs.A)
    assert.strictEqual(huellas(one, null).packs.B, huellas(two, null).packs.B)
    assert.deepStrictEqual(stamp('uno'), one, 'same image, same address')
})

const git = (cwd, ...args) => execFileSync('git', args, { cwd, encoding: 'utf8' }).trim()
const remote = path.join(home, 'remote.git')
const clone = path.join(home, 'Crownpacks')
const root = path.join(home, 'root')
const config = { empiPacksRepoPath: clone, empiPacksRepoUrl: remote, nebulaRootPath: root, nebulaProjectPath: path.join(home, 'nebula'), largeFileThresholdMb: 90, launcherGithubRepo: 'x/y' }
const published = (name) => JSON.parse(git(remote, 'show', `main:${name}`))
const consistent = () => assert.deepStrictEqual(published('huellas.json'), huellas(published('distribution.json'), (() => { try { return published('avisos.json') } catch { return null } })()))

test('compile, send, publishing and undoing notices keep huellas.json in step with what is published', async (t) => {
    fs.mkdirSync(remote)
    git(remote, 'init', '--bare', '-b', 'main')
    git(home, 'clone', remote, clone)
    git(clone, 'config', 'user.email', 't@example.test')
    git(clone, 'config', 'user.name', 'Test')
    fs.writeFileSync(path.join(clone, 'README.md'), 'hola')
    git(clone, 'add', '-A')
    git(clone, 'commit', '-m', 'init')
    git(clone, 'push', '-u', 'origin', 'main')

    // Nebula is not run: it "generates" whatever the test says
    let next = dist(server('A'))
    t.mock.method(nebula, 'generateDistro', async () => {
        fs.mkdirSync(root, { recursive: true })
        fs.writeFileSync(path.join(root, 'distribution.json'), JSON.stringify(next))
    })
    t.mock.method(largeAssets, 'upload', async () => {})
    const quiet = () => {}

    await packs.compile(config, {}, quiet, quiet)
    const compiled = JSON.parse(fs.readFileSync(path.join(clone, 'huellas.json'), 'utf8'))
    assert.deepStrictEqual(Object.keys(compiled.packs), ['A'])
    await packs.send(config, {}, quiet, quiet)
    consistent()

    // compiled but not sent: publishing notices must describe the published index, not that one
    next = dist(server('A', { version: '2.0.0' }))
    await packs.compile(config, {}, quiet, quiet)
    const made = notices.saveNotice(config, null, { title: 'Hola', published: true, editor: { blocks: [] } })
    await notices.saveImage(made.id, Readable.from([Buffer.concat([Buffer.from('RIFF'), Buffer.from([4, 0, 0, 0]), Buffer.from('WEBPVP8 ')])]))
    await notices.publish(config, {}, quiet, quiet)
    assert.strictEqual(published('distribution.json').servers[0].version, '1.0.0')
    consistent()

    // and sending the compile afterwards describes the new index with the notices already out
    await packs.send(config, {}, quiet, quiet)
    assert.strictEqual(published('distribution.json').servers[0].version, '2.0.0')
    consistent()

    await notices.undoLast(config, quiet, quiet)
    consistent()
})
