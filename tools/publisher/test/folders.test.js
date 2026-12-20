const test = require('node:test')
const assert = require('node:assert')
const fs = require('fs')
const os = require('os')
const path = require('path')
const nebula = require('../lib/nebula')

const root = fs.mkdtempSync(path.join(os.tmpdir(), 'empi-folders-'))
test.after(() => fs.rmSync(root, { recursive: true, force: true }))
const config = { nebulaRootPath: root, nebulaProjectPath: path.join(root, 'no-nebula') }
const make = (name, meta = true) => {
    fs.mkdirSync(path.join(root, 'servers', name), { recursive: true })
    if (meta) fs.writeFileSync(path.join(root, 'servers', name, 'servermeta.json'), '{}')
}

test('copied or broken modpack folders are all named before Nebula runs, and left where they are', async () => {
    make('bueno-1.21.10')
    make('12e-1-26.4.1')
    make('sin-guion-no', false)
    make('aaa-26.4.1 - Copy')
    make('vacio-1.20.1', false)
    fs.rmSync(path.join(root, 'servers', 'sin-guion-no'), { recursive: true })
    make('Nueva carpeta', false)
    await assert.rejects(nebula.generateDistro(config, () => {}), (err) => {
        assert.match(err.message, /2 carpeta\(s\)/)
        assert.match(err.message, /"aaa-26\.4\.1 - Copy"/)
        assert.match(err.message, /"vacio-1\.20\.1": le falta/)
        assert.doesNotMatch(err.message, /bueno|12e-1|Nueva carpeta/)
        return true
    })
    assert.ok(fs.existsSync(path.join(root, 'servers', 'aaa-26.4.1 - Copy')))
})
