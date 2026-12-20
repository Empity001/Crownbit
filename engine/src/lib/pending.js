/**
 * The journal of a download that has not finished: what it put on this PC and what it took away, so that it can be paused (kept),
 * resumed, or cancelled (undone) without ever touching anything the download did not put there.
 *
 * It lives inside the instance (<instance>/.crownbit/pendiente.json, plus anterior/ with the mods an update removed), so it survives
 * the engine being closed or killed, and goes away with "quitar de mi PC".
 *
 * Files are named "i/<path inside the instance>" or "c/<path inside common>". A session lists both folders when it starts (`before`);
 * when it ends, whatever is there now and was not then is what the download put (`placed`). Worlds, screenshots and the launcher's own
 * folder are never listed, so they can never be deleted from here.
 */
const fs = require('fs-extra')
const path = require('path')

const FILE = 'pendiente.json'
const HOLD = 'anterior'
const NEVER = new Set(['saves', 'screenshots', '.crownbit', '.empilauncher'])

/** Every file under root (relative, with "/"). Links are listed and never followed. */
async function walk(root, skipTop = null, prefix = '', out = []) {
    let entries
    try { entries = await fs.readdir(path.join(root, prefix), { withFileTypes: true }) } catch (err) { if (err.code === 'ENOENT' || err.code === 'ENOTDIR') return out; throw err }
    for (const entry of entries) {
        if (prefix === '' && skipTop && skipTop.has(entry.name.toLowerCase())) continue
        const relative = prefix ? `${prefix}/${entry.name}` : entry.name
        if (entry.isDirectory()) await walk(root, skipTop, relative, out)
        else out.push(relative)
    }
    return out
}

const readText = (file) => { try { return fs.readFileSync(file, 'utf8') } catch { return null } }

