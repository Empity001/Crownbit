/**
 * The Minecraft process Crownbit opened: closing it (kindly first, so the world is saved) and finding it again after the engine was
 * closed. Only ever that one process, by its pid.
 */
const { execFile } = require('child_process')
const { EventEmitter } = require('events')
const fs = require('fs')
const path = require('path')

const RECORD = 'native-juego.json'

const run = (file, args) => new Promise((resolve, reject) => execFile(file, args, { timeout: 5000, windowsHide: true }, (err, stdout) => (err ? reject(err) : resolve(String(stdout)))))
const alive = (pid) => { try { process.kill(pid, 0); return true } catch (err) { return err.code === 'EPERM' } }
const delay = (ms) => new Promise((resolve) => setTimeout(resolve, ms))

/** Waits for the process to end; true if it did. */
async function gone(pid, ms, isAlive) {
    const end = Date.now() + ms
    while (isAlive(pid)) {
        if (Date.now() >= end) return false
        await delay(100)
    }
    return true
}

/**
 * Asks the game to close (on Windows: WM_CLOSE, what the window's X does, so Minecraft saves the world) and waits. It NEVER forces on its
 * own: if the game has no window yet it keeps asking, and if it has not gone after `gracefulMs` it says so, for the player to decide.
 * `force` is that decision (the player chose to lose what was not saved).
 * @returns {Promise<{ gone: boolean, forced: boolean }>}
 */
async function terminate(child, { force = false, gracefulMs = 15000, forceMs = 5000, retryMs = 1000, exec = run, isAlive = alive, platform = process.platform } = {}) {
    const pid = child.pid
    if (force) {
        try {
            if (platform === 'win32') await exec('taskkill', ['/PID', String(pid), '/T', '/F'])
            else child.kill('SIGKILL')
        } catch {
            try { child.kill('SIGKILL') } catch { /* already gone */ }
        }
        return { gone: await gone(pid, forceMs, isAlive), forced: true }
    }
    const end = Date.now() + gracefulMs
    let asked = false
    for (;;) {
        if (!asked) {
            try {
                if (platform === 'win32') await exec('taskkill', ['/PID', String(pid)])
                else child.kill('SIGTERM')
                asked = true
            } catch { /* no window to ask yet: try again */ }
        }
        if (await gone(pid, Math.max(0, Math.min(retryMs, end - Date.now())), isAlive)) return { gone: true, forced: false }
        if (Date.now() >= end) return { gone: false, forced: false }
    }
}

const recordPath = (dir) => path.join(dir, RECORD)

function remember(dir, { pid, exe, serverId, recordedAt = Date.now() }) {
    fs.mkdirSync(dir, { recursive: true })
    fs.writeFileSync(recordPath(dir), JSON.stringify({ pid, exe, serverId, recordedAt }))
}

const forget = (dir) => fs.rmSync(recordPath(dir), { force: true })

/** Name and start time of a process (Windows). */
async function describe(pid) {
    const script = `$p = Get-Process -Id ${Number(pid)} -ErrorAction Stop; '{0}|{1}' -f $p.ProcessName, ([DateTimeOffset]$p.StartTime).ToUnixTimeMilliseconds()`
    const [name, started] = (await run('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command', script])).trim().split('|')
    return { name, startedAt: Number(started) }
}

/**
 * The game of an earlier session, if it is still running: same pid, same program and started when it was recorded (Windows gives a
 * finished process's number to other programs, so the pid alone proves nothing).
 */
async function recall(dir, { query = describe, isAlive = alive, toleranceMs = 15000 } = {}) {
    let record
    try { record = JSON.parse(fs.readFileSync(recordPath(dir), 'utf8')) } catch { return null }
    if (Number.isInteger(record.pid) && record.pid > 0 && isAlive(record.pid)) {
        try {
            const info = await query(record.pid)
            const expected = path.basename(String(record.exe || '')).replace(/\.exe$/i, '').toLowerCase()
            if (info.name.toLowerCase() === expected && Math.abs(info.startedAt - record.recordedAt) <= toleranceMs) return record
        } catch { return null }   // could not tell: leave the record for the next look
    }
    forget(dir)
    return null
}

/** Stands for a process this engine did not start: emits 'close' when it ends. */
function adopt(pid, { isAlive = alive, everyMs = 2000 } = {}) {
    const child = new EventEmitter()
    child.pid = pid
    child.kill = (signal) => process.kill(pid, signal)
    const timer = setInterval(() => {
        if (isAlive(pid)) return
        clearInterval(timer)
        child.emit('close', null, null)
    }, everyMs)
    return child
}

module.exports = { terminate, remember, forget, recall, adopt, describe, alive, RECORD }
