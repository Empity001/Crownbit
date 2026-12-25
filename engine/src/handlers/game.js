/**
 * Play / update / restore / stop, headless.
 *
 * This is the classic launcher's launch orchestration (landing.js: launch_button click handler, dlAsync, asyncSystemScan,
 * downloadJava, stopRunningGame) with every DOM call replaced by an event on the pipe. The heavy lifting is still done by
 * the same modules: helios-core FullRepair (in its receiver child process), MojangIndexProcessor, DistributionIndexProcessor,
 * ProcessBuilder and PackIntegrity. The UI decides how to show things; the engine decides what to do.
 *
 * Events (engine -> UI), all documented in docs/native/PROTOCOL.md:
 *   game.state     { phase, mode, serverId, pid? }        phase: idle | launching | updating | restoring | running | stopping
 *   game.progress  { stage, text?, percent?, received?, total?, bytesPerSecond?, pendingFiles? }   fields that changed
 *   game.failure   { code, title, message }
 *   game.needJava  { serverId, suggestedMajor, distribution }   only when the player turned "Instalar Java automáticamente" off: the offer to fetch the Java the modpack needs
 *   java.installed { serverId, major, reused, exec }         Ajustes > Java: the Java of a modpack was installed (or found) and the modpack points at it
 *   game.done      { mode, changed, repaired }             an update, restore or verify finished (repaired: how many files had to be fetched again)
 *   game.cancelled { serverId, installing }                the download was undone (installing: the modpack was not installed before it)
 *   game.paused    { serverId, mode, installing }          the download stopped and kept what it had; game.resume carries on
 *   game.exit      { code, signal, stopped }
 *   pack.status    { ...pack status }                      what the launch button should offer
 *   distro.refreshed { ...distribution }                   the index was re-read during a launch
 *
 * Requests: game.cancel { serverId? } -> { cancelled }; game.pause -> { paused }; game.resume { serverId? } -> like game.start
 * Requests: stats.playtime { serverId?, days? } -> { days: [{ date, weekday, seconds }] (the last 7 unless `days` says otherwise, oldest first), totalSeconds, playing }
 */
const path = require('path')
const childProcess = require('child_process')
const { EngineError } = require('../ipc/server')
const { ensureCore } = require('./core')
const { describeDistribution, refreshWithoutCache } = require('./distro')
const { createPackState, getServerPackFingerprint } = require('../lib/packstate')
const { onDistroLoaded } = require('../lib/distrosync')
const offlineLib = require('../lib/offline')
const { currentAccount } = offlineLib
const skinLib = require('../lib/skin')
const { createJavaScan } = require('../lib/javascan')
const javaReq = require('../lib/javareq')
const { startSkinServer } = require('../lib/skinserver')
const fsSync = require('fs')
const { createPlaytime } = require('../lib/playtime')
const { createPending } = require('../lib/pending')
const gameproc = require('../lib/gameproc')

/** Thrown inside an operation the player paused or cancelled: not an error, there is nothing to report. */
class Stopped extends Error {}

const GAME_LAUNCH_REGEX = /^\[.+\]: (?:MinecraftForge .+ Initialized|ModLauncher .+ starting: .+|Loading Minecraft .+ with Fabric Loader .+)$/
const MIN_LINGER = 5000
const BUSY = new Set(['launching', 'updating', 'restoring', 'stopping'])

const TEXT = {
    loadingServer: 'Cargando la info del servidor...',
    checkingUpdate: 'Buscando cambios del modpack...',
    preparingRestore: 'Preparando la restauración...',
    protecting: 'Guardando tus configuraciones para que no se pierdan...',
    cleaning: 'Preparando la actualización limpia...',
    cleaningRestore: 'Eliminando cambios no permitidos...',
    wait: 'Espérame tantito...',
    verifyingInstalled: 'Comprobando archivos instalados...',
    verifyingRestore: 'Comprobando la versión original...',
    validating: 'Revisando que los archivos estén sanos...',
    comparing: 'Comparando tu instalación con la versión nueva...',
    comparingRestore: 'Comparando con la versión original...',
    downloading: 'Descargando archivos...',
    downloadingUpdate: 'Actualizando archivos del modpack...',
    downloadingRestore: 'Restaurando archivos originales...',
    recovering: 'Regresando tus configuraciones a su lugar...',
    preparingLaunch: 'Preparando el inicio...',
    launching: 'Abriendo el juego...',
    enjoy: '¡Listo! A disfrutar ;3',
    checkingJava: 'Comprobando Java...',
    javaPrepare: 'Preparando la descarga de Java...',
    extractingJava: 'Extrayendo Java',
    javaInstalled: 'Java instalado.',
    javaCurrent: 'Ya tienes la última versión de este Java.',
    searchingJava: 'Buscando Java en tu compu... puede tardar tantito.',
    stopping: 'Deteniendo Minecraft...'
}

