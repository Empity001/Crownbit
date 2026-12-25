// node engine/test/jvmargs.mjs
// The Java arguments a modpack's author publishes (javaOptions.jvmOptions): absent is not the same as none, a player's own ones always
// stay, and nothing published can change the memory or stop the game from opening. ConfigManager runs on a throwaway folder.
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import Module, { createRequire } from 'node:module'
import { check } from './harness.mjs'

const require = createRequire(import.meta.url)
const root = fs.mkdtempSync(path.join(os.tmpdir(), 'empi-jvm-'))
process.env.APPDATA = path.join(root, 'appdata')
fs.mkdirSync(process.env.APPDATA, { recursive: true })
const load = Module._load
Module._load = function (name, ...rest) { return name === '@electron/remote' ? { app: { getPath: () => path.join(root, 'user') } } : load.call(this, name, ...rest) }

try {
    const jvm = require('../../app/assets/js/jvmargs.js')
    const C = require('../../app/assets/js/configmanager.js')
    const { getServerPackFingerprint } = require('../src/lib/packstate.js')
    C.load()
    const J21 = { suggestedMajor: 21 }, J8 = { suggestedMajor: 8 }
    const ensure = (id, args, java = J21) => C.ensureJavaConfig(id, java, undefined, args)
    const now = (id) => `${C.getJVMOptionsSource(id)}: ${C.getJVMOptions(id).join(' ')}`

    ensure('a', undefined)
    check('not configured: the standard ones', now('a') === `standard: ${jvm.base(21).join(' ')}`, now('a'))
    C.setJVMOptions('a', jvm.standard(21), true)
    check('what the launcher adds by itself is not the player\'s', C.getJVMOptionsSource('a') === 'standard')
    ensure('a', [])
    check('an empty list is "none", also for who already had the modpack', now('a') === 'pack: ', now('a'))
    ensure('a', ['-Da=1'])
    check('new ones from the author arrive', now('a') === 'pack: -Da=1')
    C.save(); C.load()
    ensure('a', undefined)
    check('back to not configured: back to the standard ones', now('a') === `standard: ${jvm.base(21).join(' ')}`, now('a'))

    ensure('b', ['-Da=1'])
    C.setJVMOptions('b', ['-Da=1'])
    check('saving the same is not a change of the player', C.getJVMOptionsSource('b') === 'pack')
    C.setJVMOptions('b', [])
    ensure('b', ['-Da=2'])
    check('what the player wrote stays, even if it is nothing', now('b') === 'player: ', now('b'))
    ensure('b', undefined)
    check('also when the author stops publishing them', now('b') === 'player: ')
    ensure('b', ['-Da=2'])
    C.setJVMOptions('b', ['-Da=2'])
    ensure('b', ['-Da=3'])
    check('writing the modpack\'s own gives them back to the author', now('b') === 'pack: -Da=3', now('b'))

    // a configuration saved by an older launcher has no record of who wrote it
    ensure('c', undefined)
    C.save()
    const file = path.join(root, 'user', 'config.json')
    const saved = JSON.parse(fs.readFileSync(file, 'utf8'))
    saved.javaConfig.c.jvmOptions = ['-XX:+UseZGC']
    saved.javaConfig.d = { ...saved.javaConfig.c, jvmOptions: jvm.standard(21) }
    fs.writeFileSync(file, JSON.stringify(saved))
    C.load()
    ensure('c', ['-Da=1']); ensure('d', ['-Da=1'])
    check('an older configuration: other arguments are the player\'s, the standard ones are not', now('c') === 'player: -XX:+UseZGC' && now('d') === 'pack: -Da=1', `${now('c')} | ${now('d')}`)

    ensure('e', ['-Xmx64G', '-XX:MaxRAMPercentage=90', '-jar', 'x', 5, '-Dok=1'])
    check('memory and what would break the launch are left out', now('e') === 'pack: -Dok=1', now('e'))
    ensure('f', ['-XX:G1PeriodicGCInterval=60000', '-Dok=1'], J8)
    check('what Java 8 does not take is left out', now('f') === 'pack: -Dok=1', now('f'))
    ensure('g', 'nonsense')
    check('something that is not a list counts as not configured', C.getJVMOptionsSource('g') === 'standard')
    check('the arguments to release memory are only standard from Java 17', !jvm.standard(8).some((a) => jvm.RELEASE.includes(a)) && jvm.RELEASE.every((a) => jvm.standard(17).includes(a)))

    const print = (javaOptions) => getServerPackFingerprint({ id: 'x', javaOptions })
    check('changing them does not ask the player to update', print({ suggestedMajor: 21 }) === print({ suggestedMajor: 21, jvmOptions: [] }) && print({ suggestedMajor: 21 }) !== print({ suggestedMajor: 17 }))
} finally {
    Module._load = load
    fs.rmSync(root, { recursive: true, force: true })
}
