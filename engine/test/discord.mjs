// node engine/test/discord.mjs
// What Crownbit shows on Discord (app/assets/js/discordwrapper.js) with a stand-in for the Discord client: nothing reaches the real one.
import Module, { createRequire } from 'node:module'
import { check } from './harness.mjs'

const require = createRequire(import.meta.url)
const sent = []
class Client {
    on(name, fn) { if (name === 'ready') this.ready = fn }
    async login() { this.ready() }
    async setActivity(activity) { sent.push(activity) }
    async clearActivity() {}
    async destroy() {}
}
const load = Module._load
Module._load = function (name, ...rest) { return name === 'discord-rpc-patch' ? { Client } : load.call(this, name, ...rest) }
const discord = require('../../app/assets/js/discordwrapper.js')

const tick = () => new Promise((resolve) => setTimeout(resolve, 20))
const settings = { clientId: '1', smallImageKey: 'crownbit', smallImageText: 'Crownbit' }
const icon = 'https://example.com/servers/a/icon.png?v=1'
const pack = (extra) => ({ rawServer: { id: 'a', name: 'Pack A', minecraftVersion: '1.21.1', icon, ...extra } })
async function shown(how, server, set = settings) { discord[how](set, server); await tick(); return sent.at(-1) }

for (const how of ['setPlayingPresence']) {
    const a = await shown(how, pack())
    check(`${how}: the modpack's icon goes by URL, with Crownbit's as the small one`, a.largeImageKey === icon && a.largeImageText === 'Pack A' && a.smallImageKey === 'crownbit')
    check(`${how}: a URL of its own comes before the icon`, (await shown(how, pack({ discord: { largeImageUrl: 'https://example.com/b.png' } }))).largeImageKey === 'https://example.com/b.png')
    check(`${how}: the icon by URL comes before an uploaded key`, (await shown(how, pack({ discord: { largeImageKey: 'subida' } }))).largeImageKey === icon)
    check(`${how}: a local or endless icon is not sent; Crownbit's takes its place`, (await shown(how, pack({ icon: 'file:///C:/x.png' }))).largeImageKey === 'crownbit'
        && (await shown(how, pack({ icon: `https://example.com/${'x'.repeat(300)}` }))).largeImageKey === 'crownbit')
    check(`${how}: with nothing configured, "crownbit"`, (await shown(how, pack({ icon: null, name: how }), { clientId: '1' })).largeImageKey === 'crownbit')
}
for (const server of [pack(), null]) {
    const nav = await shown('setNavigationPresence', server)
    check(`browsing${server ? ' with a modpack chosen' : ''}: only Crownbit, no version and no small image`,
        nav.details === 'Navegando...' && !nav.state && nav.largeImageKey === 'crownbit' && nav.largeImageText === 'Crownbit' && !nav.smallImageKey)
}

// ---- what a modpack configures ----
{
    const plain = await shown('setPlayingPresence', pack())
    check('nothing configured: as always', plain.details === 'Jugando' && plain.state === 'Pack A • Minecraft 1.21.1' && plain.startTimestamp > 0 && !('buttons' in plain) && !('partyMax' in plain) && !('type' in plain), JSON.stringify(plain))
    const bad = await shown('setPlayingPresence', pack({ discord: { type: 'streaming', details: 'x', state: 7, time: 'ayer', smallImageKey: 'C:/x.png', largeImageText: 'y', partySize: 9, partyMax: 2, buttons: [{ label: 'a', url: 'file:///c' }, null] } }))
    const same = ({ startTimestamp: _, ...rest }) => JSON.stringify(rest)
    check('invalid fields are ignored and the rest stays as always', same(bad) === same(plain), JSON.stringify(bad))
    const own = await shown('setPlayingPresence', pack({ discord: { details: 'Explorando', state: 'En grupo', time: 'none', largeImageText: 'Grande', smallImageKey: 'https://example.com/s.png', smallImageText: 'Chica', partySize: 2, partyMax: 5, buttons: [{ label: 'Web', url: 'https://example.com/' }] } }))
    check('valid fields replace the usual ones', own.details === 'Explorando' && own.state === 'En grupo' && !('startTimestamp' in own) && own.largeImageText === 'Grande' && own.smallImageKey === 'https://example.com/s.png' && own.smallImageText === 'Chica' && own.partySize === 2 && own.partyMax === 5 && own.buttons[0].label === 'Web', JSON.stringify(own))
    const nav = await shown('setNavigationPresence', pack({ discord: { details: 'Explorando', buttons: [{ label: 'Web', url: 'https://example.com/' }] } }))
    check('browsing ignores all of it', nav.details === 'Navegando...' && !nav.buttons && !nav.state)
}
// the message the real library builds, stopped right before Discord's pipe
{
    const real = Object.create(load.call(Module, require.resolve('discord-rpc-patch'), null, false).Client.prototype)
    const requests = []
    let refuse = () => false
    Client.prototype.request = async (cmd, args) => { requests.push([cmd, args]); if (refuse(args.activity)) throw new Error('rejected') }
    Client.prototype.setActivity = real.setActivity
    const full = pack({ discord: { type: 'competing', partySize: 1, partyMax: 4, buttons: [{ label: 'Web', url: 'https://example.com/' }] } })
    await shown('setPlayingPresence', full)
    const [cmd, { activity }] = requests.at(-1)
    check('the type reaches Discord with the rest of the activity', cmd === 'SET_ACTIVITY' && activity.type === 5 && activity.details === 'Compitiendo' && activity.party.size.join() === '1,4' && activity.buttons.length === 1 && activity.assets.large_image === icon, JSON.stringify(activity))
    refuse = (sentActivity) => sentActivity.buttons != null
    await shown('setNavigationPresence', null)
    await shown('setPlayingPresence', full)
    const last = requests.at(-1)[1].activity
    check('if Discord rejects it, the text and the timer still show', !last.buttons && !last.type && last.details === 'Compitiendo' && last.timestamps.start > 0, JSON.stringify(last))
}