function register(handlers, state) {
    const game = { phase: 'idle', mode: null, serverId: null, proc: null, stopRequested: false, fallbackTimer: null, pendingJava: null, op: null, stopping: null }
    state.game = game

    const emit = (event, data) => { if (state.ipc) state.ipc.broadcast(event, data) }
    const finalized = new WeakSet()
    let packState = null
    let runtime = null
    let hasRPC = false
    let modShowsPresence = false   // the game that is open has its own Rich Presence mod: the launcher shows nothing meanwhile
    let lastPercent = -1
    let lastTransferAt = 0
    // The skin server of the running game (only for an offline player with a skin); it lives exactly as long as the game.
    let skinServer = null
    const stopSkinServer = () => { const running = skinServer; skinServer = null; if (running) running.close().catch(() => {}) }

    const core = () => ensureCore(state)
    const log = () => state.log
    // time played per modpack and day: from the game's process starting to its closing (lib/playtime.js)
    const playtime = state.playtime = createPlaytime(() => path.join(core().ConfigManager.getLauncherDirectory(), 'native-playtime.json'))
    const pack = () => (packState ??= createPackState({ ...core(), PackIntegrity: require(path.join(state.appJs, 'packintegrity')), log: state.log }))
    let pendingStore = null
    const pending = () => (pendingStore ??= createPending({
        instanceDir: () => core().ConfigManager.getInstanceDirectory(),
        markerDir: (id) => path.dirname(require(path.join(state.appJs, 'packintegrity')).getManifestPath(core().ConfigManager.getInstanceDirectory(), id)),
        commonDir: () => core().ConfigManager.getCommonDirectory(),
        protectedRoots: require(path.join(state.appJs, 'packintegrity')).PROTECTED_ROOTS,
        restorePersonal: (snapshot) => pack().restorePersonalFiles(snapshot),
        log: state.log
    }))
    const appVersion = () => require('electron').app.getVersion()

    // Repair, Java discovery, process construction and Discord RPC are only needed when their feature is used.
    function rt() {
        if (runtime) return runtime
        const dl = require('helios-core/dl')
        const java = require('helios-core/java')
        runtime = {
            FullRepair: dl.FullRepair,
            DistributionIndexProcessor: dl.DistributionIndexProcessor,
            MojangIndexProcessor: dl.MojangIndexProcessor,
            downloadFile: dl.downloadFile,
            validateSelectedJvm: java.validateSelectedJvm,
            ensureJavaDirIsRoot: java.ensureJavaDirIsRoot,
            javaExecFromRoot: java.javaExecFromRoot,
            discoverBestJvmInstallation: java.discoverBestJvmInstallation,
            latestOpenJDK: java.latestOpenJDK,
            extractJdk: java.extractJdk,
            validateLocalFile: require('helios-core/common').validateLocalFile,
            ProcessBuilder: require(path.join(state.appJs, 'processbuilder'))
        }
        // Test hook (engine/test/a1.test.mjs): stand-ins for the download, Java and Minecraft. Off unless the tests turn it on.
        if (process.env.EMPI_ENGINE_TEST === '1' && process.env.EMPI_FAKE_RUNTIME) Object.assign(runtime, require(process.env.EMPI_FAKE_RUNTIME))
        return runtime
    }

    // ---- the operation in progress: what pause and cancel act on --------------------------------------------------------

    function newOp(serverId = null) {
        const op = { serverId, stop: null, closing: false, honored: false, journaled: false, childExit: null, killers: [] }
        op.finished = new Promise((resolve) => { op.release = () => { if (game.op === op) game.op = null; resolve() } })
        op.stopped = new Promise((_resolve, reject) => { op.abort = () => reject(new Stopped()) })
        op.stopped.catch(() => {})
        game.op = op
        return op
    }
    const checkpoint = () => { if (game.op?.stop) throw new Stopped() }
    /** Waits for something that pause or cancel can walk away from (network work: nothing is left half deleted). */
    async function abortable(promise) {
        const op = game.op
        checkpoint()
        const value = await (op ? Promise.race([promise, op.stopped]) : promise)
        checkpoint()
        return value
    }

    /** One operation at a time: an operation that is only wrapping up is waited for, anything else is "busy". */
    async function claim() {
        while (game.op?.closing) await game.op.finished
        if (BUSY.has(game.phase) || game.op) throw new EngineError('busy', 'there is already an operation in progress')
        return newOp()
    }

    function run(op, fn, code = 'unhandled', title = 'Error al iniciar') {
        Promise.resolve().then(async () => {
            try {
                checkpoint()
                await fn()
            } catch (err) {
                if (!op.stop) {
                    log().error('Unhandled error during launch/update process.', err)
                    fail(code, title, (code === 'java' && err.message) || 'Revisa el registro del launcher para ver qué pasó.')
                }
            }
            try { await conclude(op) } catch (err) { log().error('Unable to close the operation.', err) }
            op.release()
        })
    }

    /** After the work has stopped: undo it (cancel), keep it (pause), or tidy up after a failure. */
    async function conclude(op) {
        await op.childExit
        const journal = op.journaled ? pending().read(op.serverId) : null
        if (!op.stop) {
            // failed: what is half done stays as a paused download (pressing the button carries on); otherwise there is nothing to keep
            if (journal == null) return
            if (journal.fresh || journal.cleaned) await pending().settle(journal)
            else await pending().commit(op.serverId)
            await refreshPackStatus().catch(() => {})
            return
        }
        const installing = journal?.fresh === true
        if (journal != null) {
            if (op.stop === 'cancel') await pending().revert(op.serverId)
            else await pending().settle(journal)
        }
        op.honored = true
        stopSkinServer()
        game.pendingJava = null
        clearTransfer()
        if (op.stop === 'pause' && journal != null) emit('game.paused', { serverId: op.serverId, mode: journal.mode, installing })
        else emit('game.cancelled', { serverId: op.serverId, installing })
        setPhase('idle')
        await refreshPackStatus().catch((err) => log().warn('Unable to restore launch state.', err))
    }

    /** Stops the operation in progress and waits until it is over. false if it was already finishing. */
    async function interrupt(kind) {
        const op = game.op
        if (op == null || op.closing) return false
        if (op.stop !== 'cancel') op.stop = kind
        op.abort()
        for (const kill of op.killers.splice(0)) { try { kill() } catch (err) { log().debug('Unable to stop part of the operation.', err) } }
        await op.finished
        return op.honored
    }

    // the engine is closing: a download is left paused, never running on its own
    state.beforeExit = async () => { await interrupt('pause') }

    // ---- state and progress ------------------------------------------------------------------------------------------

    function setPhase(phase, mode = game.mode, extra = {}) {
        game.phase = phase
        if (phase === 'idle' && game.op) game.op.closing = true
        game.mode = phase === 'idle' ? null : mode
        emit('game.state', { phase, mode: game.mode, serverId: game.serverId, pid: game.proc?.pid ?? null, ...extra })
    }

    const detail = (stage, text) => { lastPercent = -1; emit('game.progress', { stage, text, percent: 0 }) }
    function percent(value) {
        const rounded = Math.trunc(Math.max(0, Math.min(100, Number(value) || 0)))
        if (rounded === lastPercent) return
        lastPercent = rounded
        emit('game.progress', { percent: rounded })
    }
    function transfer(received, total, bytesPerSecond = 0) {
        const now = Date.now()
        if (now - lastTransferAt < 100) return   // the classic launcher paints these every 100 ms at most
        lastTransferAt = now
        emit('game.progress', { received, total, bytesPerSecond })
    }
    const clearTransfer = () => { lastTransferAt = 0; emit('game.progress', { received: null, total: null, bytesPerSecond: null, pendingFiles: null }) }

    /** Ends an operation with a message for the player and puts the button back to what the pack needs. */
    function fail(code, title, message) {
        stopSkinServer()
        if (game.op?.stop) return false   // paused or cancelled: whatever broke, broke because it was stopped
        emit('game.failure', { code, title, message })
        if (game.proc == null) setPhase('idle')
        refreshPackStatus().catch((err) => log().warn('Unable to restore launch state after failure.', err))
        return false
    }

    async function currentServer() {
        const { ConfigManager, DistroAPI } = core()
        const distro = await DistroAPI.getDistribution()
        // Play reads the per-modpack Java and mod configuration: they must exist even if the UI never called distro.load.
        if (!state.distroSynced) { onDistroLoaded(ConfigManager, distro); state.distroSynced = true }
        const server = distro.getServerById(ConfigManager.getSelectedServer())
        return { distro, server }
    }

    async function refreshPackStatus(server = null) {
        if (!server) server = (await currentServer()).server
        if (!server) return null
        const status = await packStatus(server)
        emit('pack.status', status)
        return status
    }

    /** What the pack needs, saying so when a download of it is paused (a paused install is not installed). */
    async function packStatus(server) {
        const status = await pack().status(server)
        const id = server.rawServer.id
        const journal = game.op?.serverId === id ? null : pending().read(id)
        if (journal == null) return status
        const paused = { ...status, paused: true, modified: false, differences: [] }
        return journal.fresh ? { ...paused, installed: false, needsUpdate: false, action: 'play' } : { ...paused, needsUpdate: true, action: 'update' }
    }

    // ---- Discord ------------------------------------------------------------------------------------------------------

    function discord() {
        try { return (state.discord ??= require(path.join(state.appJs, 'discordwrapper'))) } catch (err) { log().debug('Discord RPC unavailable.', err); return null }
    }

    async function setNavigationPresence(server = null) {
        try {
            const { ConfigManager, DistroAPI } = core()
            const distro = await DistroAPI.getDistribution()
            const settings = distro?.rawDistribution?.discord
            const wrapper = discord()
            if (!wrapper || modShowsPresence) return
            if (settings == null) {
                if (hasRPC) { wrapper.shutdownRPC(); hasRPC = false }
                return
            }
            server ??= distro.getServerById(ConfigManager.getSelectedServer())
            hasRPC = wrapper.setNavigationPresence(settings, server)
        } catch (err) {
            log().debug('Unable to update Discord navigation presence.', err)
        }
    }

    /** The active mod that takes care of Discord by itself, or null. Not being able to tell counts as none. */
    function richPresenceMod(server) {
        try {
            const { ConfigManager } = core()
            const id = server.rawServer.id
            const dropins = require(path.join(state.appJs, 'dropinmodutil')).scanForDropinMods(path.join(ConfigManager.getInstanceDirectory(), id, 'mods'), server.rawServer.minecraftVersion)
            return require('../lib/richpresence').find(server.modules, ConfigManager.getModConfiguration(id)?.mods, dropins)
        } catch (err) {
            log().warn('Unable to look for Rich Presence mods.', err)
            return null
        }
    }

    function setPlayingPresence(distro, server) {
        try {
            const settings = distro?.rawDistribution?.discord
            const wrapper = discord()
            if (settings == null || !wrapper) return
            const mod = richPresenceMod(server)
            if (mod) {
                log().info(`${mod} shows this modpack on Discord: the launcher's own activity is withdrawn until the game closes.`)
                modShowsPresence = true
                wrapper.shutdownRPC()
                hasRPC = false
                return
            }
            hasRPC = wrapper.setPlayingPresence(settings, server)
        } catch (err) {
            log().debug('Unable to update Discord playing presence.', err)
        }
    }

    // ---- Java ---------------------------------------------------------------------------------------------------------

    /** The bounded Java search (lib/javascan.js): cheap local places first, then helios-core's full search with a time limit. */
    function javaScan() {
        const { ConfigManager } = core()
        const { validateSelectedJvm, discoverBestJvmInstallation, javaExecFromRoot, ensureJavaDirIsRoot } = rt()
        return createJavaScan({ java: { validateSelectedJvm, discoverBestJvmInstallation, javaExecFromRoot, ensureJavaDirIsRoot }, dataDir: ConfigManager.getDataDirectory(), log: log() })
    }

    /** Finds a compatible Java (or asks the UI to offer installing one), then continues with the launch. */
    async function scanJava(server, { installed = false } = {}) {
        const { ConfigManager } = core()
        const options = javaReq.requirement(server)
        detail('java-scan', TEXT.checkingJava)
        const jvm = await abortable(javaScan().find(options.supported, { onSlow: () => detail('java-scan', TEXT.searchingJava) }))
        if (jvm == null && !installed && autoJavaOn()) {
            // the modpack says which Java it needs and this PC has none that fits: fetch exactly that one now, with no question first
            try {
                await downloadJava(server)
            } catch (err) {
                log().error('Java installation failed.', err)
                return fail('java', 'No se pudo instalar Java', `${err.message || 'Revisa el registro del launcher para ver qué pasó.'} Puedes instalarlo desde Ajustes > Java.`)
            }
            return scanJava(server, { installed: true })
        }
        if (jvm == null) {
            game.pendingJava = { serverId: server.rawServer.id }
            setPhase('idle')
            emit('game.needJava', { serverId: server.rawServer.id, suggestedMajor: options.suggestedMajor, distribution: options.distribution || null })
            return false
        }
        const javaExec = rt().javaExecFromRoot(jvm.path)
        ConfigManager.setJavaExecutable(server.rawServer.id, javaExec)
        ConfigManager.save()
        emit('config.changed', { serverId: server.rawServer.id, key: 'javaExecutable', value: javaExec })
        return pipeline({ login: true })
    }

    /** "Instalar Java automáticamente" (Ajustes > Java, on by default): the launcher fetches the Java a modpack needs instead of asking first. */
    function autoJavaOn() {
        try { return JSON.parse(fsSync.readFileSync(path.join(core().ConfigManager.getLauncherDirectory(), 'native-ui.json'), 'utf8')).autoJava !== false } catch { return true }
    }

    async function serverFor(serverId) {
        const { distro, server } = await currentServer()
        return serverId ? distro.getServerById(serverId) : server
    }

    /** The modpack now launches with this Java. */
    function pointAtJava(server, exec) {
        const { ConfigManager } = core()
        ConfigManager.setJavaExecutable(server.rawServer.id, exec)
        ConfigManager.save()
        emit('config.changed', { serverId: server.rawServer.id, key: 'javaExecutable', value: exec })
    }

    /** The launcher's own Java folders of this major that are older than the one just installed: nothing needs them any more. */
    function forgetOlderJava(dataDir, major, keepExec) {
        const dir = path.join(dataDir, 'runtime', process.arch)
        let names = []
        try { names = fsSync.readdirSync(dir).filter((name) => name.endsWith('.installed')) } catch { return }
        for (const name of names) {
            try {
                const marker = path.join(dir, name)
                const info = JSON.parse(fsSync.readFileSync(marker, 'utf8'))
                if (info.major !== major || info.exec === keepExec) continue
                const root = rt().ensureJavaDirIsRoot(info.exec)
                if (root.startsWith(dir + path.sep)) fsSync.rmSync(root, { recursive: true, force: true })
                fsSync.rmSync(marker, { force: true })
            } catch (err) { log().warn('Unable to remove an old Java.', err) }   // in use, or already gone: it stays, nothing depends on it
        }
    }

    /**
     * Installs the Java a modpack needs: exactly its major (never "the newest"), the newest patch of it, into the launcher's own runtime folder,
     * and points the modpack at it. If that very build is already there it is reused, so updating an up-to-date Java costs nothing.
     * @returns {Promise<{ exec: string, reused: boolean, major: number }>}
     */
    async function downloadJava(server) {
        const { ConfigManager } = core()
        const options = javaReq.requirement(server)
        detail('java-download', TEXT.javaPrepare)
        const asset = await abortable(rt().latestOpenJDK(options.suggestedMajor, ConfigManager.getDataDirectory(), options.distribution))
        if (asset == null) throw new Error('No se encontró una distribución de OpenJDK.')
        const marker = `${asset.path}.installed`
        try {
            const info = JSON.parse(fsSync.readFileSync(marker, 'utf8'))
            if (info.exec && fsSync.existsSync(info.exec)) {
                pointAtJava(server, info.exec)
                emit('game.progress', { stage: 'java-installed', text: TEXT.javaCurrent, percent: 100 })
                return { exec: info.exec, reused: true, major: options.suggestedMajor }
            }
        } catch { /* this build is not installed yet */ }

        let received = 0
        const started = Date.now()
        await fetchFile(asset.url, asset.path, ({ transferred }) => {
            received = transferred
            transfer(transferred, asset.size, transferred / Math.max((Date.now() - started) / 1000, 0.1))
            percent(Math.trunc((transferred / asset.size) * 100))
        })
        percent(100)

        if (received !== asset.size) {
            log().warn(`Java Download: Expected ${asset.size} bytes but received ${received}`)
            if (!await rt().validateLocalFile(asset.path, asset.algo, asset.hash)) {
                throw new Error('El JDK descargado no coincide con su huella: el archivo puede estar dañado.')
            }
        }

        clearTransfer()
        detail('java-extract', TEXT.extractingJava)
        checkpoint()
        const javaExec = await rt().extractJdk(asset.path)
        checkpoint()
        fsSync.writeFileSync(marker, JSON.stringify({ exec: javaExec, major: options.suggestedMajor }))
        fsSync.rmSync(asset.path, { force: true })   // the archive is not needed once it is extracted (it was left there, 200 MB each)
        forgetOlderJava(ConfigManager.getDataDirectory(), options.suggestedMajor, javaExec)
        pointAtJava(server, javaExec)
        emit('game.progress', { stage: 'java-installed', text: TEXT.javaInstalled, percent: 100 })
        return { exec: javaExec, reused: false, major: options.suggestedMajor }
    }

    /** helios-core's downloadFile cannot be stopped; this one can (the half-downloaded archive is removed). */
    async function fetchFile(url, target, onProgress) {
        const op = game.op
        if (op == null) return rt().downloadFile(url, target, onProgress)
        const got = require('got')
        const { pipeline: pipe } = require('stream/promises')
        fsSync.mkdirSync(path.dirname(target), { recursive: true })
        for (let attempt = 1; ; attempt++) {
            checkpoint()
            const source = got.stream(url)
            op.killers.push(() => source.destroy(new Stopped()))
            source.on('downloadProgress', onProgress)
            try {
                await pipe(source, fsSync.createWriteStream(target))
                checkpoint()
                return
            } catch (err) {
                if (op.stop || attempt >= 4) { fsSync.rmSync(target, { force: true }); throw op.stop ? new Stopped() : err }
                log().warn('Java download failed, retrying.', err)
            }
        }
    }

    /**
     * Ajustes > Java, "Instalar": a Java that fits the modpack, from this PC if there is one, otherwise fetched. update = fetch the newest patch
     * of the major even if one fits already.
     */
    async function ensureJava(server, { update = false } = {}) {
        const options = javaReq.requirement(server)
        if (!update) {
            detail('java-scan', TEXT.checkingJava)
            const jvm = await abortable(javaScan().find(options.supported, { onSlow: () => detail('java-scan', TEXT.searchingJava) }))
            if (jvm != null) {
                const exec = rt().javaExecFromRoot(jvm.path)
                pointAtJava(server, exec)
                emit('game.progress', { stage: 'java-installed', text: TEXT.javaCurrent, percent: 100 })
                return { exec, reused: true, major: options.suggestedMajor }
            }
        }
        return downloadJava(server)
    }

    // ---- the pipeline (dlAsync) ---------------------------------------------------------------------------------------

    // verifyOnly: "Verificar y reparar": every file is checked against the index and only the ones that are wrong or missing are fetched again.
    // Nothing is cleaned or removed first (that is what update and restore do), so it is light, and the player's own files are never touched.
    async function pipeline({ login = true, restoring = false, protectedDifferences = null, cleanProtected = false, verifyOnly = false }) {
        const { ConfigManager, DistroAPI } = core()
        const PackIntegrity = require(path.join(state.appJs, 'packintegrity'))
        let snapshot = null

        detail('refresh', login ? TEXT.loadingServer : restoring ? TEXT.preparingRestore : TEXT.checkingUpdate)

        let distro
        try {
            distro = await abortable(refreshWithoutCache(DistroAPI))
            onDistroLoaded(ConfigManager, distro)
            state.distroSynced = true
            emit('distro.refreshed', describeDistribution(ConfigManager, distro))
        } catch (err) {
            log().error('Unable to refresh distribution index.', err)
            return fail('distribution', 'Algo se rompió', 'No pude cargar la lista de modpacks. Revisa tu internet y vuelve a intentarlo.')
        }

        const serv = distro.getServerById(ConfigManager.getSelectedServer())
        if (serv == null) return fail('distribution', 'Algo se rompió', 'No pude cargar la lista de modpacks. Revisa tu internet y vuelve a intentarlo.')
        game.serverId = serv.rawServer.id
        const id = serv.rawServer.id
        const op = game.op
        op.serverId = id
        const fingerprint = getServerPackFingerprint(serv)
        await pending().settleStale()
        const paused = pending().read(id)
        const fresh = paused ? paused.fresh : !(await pack().hasInstallation(serv))

        if (login) {
            const installed = await pack().readState(serv)
            if (installed != null && installed.fingerprint !== fingerprint) cleanProtected = true
        }

        // "Who plays" is the offline player when one is in use, otherwise the selected Microsoft account.
        if (login && currentAccount(ConfigManager) == null) {
            return fail('no_account', 'Falta tu cuenta', 'Inicia sesión con tu cuenta de Minecraft, o escoge jugar sin conexión, y ahora sí a jugar.')
        }

        if (await pack().hasInstallation(serv)) {
            try {
                detail('protect', TEXT.protecting)
                snapshot = await pack().backupPersonalFiles(serv)
                // what a paused session already downloaded is not the player's: restoring it after this one would bring back half files
                if (snapshot != null && paused != null) {
                    const ours = new Set(paused.placed)
                    snapshot.entries = snapshot.entries.filter((e) => !ours.has(`i/${e.relativePath.split(path.sep).join('/')}`))
                }
            } catch (err) {
                log().error('Unable to protect personal configuration files before repair.', err)
                return fail('protect', 'No se pudo preparar la comprobación', 'No pude poner a salvo tus configuraciones, así que no toqué nada.')
            }
        }
        const restoreSnapshot = async (why) => {
            await pack().restorePersonalFiles(snapshot).catch((err) => log().error(`Unable to restore personal files after ${why}.`, err))
            snapshot = null
        }

        // the journal starts before anything is changed. A quick Play on an installed pack only needs one if it turns out it has to download.
        let journal = null
        const openJournal = async () => {
            journal = await pending().open(id, { mode: verifyOnly ? 'verify' : restoring ? 'restore' : login ? 'play' : 'update', fingerprint, fresh })
            op.journaled = true
            journal.snapshot = snapshot
            pending().write(journal)
        }
        if (!login || cleanProtected || fresh || paused != null) await openJournal()
        checkpoint()

        // a resumed download already cleaned: cleaning again would throw away what it had fetched (unless the pack changed meanwhile)
        if (cleanProtected && (!journal.cleaned || journal.fingerprint !== fingerprint)) {
            try {
                detail('clean', restoring ? TEXT.cleaningRestore : TEXT.cleaning)
                if (!journal.cleaned) await pending().hold(journal)
                const only = restoring && !journal.cleaned ? protectedDifferences : null
                journal.cleaned = true
                journal.fingerprint = fingerprint
                pending().write(journal)
                await PackIntegrity.cleanProtectedContent(ConfigManager.getInstanceDirectory(), id, only)
                await PackIntegrity.removeManifest(ConfigManager.getInstanceDirectory(), id)
            } catch (err) {
                log().error('Unable to clean protected modpack folders.', err)
                await restoreSnapshot('cleanup failure')
                await pending().revert(id).catch((error) => log().error('Unable to undo the cleanup.', error))
                return fail('clean', 'No se pudo restaurar la versión', 'Cierra Minecraft y cualquier programa que esté usando los archivos del modpack, y vuelve a intentarlo.')
            }
        }

        checkpoint()
        detail('verify', login ? TEXT.wait : restoring ? TEXT.verifyingRestore : TEXT.verifyingInstalled)

        const repair = new (rt().FullRepair)(
            ConfigManager.getCommonDirectory(), ConfigManager.getInstanceDirectory(), ConfigManager.getLauncherDirectory(),
            ConfigManager.getSelectedServer(), DistroAPI.isDevMode()
        )
        let receiverDestroyed = false
        const destroyReceiver = () => {
            if (receiverDestroyed) return
            receiverDestroyed = true
            try { repair.destroyReceiver() } catch (err) { log().debug('Repair receiver was already closed.', err) }
        }
        repair.spawnReceiver()
        const receiver = repair.childProcess
        receiver.on('error', (err) => log().error('Error during pack repair', err))
        receiver.on('close', (code) => { if (code !== 0 && !op.stop) log().error(`Full Repair Module exited with code ${code}, assuming error.`) })
        op.childExit = new Promise((resolve) => receiver.once('exit', () => resolve()))
        op.killers.push(() => receiver.kill())
        // helios-core never settles its promise if the receiver dies without answering
        const died = op.childExit.then(() => { throw new Error('the repair process ended unexpectedly') })
        died.catch(() => {})

        log().info('Validating files.')
        detail('verify', login ? TEXT.validating : restoring ? TEXT.comparingRestore : TEXT.comparing)
        clearTransfer()
        let invalidFileCount = 0
        try {
            invalidFileCount = await abortable(Promise.race([repair.verifyFiles((p) => percent(p)), died]))
            percent(100)
        } catch (err) {
            destroyReceiver()
            if (op.stop) await op.childExit
            await restoreSnapshot('validation failure')
            log().error('Error during file validation.', err)
            return fail('verify', 'Error al verificar los archivos', err.displayable || 'Revisa el registro del launcher para ver qué pasó.')
        }

        if (invalidFileCount > 0) {
            log().info('Downloading files.')
            detail('download', login ? TEXT.downloading : restoring ? TEXT.downloadingRestore : TEXT.downloadingUpdate)
            emit('game.progress', { pendingFiles: invalidFileCount })
            try {
                if (journal == null) await openJournal()
                checkpoint()
                await abortable(Promise.race([repair.download((p, t) => {
                    if (op.stop) return
                    if (t != null) transfer(t.received, t.total, t.bytesPerSecond)
                    percent(p)
                }), died]))
                percent(100)
            } catch (err) {
                destroyReceiver()
                if (op.stop) await op.childExit
                await restoreSnapshot('download failure')
                log().error('Error during file download.', err)
                return fail('download', 'Error al descargar archivos', err.displayable || 'Revisa el registro del launcher para ver qué pasó.')
            }
        } else {
            log().info('No invalid files, skipping download.')
            percent(100)
        }

        destroyReceiver()
        checkpoint()

        if (snapshot != null) {
            try {
                detail('restore-personal', TEXT.recovering)
                await pack().restorePersonalFiles(snapshot)
            } catch (err) {
                log().error('Unable to restore personal configuration files.', err)
                return fail('restore-personal', 'La versión fue reparada, pero ocurrió un problema con tus configuraciones', 'Revisa el registro del launcher antes de volver a abrir Minecraft.')
            } finally {
                snapshot = null
            }
        }

        try {
            await pack().writeState(serv)
        } catch (err) {
            log().warn('Unable to save the installed pack marker.', err)
        }
        // the download is complete: from here on, cancelling only means "do not open the game"
        await pending().commit(id)
        checkpoint()

        if (!login) {
            clearTransfer()
            setPhase('idle')
            emit('game.done', { mode: verifyOnly ? 'verify' : restoring ? 'restore' : 'update', changed: invalidFileCount > 0, repaired: invalidFileCount })
            await refreshPackStatus(serv).catch(() => {})
            return true
        }

        detail('prepare', TEXT.preparingLaunch)
        clearTransfer()
        percent(100)

        let modLoaderData
        let versionData
        try {
            const mojang = new (rt().MojangIndexProcessor)(ConfigManager.getCommonDirectory(), serv.rawServer.minecraftVersion)
            const distribution = new (rt().DistributionIndexProcessor)(ConfigManager.getCommonDirectory(), distro, serv.rawServer.id)
            modLoaderData = await abortable(distribution.loadModLoaderVersionJson(serv))
            versionData = await abortable(mojang.getVersionJson())
        } catch (err) {
            log().error('Unable to prepare Minecraft metadata.', err)
            return fail('metadata', 'Error al iniciar', 'Revisa el registro del launcher para ver qué pasó.')
        }

        const authUser = currentAccount(ConfigManager)
        if (authUser == null) return fail('no_account', 'Falta tu cuenta', 'Inicia sesión con tu cuenta de Minecraft, o escoge jugar sin conexión, y ahora sí a jugar.')
        log().info(`Sending ${authUser.type === 'offline' ? 'offline player' : 'selected account'} (${authUser.displayName}) to ProcessBuilder.`)
        const pb = new (rt().ProcessBuilder)(serv, versionData, modLoaderData, authUser, appVersion())
        if (authUser.type === 'offline') await abortable(attachSkin(pb, authUser, ConfigManager.getLauncherDirectory()))
        checkpoint()
        detail('launch', TEXT.launching)

        return spawnGame(pb, distro, serv)
    }

    /**
     * An offline player that chose a skin: a small local server answers the game's skin lookup with it, and a Java agent
     * (authlib-injector, pinned by hash in lib/skin.js) points the game at that server. Both exist only for this launch. If anything
     * about it fails the game still starts, with the default skin, and the player is told why.
     */
    async function attachSkin(pb, authUser, dir) {
        const saved = offlineLib.read(dir)
        if (!saved || !saved.skin) return
        try {
            detail('skin', 'Preparando tu skin...')
            const skin = await skinLib.fetchSkin(dir, saved.skin.id)   // in the cache after the first time: no network
            const injector = await skinLib.ensureInjector(dir)
            skinServer = await startSkinServer({ name: authUser.displayName, uuid: authUser.uuid, png: fsSync.readFileSync(skin.png), model: saved.skin.model || skin.model })
            pb.extraJvmArgs.push(`-javaagent:${injector}=${skinServer.url}`, '-Dauthlibinjector.noLogFile')
        } catch (err) {
            stopSkinServer()
            log().warn('The skin was not applied.', err)
            emit('game.notice', { level: 'warning', text: `No pude preparar tu skin (${err.message}). Por esta vez juegas con la de siempre.` })
        }
    }

    function spawnGame(pb, distro, serv) {
        let loadComplete = false
        let child = null

        const onGameError = (data) => {
            if (String(data).trim().includes('Could not find or load main class net.minecraft.launchwrapper.Launch')) {
                log().error('Game launch failed, LaunchWrapper was not downloaded properly.')
                emit('game.failure', {
                    code: 'launchwrapper', title: 'Error al iniciar',
                    message: 'El archivo principal, LaunchWrapper, no se bajó bien. Apaga tantito tu antivirus y vuelve a abrir el juego.'
                })
            }
        }
        const onLoadComplete = () => {
            if (loadComplete || game.proc == null) return
            loadComplete = true
            if (game.fallbackTimer != null) { clearTimeout(game.fallbackTimer); game.fallbackTimer = null }
            child.stdout.removeListener('data', onOutput)
            child.stderr.removeListener('data', onGameError)
            child.stdout.resume()
            child.stderr.resume()
            if (game.stopping == null) setPhase('running', 'play', { pid: child.pid })
        }
        const start = Date.now()
        const onOutput = (data) => {
            if (!GAME_LAUNCH_REGEX.test(String(data).trim())) return
            const elapsed = Date.now() - start
            if (elapsed < MIN_LINGER) setTimeout(onLoadComplete, MIN_LINGER - elapsed)
            else onLoadComplete()
        }

        try {
            child = pb.build()
            game.proc = child
            if (game.op) game.op.closing = true   // the game exists now: cancelling means closing it (stopGame)
            game.stopRequested = false
            state.keepAlive.add('game')
            playtime.start(game.serverId)
            try { gameproc.remember(core().ConfigManager.getLauncherDirectory(), { pid: child.pid, exe: child.spawnfile, serverId: game.serverId }) } catch (err) { log().warn('Unable to record the game process.', err) }

            // build() has just put the pack's mods into the instance's mods folder (Forge/NeoForge 1.20.3+), after the integrity
            // manifest was written. Record what the launcher itself placed, or the next check reports every mod as "added".
            pack().writeState(serv).catch((err) => log().warn('Unable to refresh the integrity manifest after syncing mods.', err))

            child.stdout.on('data', onOutput)
            child.stderr.on('data', onGameError)
            setPlayingPresence(distro, serv)

            child.once('error', (err) => {
                log().error('Minecraft process error.', err)
                if (game.stopRequested) finalizeGame(child, 'stop error')
            })
            child.once('close', (code, signal) => {
                log().info('Minecraft exited.', { code, signal, stopRequested: game.stopRequested })
                const stopped = game.stopRequested
                finalizeGame(child, stopped ? 'was stopped' : 'exited', { code, signal, stopped })
            })

            // Some modern loaders no longer print the original Helios startup lines: a process that stays alive is loaded.
            game.fallbackTimer = setTimeout(onLoadComplete, Math.max(MIN_LINGER + 1500, 6500))
            emit('game.progress', { stage: 'launched', text: TEXT.enjoy })
            setPhase('launching', 'play', { pid: child.pid })
            return true
        } catch (err) {
            log().error('Error during launch', err)
            game.proc = null
            state.keepAlive.delete('game')
            return fail('launch', 'Error al iniciar', 'Revisa el registro del launcher para ver qué pasó.')
        }
    }

    function finalizeGame(child, source, exit = null) {
        if (child != null) {
            if (finalized.has(child)) return
            finalized.add(child)
        }
        log().info(`Restoring launcher after Minecraft ${source}.`)
        playtime.stop()
        stopSkinServer()
        try { gameproc.forget(core().ConfigManager.getLauncherDirectory()) } catch (err) { log().warn('Unable to forget the game process.', err) }
        if (game.fallbackTimer != null) { clearTimeout(game.fallbackTimer); game.fallbackTimer = null }
        if (child == null || game.proc === child) game.proc = null
        game.stopRequested = false
        state.keepAlive.delete('game')
        clearTransfer()
        setPhase('idle')
        state.lastExit = { ...(exit || { code: null, signal: null, stopped: source.includes('stop') }), serverId: game.serverId, at: Date.now() }
        emit('game.exit', exit || { code: null, signal: null, stopped: source.includes('stop') })
        // Same grace period as the classic launcher before it re-reads the pack, so files the game just wrote are settled.
        setTimeout(() => refreshPackStatus().catch((err) => log().warn('Unable to restore launch state.', err)), 900)
        modShowsPresence = false
        setNavigationPresence()
    }

    /** A Minecraft that an earlier session opened and is still running counts as running: it is never opened twice. */
    let adoption = null
    function adoptRunningGame() {
        return (adoption ??= (async () => {
            const record = await gameproc.recall(core().ConfigManager.getLauncherDirectory())
            if (record == null || game.proc != null) return
            const child = gameproc.adopt(record.pid)
            game.proc = child
            game.serverId = record.serverId
            game.stopRequested = false
            state.keepAlive.add('game')
            playtime.start(record.serverId)
            child.once('close', () => finalizeGame(child, game.stopRequested ? 'was stopped' : 'exited', { code: null, signal: null, stopped: game.stopRequested }))
            setPhase('running', 'play', { pid: child.pid })
        })().catch((err) => log().warn('Unable to look for a running game.', err)))
    }

    /**
     * Asks Minecraft to close so it saves; only the process this launcher opened. It is never forced unless the player said so (`force`):
     * if it does not close, the answer is { unresponsive: true } and the game keeps counting as running.
     */
    function stopGame(force = false) {
        const child = game.proc
        if (child == null) return refreshPackStatus().catch(() => {}).then(() => ({ stopped: false }))
        return (game.stopping ??= (async () => {
            game.stopRequested = true
            setPhase('stopping', 'play', { pid: child.pid })
            emit('game.progress', { stage: 'stop', text: TEXT.stopping, percent: 0 })
            const result = await gameproc.terminate(child, { force, gracefulMs: Number(process.env.EMPI_STOP_GRACE_MS) || 15000 })
            if (!result.gone && !finalized.has(child)) {
                log().warn('Minecraft has not closed; waiting for the player to decide.', { forced: result.forced })
                game.stopRequested = false
                setPhase('running', 'play', { pid: child.pid })
                return { stopped: false, unresponsive: true }
            }
            // the process's own 'close' usually gets here first; this covers one that never reports it
            await new Promise((resolve) => setTimeout(resolve, 300))
            finalizeGame(child, 'was stopped')
            return { stopped: true, forced: result.forced }
        })().finally(() => { game.stopping = null }))
    }

    // ---- methods ------------------------------------------------------------------------------------------------------

    handlers.set('game.status', async () => {
        await adoptRunningGame()
        let paused = []
        try { paused = pending().list().filter((j) => j.serverId !== game.op?.serverId).map((j) => ({ serverId: j.serverId, mode: j.mode, installing: j.fresh })) } catch (err) { log().warn('Unable to list paused downloads.', err) }
        return { phase: game.phase, mode: game.mode, serverId: game.serverId, pid: game.proc?.pid ?? null, pendingJava: game.pendingJava, paused }
    })
    handlers.set('stats.playtime', async ({ serverId, days } = {}) => playtime.summary(typeof serverId === 'string' && serverId ? serverId : null, Math.min(366, Math.max(1, Number(days) || 7))))

    handlers.set('pack.status', async ({ id } = {}) => {
        const server = id ? (await core().DistroAPI.getDistribution()).getServerById(id) : (await currentServer()).server
        if (!server) throw new EngineError('no_server', 'no modpack is selected')
        return packStatus(server)
    })

    /**
     * mode: 'auto' (what the pack needs, like the classic button), 'install' (download, never launch), 'play', 'update', 'restore' or 'verify' (check every file, fetch only the bad ones).
     * 'auto' on a modpack that is not installed installs it and does not launch. With a paused download, this resumes it.
     * Returns as soon as the operation is accepted; everything after that is events.
     */
    async function start(mode) {
        const { server } = await currentServer()
        if (!server) throw new EngineError('no_server', 'no modpack is selected')
        const blocked = state.notices && state.notices.gateFor(server.rawServer.id, require('./distro').isWhitelisted(server.rawServer))
        if (blocked) throw new EngineError('blocked', blocked)
        const op = game.op
        const id = server.rawServer.id
        op.serverId = id
        game.serverId = id
        game.pendingJava = null

        const status = await pack().status(server)
        const journal = pending().read(id)
        let chosen = mode === 'auto' ? status.action : mode
        if (journal != null) chosen = journal.mode === 'restore' ? 'restore' : journal.mode === 'verify' ? 'verify' : 'update'
        else {
            // "verify" only makes sense for an installed pack that is up to date; otherwise what it needs (install, update, restore) is what runs
            if (chosen === 'verify' && (!status.installed || status.action !== 'play')) chosen = status.installed ? status.action : 'update'
            if (mode === 'auto' && !status.installed && chosen === 'play') chosen = 'install'
            if (mode === 'install' && status.installed && status.action === 'play') return { started: false, reason: 'installed' }
        }

        if (chosen === 'restore') {
            setPhase('restoring', 'restore')
            run(op, () => pipeline({ login: false, restoring: true, cleanProtected: true, protectedDifferences: [...status.differences] }))
            return { started: true, mode: 'restore' }
        }
        if (chosen === 'verify') {
            setPhase('updating', 'verify')
            run(op, () => pipeline({ login: false, verifyOnly: true }))
            return { started: true, mode: 'verify' }
        }
        if (chosen === 'update' || chosen === 'install') {
            setPhase('updating', 'update')
            // a paused Play that had not needed to clean resumes without cleaning
            run(op, () => pipeline({ login: false, cleanProtected: journal == null || journal.cleaned || journal.mode !== 'play' || status.needsUpdate }))
            return { started: true, mode: chosen }
        }

        const verdict = await pack().verifyBeforeLaunch(server)
        if (!verdict.ok) {
            emit('pack.status', { ...status, modified: true, action: 'restore', differences: verdict.differences })
            return { started: false, reason: 'modified', differences: verdict.differences }
        }
        if (verdict.warning) emit('game.notice', { level: 'warning', text: verdict.warning })

        setPhase('launching', 'play')
        run(op, async () => {
            const { ConfigManager } = core()
            const jExe = ConfigManager.getJavaExecutable(server.rawServer.id)
            if (jExe == null) return scanJava(server)
            const details = await abortable(javaScan().validate(rt().ensureJavaDirIsRoot(jExe), javaReq.requirement(server).supported))
            if (details != null) {
                log().info('Jvm Details', details)
                return pipeline({ login: true })
            }
            return scanJava(server)
        })
        return { started: true, mode: 'play' }
    }

    async function startGame(mode) {
        await adoptRunningGame()
        if (game.phase === 'running' || game.proc != null) throw new EngineError('running', 'Minecraft is already running')
        const op = await claim()
        let accepted = false
        try {
            const result = await start(mode)
            accepted = result.started === true
            return result
        } finally {
            if (!accepted) op.release()
        }
    }

    handlers.set('game.start', async ({ mode = 'auto' } = {}) => startGame(mode))

    /** Stops the download or the launch and undoes what that download put. Also discards a paused one. */
    async function cancel(serverId = null) {
        await adoptRunningGame()
        if (game.op && !game.op.closing) {
            if (serverId && game.op.serverId && game.op.serverId !== serverId) throw new EngineError('busy', 'Hay otra descarga en marcha; cancélala o páusala primero.')
            return { cancelled: await interrupt('cancel') }
        }
        if (game.proc != null) {
            if (game.phase !== 'launching') return { cancelled: false }
            return { cancelled: (await stopGame()).stopped }
        }
        const id = serverId || core().ConfigManager.getSelectedServer()
        if (pending().read(id) == null) { game.pendingJava = null; return { cancelled: false } }
        const op = await claim()
        try {
            op.serverId = id
            await pending().settleStale()
            const installing = pending().read(id).fresh
            await pending().revert(id)
            emit('game.cancelled', { serverId: id, installing })
        } finally {
            op.release()
        }
        await refreshPackStatus().catch(() => {})
        return { cancelled: true }
    }

    handlers.set('game.cancel', async ({ serverId } = {}) => cancel(serverId))

    handlers.set('game.pause', async () => {
        const op = game.op
        // only a download can be paused; a Java setup or a launch that has not downloaded anything is simply stopped
        const paused = (await interrupt('pause')) && pending().read(op.serverId) != null
        return { paused }
    })

    handlers.set('game.resume', async ({ serverId } = {}) => {
        const { ConfigManager } = core()
        const id = serverId || ConfigManager.getSelectedServer()
        if (pending().read(id) == null) throw new EngineError('nothing_paused', 'No hay ninguna descarga en pausa.')
        if (id !== ConfigManager.getSelectedServer()) {
            if (game.op && !game.op.closing) throw new EngineError('busy', 'there is already an operation in progress')
            ConfigManager.setSelectedServer(id)
            ConfigManager.save()
        }
        return startGame('auto')
    })

    /**
     * With a pending offer from game.needJava (no params): fetch the JDK, then carry on with the launch.
     * With { serverId, update? } (Ajustes > Java): install or update the Java of that modpack, with no launch. Progress goes out as game.progress
     * with mode "java", and java.installed says when it is done.
     */
    handlers.set('java.install', async ({ serverId, update = false } = {}) => {
        await adoptRunningGame()
        const standalone = game.pendingJava == null || Boolean(serverId)
        if (standalone && (game.phase === 'running' || game.proc != null)) throw new EngineError('running', 'Minecraft is already running')
        const op = await claim()
        let accepted = false
        try {
            if (standalone) {
                const target = await serverFor(serverId)
                if (!target) throw new EngineError('no_server', 'no modpack is selected')
                op.serverId = game.serverId = target.rawServer.id
                game.pendingJava = null   // an old offer no longer applies: this one is for the modpack the player chose
                setPhase('updating', 'java')
                run(op, async () => {
                    const result = await ensureJava(target, { update })
                    emit('java.installed', { serverId: target.rawServer.id, major: result.major, reused: result.reused, exec: result.exec })
                    setPhase('idle')
                }, 'java', 'Error al instalar Java')
                accepted = true
                return { started: true, standalone: true }
            }
            const { server } = await currentServer()
            if (!server) throw new EngineError('no_server', 'no modpack is selected')
            op.serverId = server.rawServer.id
            game.pendingJava = null
            setPhase('launching', 'play')
            run(op, async () => {
                await downloadJava(server)
                await scanJava(server)
            }, 'java', 'Error al instalar Java')
            accepted = true
            return { started: true }
        } finally {
            if (!accepted) op.release()
        }
    })

    /**
     * Which Java a modpack needs and which one it uses now: { serverId, required: { major, supported, distribution, source }, current: null | { path, ok, version },
     * found: null | { path, version }, autoInstall }. "found" is a Java on this PC (in the cheap places) that fits, whether the modpack uses it or not.
     */
    handlers.set('java.check', async ({ serverId } = {}) => {
        const { ConfigManager } = core()
        const target = await serverFor(serverId)
        if (!target) throw new EngineError('no_server', 'no modpack is selected')
        const id = target.rawServer.id
        const options = javaReq.requirement(target)
        const scan = javaScan()
        const version = (details) => (details && (details.semverStr || (details.semver && details.semver.version))) || null
        const exec = ConfigManager.getJavaExecutable(id)
        let current = null
        if (exec) {
            const details = await scan.validate(rt().ensureJavaDirIsRoot(exec), options.supported)
            current = { path: exec, ok: details != null, version: version(details) }
        }
        let found = null
        if (!current || !current.ok) {
            const best = await scan.quick(options.supported)
            if (best) found = { path: rt().javaExecFromRoot(best.path), version: version(best) }
        }
        return { serverId: id, required: { major: options.suggestedMajor, supported: options.supported, distribution: options.distribution || null, source: options.source }, current, found, autoInstall: autoJavaOn() }
    })

    /** The player declined the offer (or will install Java themselves). */
    handlers.set('java.dismiss', async () => {
        game.pendingJava = null
        await refreshPackStatus().catch(() => {})
        return { dismissed: true }
    })

    // With a download or a launch in progress and no game yet, "stop" means cancel it.
    handlers.set('game.stop', async ({ force = false } = {}) => {
        await adoptRunningGame()
        if (game.proc == null && game.op && !game.op.closing) return { stopped: (await cancel()).cancelled }
        return stopGame(force === true)
    })

    // Test hook (engine/test/lifecycle.mjs): runs the real launch bookkeeping around a stand-in process instead of Minecraft,
    // so start-up detection, stopping and crashes can be tested without a 1.2 GB pack and an account. Off unless the tests turn it on.
    if (process.env.EMPI_ENGINE_TEST === '1') {
        handlers.set('test.spawnFake', async ({ script }) => {
            const { distro, server } = await currentServer()
            const pb = { build: () => childProcess.spawn(process.execPath, ['-e', script], { env: { ...process.env, ELECTRON_RUN_AS_NODE: '1' } }) }
            setPhase('launching', 'play')
            return { ok: spawnGame(pb, distro, server) }
        })
    }

    handlers.set('discord.navigation', async ({ id } = {}) => {
        const { DistroAPI } = core()
        const server = id ? (await DistroAPI.getDistribution()).getServerById(id) : null
        await setNavigationPresence(server)
        return { ok: true }
    })
}

module.exports = { register }
