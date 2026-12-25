// The Java arguments of a modpack, in one place for the launcher (configmanager.js, the engine) and the Publisher.
// In the distribution they are `javaOptions.jvmOptions`: absent = not configured (the standard ones), [] = none at all.

const STANDARD_8 = ['-XX:+UseConcMarkSweepGC', '-XX:+CMSIncrementalMode', '-XX:-UseAdaptiveSizePolicy', '-Xmn128M']
const STANDARD_G1 = [
    '-XX:+UnlockExperimentalVMOptions',
    '-XX:+UseG1GC',
    '-XX:G1NewSizePercent=20',
    '-XX:G1ReservePercent=20',
    '-XX:MaxGCPauseMillis=50',
    '-XX:G1HeapRegionSize=32M'
]
// Gives unused memory back to Windows. Crownbit adds these itself right before playing (DEVOLVER in src/puente.rs): keep both the same.
const RELEASE = ['-XX:G1PeriodicGCInterval=60000', '-XX:MinHeapFreeRatio=10', '-XX:MaxHeapFreeRatio=30']

/** What a player's configuration starts with (without RELEASE, which the launcher adds when playing). */
const base = (major) => [...(major > 8 ? STANDARD_G1 : STANDARD_8)]
/** What the game really runs with when nobody configured anything. */
const standard = (major) => [...base(major), ...(major >= 17 ? RELEASE : [])]

const same = (a, b) => a.length === b.length && a.every((arg, i) => arg === b[i])

/** True for the arguments Crownbit put there by itself: the defaults of any Java, with or without RELEASE. */
function isStandard(list) {
    const rest = (list || []).filter((arg) => !RELEASE.includes(arg))
    return same(rest, STANDARD_8) || same(rest, STANDARD_G1)
}

const MEMORY = /^-(Xm[sx]|XX:(Min|Max|Initial|SoftMax)HeapSize\b|XX:(Min|Max|Initial)RAM(Percentage|Fraction)?\b)/
const LAUNCH = /^-(jar|cp|classpath|-class-path)\b/

/** Why one argument cannot be published for that Java, or null when it can. */
function problem(arg, major) {
    if (typeof arg !== 'string' || !/^-\S+$/.test(arg)) return `"${arg}" no es un argumento de Java: cada uno empieza por "-" y no lleva espacios (usa la forma con "=", como --add-opens=…).`
    if (arg.includes('"')) return `"${arg}" lleva comillas, que el launcher no admite.`
    if (MEMORY.test(arg)) return `"${arg}" cambia la memoria, y esa la elige cada jugador. Usa el apartado Memoria.`
    if (LAUNCH.test(arg)) return `"${arg}" impediría abrir el juego: eso lo pone el launcher.`
    if (major < 17 && /^-XX:G1PeriodicGC/.test(arg)) return `"${arg}" solo vale con Java 17 o más nuevo, y este modpack usa Java ${major}.`
    if (major >= 17 && /^-XX:[+-]?(UseConcMarkSweepGC|CMS|UseParNewGC)/.test(arg)) return `"${arg}" ya no existe en Java ${major}: el juego no abriría.`
    return null
}

/** What the author typed (text or list) -> the list to publish; throws with the reason of the first one that is wrong. */
function parse(input, major) {
    const list = Array.isArray(input) ? input : String(input ?? '').split(/\s+/).filter(Boolean)
    for (const arg of list) {
        const reason = problem(arg, major)
        if (reason) throw new Error(reason)
    }
    return list
}

/** The modpack's arguments out of a distribution: null when not configured. What could stop the game from opening is left out. */
function fromPack(value, major) {
    return Array.isArray(value) ? value.filter((arg) => problem(arg, major) == null) : null
}

module.exports = { RELEASE, base, standard, same, isStandard, parse, fromPack }
