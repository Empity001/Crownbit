// Stand-ins for the download, Java and Minecraft, used by engine/test/a1.test.mjs through the EMPI_FAKE_RUNTIME test hook.
// The "download" runs in a child process like helios-core's, writing each file in two halves so that stopping it leaves real half files.
// EMPI_FAKE_SPEC names a JSON file: { files: [{ area: 'instance'|'common', path, content }], delayMs, log, launched }
const fs = require('fs')
const path = require('path')
const childProcess = require('child_process')

const spec = () => JSON.parse(fs.readFileSync(process.env.EMPI_FAKE_SPEC, 'utf8'))
const target = (dirs, file) => path.join(file.area === 'common' ? dirs.common : path.join(dirs.instances, dirs.serverId), file.path)
const invalid = (dirs) => spec().files.filter((file) => { try { return fs.readFileSync(target(dirs, file), 'utf8') !== file.content } catch { return true } })

if (require.main === module) {
    process.on('disconnect', () => process.exit(0))
    process.on('message', async (dirs) => {
        const { delayMs, log } = spec()
        for (const file of invalid(dirs)) {
            const to = target(dirs, file)
            fs.mkdirSync(path.dirname(to), { recursive: true })
            fs.writeFileSync(to, file.content.slice(0, file.content.length >> 1))
            await new Promise((resolve) => setTimeout(resolve, delayMs))
            fs.writeFileSync(to, file.content)
            fs.appendFileSync(log, `${file.path}\n`)
        }
        process.send('done')
    })
} else {
    class FullRepair {
        constructor(common, instances, _launcher, serverId) { this.dirs = { common, instances, serverId } }
        spawnReceiver() { this.childProcess = childProcess.fork(__filename, [], { stdio: ['ignore', 'ignore', 'ignore', 'ipc'] }) }
        destroyReceiver() { this.childProcess.disconnect() }
        async verifyFiles() { return invalid(this.dirs).length }
        download() {
            return new Promise((resolve) => {
                this.childProcess.once('message', () => resolve())
                this.childProcess.send(this.dirs)
            })
        }
    }
    module.exports = {
        FullRepair,
        validateSelectedJvm: async () => ({ semver: { major: 21, minor: 0, patch: 0 }, semverStr: '21.0.0' }),
        ensureJavaDirIsRoot: (exec) => exec,
        javaExecFromRoot: (root) => root,
        MojangIndexProcessor: class { async getVersionJson() { return {} } },
        DistributionIndexProcessor: class { async loadModLoaderVersionJson() { return {} } },
        ProcessBuilder: class {
            build() {
                fs.appendFileSync(spec().launched, 'x')
                const child = childProcess.spawn(process.execPath, ['-e', 'setInterval(() => {}, 1000)'], { detached: true, stdio: ['ignore', 'pipe', 'pipe'] })
                child.unref()
                return child
            }
        }
    }
}