function createPending({ instanceDir, markerDir, commonDir, protectedRoots, restorePersonal, log }) {
    const root = (id) => path.join(instanceDir(), id)
    // the instance's marker folder is whatever the integrity module says it is (it owns its name)
    const fileOf = (id) => path.join(markerDir(id), FILE)
    const holdOf = (id) => path.join(markerDir(id), HOLD)
    const manifestOf = (id) => path.join(markerDir(id), 'integrity.json')
    const provisionOf = (id) => path.join(root(id), '.empi-provisioned.json')

    function read(id) {
        if (!id) return null
        try { return JSON.parse(fs.readFileSync(fileOf(id), 'utf8')) } catch { return null }
    }

    /** Written whole or not at all. */
    function write(journal) {
        const file = fileOf(journal.serverId)
        fs.ensureDirSync(path.dirname(file))
        fs.writeFileSync(`${file}.tmp`, JSON.stringify(journal))
        fs.renameSync(`${file}.tmp`, file)
    }

    function list() {
        let ids = []
        try { ids = fs.readdirSync(instanceDir()) } catch { return [] }
        return ids.map(read).filter(Boolean)
    }

    async function listFiles(id) {
        const inside = await walk(root(id), NEVER)
        const shared = await walk(commonDir())
        return [...inside.map((f) => `i/${f}`), ...shared.map((f) => `c/${f}`)]
    }

    /** Starts a session: a new journal, or the one that was paused. Call it before the download changes anything. */
    async function open(serverId, { mode, fingerprint, fresh }) {
        const journal = read(serverId) || {
            serverId, mode, fingerprint, fresh, cleaned: false, placed: [], before: null, snapshot: null,
            manifest: readText(manifestOf(serverId)), provision: readText(provisionOf(serverId))
        }
        journal.before = await listFiles(serverId)
        write(journal)
        return journal
    }

    /**
     * Keeps the protected folders as they are before an update cleans them. Hard links: instant and no extra disk; the cleaner only
     * removes names, so what is held stays whole.
     */
    async function hold(journal) {
        const base = root(journal.serverId)
        for (const name of protectedRoots) {
            for (const relative of await walk(path.join(base, name))) {
                const from = path.join(base, name, relative)
                const to = path.join(holdOf(journal.serverId), name, relative)
                if (fs.lstatSync(from).isSymbolicLink() || fs.existsSync(to)) continue
                fs.ensureDirSync(path.dirname(to))
                try { fs.linkSync(from, to) } catch { fs.copyFileSync(from, to) }
            }
        }
    }

    /** Ends a session, keeping what was downloaded: notes what it put, and gives the player their own files back. */
    async function settle(journal) {
        if (journal.before != null) {
            const before = new Set(journal.before)
            const placed = new Set(journal.placed)
            for (const file of await listFiles(journal.serverId)) if (!before.has(file)) placed.add(file)
            journal.placed = [...placed]
            journal.before = null
        }
        if (journal.snapshot != null) {
            await restorePersonal(journal.snapshot).catch((err) => log.error('Unable to restore personal files.', err))
            journal.snapshot = null
        }
        write(journal)
        return journal
    }

    /** Journals left open by an engine that was killed: close them before anything else writes to those folders. */
    async function settleStale() {
        for (const journal of list()) if (journal.before != null || journal.snapshot != null) await settle(journal)
    }

    /** Removes the empty folders that deleting `file` left behind, up to (never including) `stop`. */
    function prune(file, stop) {
        for (let dir = path.dirname(file); dir.startsWith(stop + path.sep); dir = path.dirname(dir)) {
            try { fs.rmdirSync(dir) } catch { return }
        }
    }

    function removeJournal(id) {
        fs.rmSync(holdOf(id), { recursive: true, force: true, maxRetries: 5, retryDelay: 200 })
        fs.rmSync(fileOf(id), { force: true })
    }

    /** Undoes the download: deletes only what it put, brings back what it removed. */
    async function revert(id) {
        const journal = read(id)
        if (journal == null) return false
        await settle(journal)
        for (const entry of journal.placed) {
            const stop = path.resolve(entry.startsWith('c/') ? commonDir() : root(id))
            const file = path.resolve(stop, entry.slice(2))
            const relative = path.relative(stop, file)
            if (!relative || relative.startsWith('..') || path.isAbsolute(relative)) continue
            if (entry.startsWith('i/') && NEVER.has(relative.split(path.sep)[0].toLowerCase())) continue
            fs.rmSync(file, { force: true, maxRetries: 5, retryDelay: 200 })
            prune(file, stop)
        }
        for (const relative of await walk(holdOf(id))) {
            const from = path.join(holdOf(id), relative)
            const to = path.join(root(id), relative)
            if (fs.existsSync(to) && fs.statSync(to, { bigint: true }).ino === fs.statSync(from, { bigint: true }).ino) continue
            fs.ensureDirSync(path.dirname(to))
            fs.rmSync(to, { force: true, maxRetries: 5, retryDelay: 200 })
            fs.renameSync(from, to)
        }
        if (!journal.fresh) {
            for (const [file, text] of [[manifestOf(id), journal.manifest], [provisionOf(id), journal.provision]]) {
                if (text == null) fs.rmSync(file, { force: true })
                else { fs.ensureDirSync(path.dirname(file)); fs.writeFileSync(file, text) }
            }
        }
        removeJournal(id)
        if (journal.fresh) {
            fs.rmSync(markerDir(id), { recursive: true, force: true, maxRetries: 5, retryDelay: 200 })
            try { fs.rmdirSync(root(id)) } catch { /* the player's worlds or files are still in it */ }
        }
        return true
    }

    /** Forgets the journal and keeps everything (the download finished, or failed without leaving anything half done). */
    async function commit(id) {
        removeJournal(id)
        // what another paused download put in the shared folder may be in use by this one from now on: it is no longer theirs to delete
        for (const other of list()) {
            if (other.serverId === id) continue
            other.placed = other.placed.filter((entry) => !entry.startsWith('c/'))
            write(other)
        }
    }

    return { read, write, list, open, hold, settle, settleStale, revert, commit, listFiles }
}

module.exports = { createPending, walk }
