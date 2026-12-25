/**
 * Does the modpack bring a mod that shows the game on Discord by itself (Rich Presence)? Then the launcher keeps quiet while the game is
 * open, or the player would show two activities. Looked up by name in the active mods: the pack's own and the ones the player dropped in.
 *
 * To add one, write its name here, in lowercase. With spaces, it is found anywhere in the name of the mod and the words may be joined or
 * separated by - or _ ("simple rpc": SimpleRPC-4.1.jar, simple-rpc.jar). A single word has to stand on its own ("sdrp": sdrp-1.0.jar).
 * Mods that only talk to Discord (chat bridges, linked accounts) do not belong here.
 */
const RICH_PRESENCE_MODS = [
    // what most of them call themselves: SimpleDiscordRichPresence, Phase's Discord Rich Presence, DiscordRPC, Red Discord Presence...
    'rich presence', 'discord rpc', 'discord presence',
    'simple rpc', 'vanilla rpc', 'custom rpc', 'easy rpc', 'galacticraft rpc',
    'craftpresence', 'sdrp', 'srdp', 'drpc', 'dfrpc', 'wirpc', 'rpcmod', 'rpccraft', 'ipccraft',
    'minetivity', 'fabripresence', 'nyapresence', 'presencecraft'
]

const PATTERNS = RICH_PRESENCE_MODS.map((name) => (name.includes(' ')
    ? new RegExp(name.split(' ').join('[^a-z0-9]*'))
    : new RegExp(`(^|[^a-z])${name}([^a-z]|$)`)))

const isRichPresence = (name) => { const text = String(name || '').toLowerCase(); return PATTERNS.some((pattern) => pattern.test(text)) }

/** Same rule as ProcessBuilder.isModEnabled: what the player chose, and without a choice what the modpack says. */
function isActive(mdl, choice) {
    const required = mdl.getRequired()
    if (required.value) return true
    if (choice == null) return !!required.def
    return !!(typeof choice === 'object' ? choice.value ?? true : choice)
}

/**
 * @param {Array} modules the helios-core modules of the server
 * @param {object} choices ConfigManager.getModConfiguration(id).mods
 * @param {{ name: string, disabled: boolean }[]} dropins DropinModUtil.scanForDropinMods
 * @returns {string|null} the name of the first one found
 */
function find(modules, choices, dropins = []) {
    for (const mdl of modules || []) {
        if (!/mod$/i.test(mdl.rawModule.type || '')) continue   // files and libraries have no mod identity
        const choice = choices?.[mdl.getVersionlessMavenIdentifier()]
        if (!isActive(mdl, choice)) continue
        const raw = mdl.rawModule
        // the artifact id, not the group: "com.discord.x:mod" says nothing about the mod
        const names = [raw.name, String(raw.id || '').split(':')[1], String(raw.artifact?.path || raw.artifact?.url || '').split(/[\\/]/).pop()]
        if (names.some(isRichPresence)) return raw.name || raw.id
        const inside = find(mdl.subModules, choice?.mods)
        if (inside) return inside
    }
    const dropped = dropins.find((mod) => !mod.disabled && isRichPresence(mod.name))
    return dropped ? dropped.name : null
}

module.exports = { RICH_PRESENCE_MODS, isRichPresence, find }