// ---- modpacks with a Rich Presence mod of their own (engine/src/lib/richpresence.js) ----
{
    const { isRichPresence, find } = require('../src/lib/richpresence.js')
    const yes = ['CraftPresence-2.7.1+26.4-neoforge.jar', 'SimpleDiscordRichPresence-fabric-4.0.1.jar', 'sdrp-1.0.jar', 'SimpleRPC-4.1.4.jar', 'simple-rpc-1.12.2.jar', 'DiscordRPC-1.0.0.jar',
        'phases-discord-rich-presence-2.5.0.jar', 'VanillaRPC-1.2.jar', 'red_discord_presence-1.1.0.jar', 'mansion-drpc-1.20.1-Fabric.jar', 'DFRPC-31.jar', 'WIRPC-1.0-SNAPSHOT.jar']
    const no = ['PresenceFootsteps-1.15.0.jar', 'minecraft-presence-footsteps.jar', 'dcintegration-forge-3.0.3.jar', 'Discord-MC-Chat-2.7.1.jar', 'MCDiscordChat-1.16.jar', 'Fabric-Discord-Link-0.10.7.jar',
        'DiscordIntegration-3.0.jar', 'SimpleDiscordLink-3.1.jar', 'minecord-2.0.3.jar', 'grpc-core-1.5.jar', null]
    check('it knows the Rich Presence mods, and not the ones that only mention Discord', yes.every(isRichPresence) && !no.some(isRichPresence), JSON.stringify([yes.filter((n) => !isRichPresence(n)), no.filter(isRichPresence)]))
    const mod = (id, required, subModules = []) => ({ rawModule: { id, name: id.split(':')[1], type: 'FabricMod' }, subModules, getRequired: () => required, getVersionlessMavenIdentifier: () => id.split(':').slice(0, 2).join(':') })
    const must = { value: true, def: true }, on = { value: false, def: true }, off = { value: false, def: false }
    const key = 'a:craftpresence'
    const file = { rawModule: { id: 'config/x.json', type: 'File' }, getVersionlessMavenIdentifier: () => { throw new Error('a file has none') } }
    check('required, optional turned on and inside another mod count', !!find([file, mod(`${key}:1`, must)], {}) && !!find([mod(`${key}:1`, on)], {}) && !!find([mod(`${key}:1`, off)], { [key]: true }) && !!find([mod(`${key}:1`, off)], { [key]: { value: true } })
        && !!find([mod('a:lib:1', must, [mod(`${key}:1`, must)])], {}))
    check('an optional one that is off does not, nor does Discord in the group', !find([mod(`${key}:1`, off)], {}) && !find([mod(`${key}:1`, on)], { [key]: false }) && !find([mod('com.discordrpc:sodium:1', must)], {}))
    check('dropped in by the player, only while it is on', !!find([], {}, [{ name: 'CraftPresence-2.jar', disabled: false }]) && !find([], {}, [{ name: 'CraftPresence-2.jar', disabled: true }]))
}
discord.shutdownRPC()
process.exit(process.exitCode ?? 0)
