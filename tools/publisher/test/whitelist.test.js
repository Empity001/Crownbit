// The whitelist (lib/whitelist.js): names stay on this PC, only hashes are published. Scratch folders, local git remote, no network.
const test = require('node:test')
const assert = require('node:assert')
const fs = require('fs')
const os = require('os')
const path = require('path')
const { execFileSync } = require('child_process')

const home = fs.mkdtempSync(path.join(os.tmpdir(), 'publisher-whitelist-home-'))
process.env.EMPI_PUBLISHER_HOME = home   // before anything loads lib/config.js
const root = path.join(home, 'root')
const pack = 'Pack-1.21.1'
fs.mkdirSync(path.join(root, 'servers', pack), { recursive: true })
fs.writeFileSync(path.join(root, 'servers', pack, 'servermeta.json'), JSON.stringify({ meta: { name: 'Pack', version: '1.0.0', whitelist: true }, fabric: { version: '0.16.0' } }))
const remote = path.join(home, 'remote.git')
const clone = path.join(home, 'EmpiPacks')
const config = { empiPacksRepoPath: clone, empiPacksRepoUrl: remote, nebulaRootPath: root, nebulaProjectPath: path.join(home, 'nebula') }
fs.writeFileSync(path.join(home, '.empilauncher-publisher.json'), JSON.stringify(config))

const whitelist = require('../lib/whitelist')
const notices = require('../lib/notices')

const git = (cwd, ...args) => execFileSync('git', args, { cwd, encoding: 'utf8' }).trim()
fs.mkdirSync(remote)
git(remote, 'init', '--bare', '-b', 'main')
git(home, 'clone', remote, clone)
git(clone, 'config', 'user.email', 't@example.test')
git(clone, 'config', 'user.name', 'Test')
fs.writeFileSync(path.join(clone, 'README.md'), 'hola')
git(clone, 'add', '-A')
git(clone, 'commit', '-m', 'init')
git(clone, 'push', '-u', 'origin', 'main')

const UUID = 'aaaaaaaabbbbccccddddeeeeeeeeeeee'
whitelist.lookupUuid = async (name) => ({ name, uuid: name === 'Jugador_Prueba' ? UUID : '1'.repeat(32) })

test.after(() => fs.rmSync(home, { recursive: true, force: true }))

test('the hash is the one Crownbit will compute', () => {
    assert.strictEqual(whitelist.hashOf(pack, 'aaaaaaaa-bbbb-cccc-dddd-eeeeeeeeeeee'), 'f71fb9d8363053551dfa46bc7732a8eab738964a097e8a1f7f1a6d24f9cf3baf')
    assert.strictEqual(whitelist.hashOf('Otro-1.21.1', UUID), '2bc037ba95992bb53aa7a1061a6d36eb0449f0f8fa4cb8a68e8439fc558bf3de')
})

test('adding, repeating and removing a player; the list is kept in the private folder', async () => {
    await assert.rejects(whitelist.add('NoExiste', 'Jugador_Prueba'), /No existe el modpack/)
    assert.deepStrictEqual(await whitelist.add(pack, 'Jugador_Prueba'), [{ name: 'Jugador_Prueba', uuid: UUID }])
    await assert.rejects(whitelist.add(pack, 'Jugador_Prueba'), /ya está en la lista/)
    assert.ok(fs.existsSync(path.join(home, '.empilauncher-publisher-avisos', 'whitelist.json')))
    assert.strictEqual(whitelist.view(config, pack).whitelistOn, true)
    assert.deepStrictEqual(whitelist.remove(pack, UUID), [])
    assert.throws(() => whitelist.remove(pack, UUID), /ya no está/)
})

test('only hashes are published: neither the name nor the id, not even in the history', async () => {
    await whitelist.add(pack, 'Jugador_Prueba')
    await whitelist.add(pack, 'Otro_Jugador')
    await notices.publish(config, {}, () => {}, () => {})
    const published = fs.readFileSync(path.join(clone, 'avisos.json'), 'utf8')
    const hashes = JSON.parse(published).modpacks[pack].whitelist.hashes
    assert.deepStrictEqual(hashes, [...hashes].sort())
    assert.strictEqual(hashes.length, 2)
    const history = published + git(clone, 'log', '-p', '--all')
    for (const secret of ['Jugador_Prueba', 'Otro_Jugador', UUID]) assert.ok(!history.includes(secret), secret)
    assert.ok(!git(clone, 'ls-files').includes('whitelist.json'))
})

test('a new name is a change to publish', async () => {
    assert.strictEqual(notices.describe(config).published.pending, false)
    whitelist.remove(pack, '1'.repeat(32))
    assert.strictEqual(notices.describe(config).published.pending, true)
})
