// node --test tools/publisher/test/*.test.js
// Discord while playing and the Java arguments of a modpack, against a throwaway Nebula root (never the real one).
const test = require('node:test')
const assert = require('node:assert')
const fs = require('fs')
const os = require('os')
const path = require('path')
const nebula = require('../lib/nebula')

function makeRoot(meta = {}, id = 'Pack-1.21.11') {
    const root = fs.mkdtempSync(path.join(os.tmpdir(), 'publisher-discord-'))
    const config = { nebulaProjectPath: path.join(root, 'no-nebula-here'), nebulaRootPath: root }
    const dir = path.join(root, 'servers', id)
    fs.mkdirSync(dir, { recursive: true })
    fs.writeFileSync(path.join(dir, 'servermeta.json'), JSON.stringify({ meta: { version: '1.0.0', name: id, address: 'localhost:25565', ...meta }, fabric: { version: '0.16.9' } }))
    return { patch: (value) => nebula.patchMeta(config, id, value), pack: () => nebula.getPack(config, id), meta: () => JSON.parse(fs.readFileSync(path.join(dir, 'servermeta.json'), 'utf8')).meta }
}

test('Java arguments: not configured, none and own ones are three different things', () => {
    const p = makeRoot()
    assert.strictEqual(p.pack().jvmOptions, null)
    assert.ok(p.pack().jvmStandard[21].includes('-XX:G1PeriodicGCInterval=60000'))
    assert.ok(!p.pack().jvmStandard[8].includes('-XX:G1PeriodicGCInterval=60000'))
    p.patch({ jvmOptions: ' \n' })
    assert.deepStrictEqual(p.meta().javaOptions, { jvmOptions: [] })
    assert.deepStrictEqual(p.pack().jvmOptions, [])
    p.patch({ jvmOptions: '-XX:+UseZGC\n  -Da=1 -Db=2' })
    assert.deepStrictEqual(p.meta().javaOptions.jvmOptions, ['-XX:+UseZGC', '-Da=1', '-Db=2'])
    p.patch({ jvmOptions: null })
    assert.strictEqual(p.meta().javaOptions, undefined)
})

test('Java arguments survive changing the Java or the memory, and compiling', () => {
    const p = makeRoot()
    p.patch({ jvmOptions: '' })
    p.patch({ javaMajor: 21, ram: { minimumMb: 1024, maximumMb: 2048 } })
    p.patch({ javaMajor: null })
    p.patch({ ram: null })
    assert.deepStrictEqual(p.meta().javaOptions, { jvmOptions: [] })
    const distribution = { servers: [{ id: 'a', minecraftVersion: '1.21.11', javaOptions: p.meta().javaOptions }] }
    nebula.applyDefaultJavaOptions(distribution)
    assert.strictEqual(distribution.servers[0].javaOptions.suggestedMajor, 21)
    assert.deepStrictEqual(distribution.servers[0].javaOptions.jvmOptions, [])
})

test('Java arguments that would take over the memory or stop the game are refused with a reason', () => {
    const p = makeRoot()
    assert.throws(() => p.patch({ jvmOptions: '-Xmx8G' }), /Memoria/)
    assert.throws(() => p.patch({ jvmOptions: '-XX:MaxRAMPercentage=80' }), /Memoria/)
    assert.throws(() => p.patch({ jvmOptions: '--add-opens java.base/java.lang=ALL-UNNAMED' }), /no es un argumento/)
    assert.throws(() => p.patch({ jvmOptions: '-cp x' }), /impediría/)
    assert.throws(() => p.patch({ jvmOptions: '-XX:+UseConcMarkSweepGC' }), /ya no existe/)
    assert.throws(() => p.patch({ javaMajor: 8, jvmOptions: '-XX:G1PeriodicGCInterval=60000' }), /Java 17/)
    p.patch({ jvmOptions: '-XX:G1PeriodicGCInterval=60000' })
    assert.throws(() => p.patch({ javaMajor: 8 }), /Java 17/)
    assert.strictEqual(p.meta().javaOptions.suggestedMajor, undefined, 'nothing was saved')
    for (const major of [8, 17, 21, 25]) p.patch({ javaMajor: major, jvmOptions: p.pack().jvmStandard[major].join('\n') })
})

test('Discord: everything that is valid is saved, with the fields older launchers expect', () => {
    const p = makeRoot()
    const buttons = [{ label: 'Web', url: 'https://example.com/' }]
    p.patch({ discord: { type: 'watching', details: ' Viendo el mundo ', state: 'Con amigos', time: 'none', smallImageKey: 'https://example.com/a.png', partySize: '2', partyMax: '5', buttons: [...buttons, { label: '', url: '' }] } })
    assert.deepStrictEqual(p.meta().discord, { shortId: '', largeImageText: '', largeImageKey: '', type: 'watching', time: 'none', details: 'Viendo el mundo', state: 'Con amigos', smallImageKey: 'https://example.com/a.png', partySize: 2, partyMax: 5, buttons })
})

test('Discord: empty fields or the default ones leave nothing configured', () => {
    const p = makeRoot({ discord: { shortId: 'x', largeImageText: 'y', largeImageKey: '' } })
    p.patch({ discord: { type: 'playing', time: 'elapsed', details: '', buttons: [{ label: '', url: '' }], partySize: '', partyMax: '' } })
    assert.strictEqual(p.meta().discord, undefined)
    p.patch({ discord: { details: 'Hola' } })
    p.patch({ discord: null })
    assert.strictEqual(p.meta().discord, undefined)
})

test('Discord: what it does not admit is refused with a reason, and an old uploaded image stays', () => {
    const p = makeRoot({ discord: { shortId: 'x', largeImageText: '', largeImageKey: 'subida' } })
    for (const [discord, reason] of [
        [{ type: 'streaming' }, /tipo/], [{ details: 'x' }, /entre 2 y 128/], [{ state: 'x'.repeat(129) }, /segunda línea/],
        [{ smallImageKey: 'http://example.com/a.png' }, /https/], [{ largeImageKey: 'otra' }, /imagen grande/],
        [{ partySize: 3 }, /grupo/], [{ partySize: 5, partyMax: 2 }, /grupo/],
        [{ buttons: [{ label: 'Web', url: 'javascript:alert(1)' }] }, /enlace https/], [{ buttons: [{ label: 'x'.repeat(33), url: 'https://example.com' }] }, /32 letras/]
    ]) assert.throws(() => p.patch({ discord }), reason)
    p.patch({ discord: { ...p.meta().discord, details: 'Hola' } })
    assert.deepStrictEqual(p.meta().discord, { shortId: 'x', largeImageText: '', largeImageKey: 'subida', details: 'Hola' })
})
