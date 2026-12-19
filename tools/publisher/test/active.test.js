// node --test tools/publisher/test
// Activating and deactivating modpacks, and the flags shown on them, against a throwaway Nebula root (never the real one).
const test = require('node:test')
const assert = require('node:assert')
const fs = require('fs')
const os = require('os')
const path = require('path')
const nebula = require('../lib/nebula')

function makeRoot() {
    const root = fs.mkdtempSync(path.join(os.tmpdir(), 'publisher-active-'))
    const config = { nebulaProjectPath: path.join(root, 'no-nebula-here'), nebulaRootPath: root }
    const add = (id, meta, where = 'servers') => {
        const dir = path.join(root, where, id)
        fs.mkdirSync(path.join(dir, 'fabricmods', 'required'), { recursive: true })
        fs.writeFileSync(path.join(dir, 'servermeta.json'), JSON.stringify({ meta: { version: '1.0.0', name: id, address: 'localhost:25565', ...meta }, fabric: { version: '0.16.9' } }, null, 2))
    }
    return { root, config, add, meta: (id, where = 'servers') => JSON.parse(fs.readFileSync(path.join(root, where, id, 'servermeta.json'), 'utf8')).meta }
}

test('the list has active packs first and deactivated ones marked', () => {
    const { config, add } = makeRoot()
    add('Beta-1.21.11', {}); add('Alpha-1.21.11', {}); add('Old-1.21.11', {}, 'hide')
    const list = nebula.listPacks(config)
    assert.deepStrictEqual(list.map((p) => [p.id, p.active]), [['Alpha-1.21.11', true], ['Beta-1.21.11', true], ['Old-1.21.11', false]])
})

test('whitelist shows up in the summary', () => {
    const { config, add } = makeRoot()
    add('One-1.21.11', { whitelist: true }); add('Two-1.21.11', {})
    const byId = Object.fromEntries(nebula.listPacks(config).map((p) => [p.id, p]))
    assert.strictEqual('mainServer' in byId['One-1.21.11'], false)
    assert.strictEqual(byId['One-1.21.11'].whitelist, true)
    assert.strictEqual(byId['Two-1.21.11'].whitelist, false)
})

test('deactivating moves the folder to hide and activating brings it back', () => {
    const { root, config, add } = makeRoot()
    add('Pack-1.21.11', {}); add('Other-1.21.11', {})
    const off = nebula.setActive(config, 'Pack-1.21.11', false)
    assert.strictEqual(off.active, false)
    assert.ok(!fs.existsSync(path.join(root, 'servers', 'Pack-1.21.11')))
    assert.ok(fs.existsSync(path.join(root, 'hide', 'Pack-1.21.11', 'servermeta.json')))
    assert.ok(!nebula.listPacks(config).find((p) => p.id === 'Pack-1.21.11').active)
    nebula.setActive(config, 'Pack-1.21.11', true)
    assert.ok(fs.existsSync(path.join(root, 'servers', 'Pack-1.21.11', 'servermeta.json')))
    assert.ok(!fs.existsSync(path.join(root, 'hide', 'Pack-1.21.11')))
})

test('a deactivated pack can be read but not edited', () => {
    const { config, add } = makeRoot()
    add('Gone-1.21.11', { description: 'still here' }, 'hide')
    const pack = nebula.getPack(config, 'Gone-1.21.11')
    assert.strictEqual(pack.active, false)
    assert.strictEqual(pack.meta.description, 'still here')
    assert.throws(() => nebula.patchMeta(config, 'Gone-1.21.11', { name: 'x' }), /No existe/)
})

test('a mainServer already stored is neither shown, promoted nor touched', () => {
    const { config, add, meta } = makeRoot()
    add('Main-1.21.11', { mainServer: true }); add('Next-1.21.11', {})
    assert.strictEqual('mainServer' in nebula.listPacks(config)[0], false)
    const result = nebula.setActive(config, 'Main-1.21.11', false)
    assert.strictEqual('promoted' in result, false)
    assert.strictEqual(meta('Next-1.21.11').mainServer, undefined)
    assert.strictEqual(meta('Main-1.21.11', 'hide').mainServer, true)
    nebula.setActive(config, 'Main-1.21.11', true)
    nebula.patchMeta(config, 'Next-1.21.11', { mainServer: true, whitelist: true })
    assert.strictEqual(meta('Next-1.21.11').mainServer, undefined)
    assert.strictEqual(meta('Next-1.21.11').whitelist, true)
    assert.strictEqual(meta('Main-1.21.11').mainServer, true)
})

test('refuses names that escape the root and clashes', () => {
    const { config, add } = makeRoot()
    add('A-1.21.11', {}); add('A-1.21.11', {}, 'hide')
    assert.throws(() => nebula.setActive(config, '..\\etc', false), /No existe/)
    assert.throws(() => nebula.setActive(config, 'A-1.21.11', false), /Ya hay/)
    assert.throws(() => nebula.setActive(config, 'Nope-1.21.11', true), /no esta desactivado/)
})
