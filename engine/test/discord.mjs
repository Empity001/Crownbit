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
discord.shutdownRPC()
process.exit(process.exitCode ?? 0)
