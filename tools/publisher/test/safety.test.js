// Two things that would hurt badly: a minimum version nobody can install, and a damaged private file overwritten with an empty one.
// Scratch folders, a local git remote and a stand-in for GitHub's answer.
const test = require('node:test')
const assert = require('node:assert')
const fs = require('fs')
const os = require('os')
const path = require('path')
const { execFileSync } = require('child_process')

const home = fs.mkdtempSync(path.join(os.tmpdir(), 'publisher-safety-home-'))
process.env.EMPI_PUBLISHER_HOME = home   // before anything loads lib/config.js
const gh = require('../lib/gh')
const notices = require('../lib/notices')
const whitelist = require('../lib/whitelist')

const git = (cwd, ...args) => execFileSync('git', args, { cwd, encoding: 'utf8' }).trim()
const remote = path.join(home, 'remote.git')
const clone = path.join(home, 'EmpiPacks')
fs.mkdirSync(remote)
git(remote, 'init', '--bare', '-b', 'main')
git(home, 'clone', remote, clone)
git(clone, 'config', 'user.email', 't@example.test')
git(clone, 'config', 'user.name', 'Test')
fs.writeFileSync(path.join(clone, 'README.md'), 'hola')
git(clone, 'add', '-A')
git(clone, 'commit', '-m', 'init')
git(clone, 'push', '-u', 'origin', 'main')
const config = { empiPacksRepoPath: clone, empiPacksRepoUrl: remote, nebulaRootPath: path.join(home, 'root'), nebulaProjectPath: path.join(home, 'nebula'), launcherGithubRepo: 'x/y' }
const publish = () => notices.publish(config, {}, () => {}, () => {})
const minimum = (minVersion) => notices.saveAccess({ launcher: { minVersion } })
const published = () => JSON.parse(git(remote, 'show', 'main:avisos.json')).launcher.minVersion

test.after(() => fs.rmSync(home, { recursive: true, force: true }))

test('a minimum version higher than the published launcher does not go out', async () => {
    gh.latestTag = async () => 'v3.10.2'
    minimum('4.0.0')
    await assert.rejects(publish(), /nadie podría jugar/)
    assert.throws(() => git(remote, 'show', 'main:avisos.json'), 'nothing was pushed')
    minimum('3.10.2')
    await publish()
    assert.strictEqual(published(), '3.10.2')
})

test('without an answer from GitHub only an already published minimum goes out again', async () => {
    gh.latestTag = async () => null
    minimum('3.10.3')
    await assert.rejects(publish(), /no pude comprobar/)
    assert.strictEqual(published(), '3.10.2')
    minimum('3.10.2')
    await publish()
})

for (const [name, file, save] of [
    ['notices', 'avisos.json', () => notices.saveAccess({ launcher: { minVersion: '1.0.0' } })],
    ['whitelist', 'whitelist.json', () => whitelist.remove('P', 'a'.repeat(32))]
]) {
    test(`a damaged ${name} file is an error and stays as it is`, () => {
        const target = path.join(home, '.empilauncher-publisher-avisos', file)
        const broken = '{"notices": [{"id": "n1"'
        fs.writeFileSync(target, broken)
        assert.throws(save, /está dañado/)
        assert.strictEqual(fs.readFileSync(target, 'utf8'), broken)
        assert.strictEqual(fs.readFileSync(`${target}.roto`, 'utf8'), broken)
    })
}

test('saving keeps the previous file as .bak and leaves no temporary file', () => {
    const target = path.join(home, '.empilauncher-publisher-avisos', 'avisos.json')
    fs.rmSync(target, { force: true })
    minimum('1.0.0')
    const first = fs.readFileSync(target, 'utf8')
    minimum('2.0.0')
    assert.strictEqual(fs.readFileSync(`${target}.bak`, 'utf8'), first)
    assert.ok(!fs.existsSync(`${target}.tmp`))
})

test('a novedad for a modpack that is not there is refused, not sent to everybody', () => {
    fs.rmSync(path.join(home, '.empilauncher-publisher-avisos', 'whitelist.json'), { force: true })
    assert.throws(() => notices.saveNotice(config, null, { kind: 'novedad', title: 'x', targets: ['Borrado-1.21.1'] }), /ya no existe/)
})
