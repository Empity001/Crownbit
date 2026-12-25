// Loaded with node --require into every engine the tests start: discord-rpc-patch is replaced, so no test ever reaches the player's real
// Discord. What would have been shown goes to the output as "FAKE_DISCORD <activity>" (null when it is withdrawn).
const Module = require('module')

const say = (activity) => console.log(`FAKE_DISCORD ${JSON.stringify(activity)}`)
class Client {
    on(name, fn) { if (name === 'ready') this.ready = fn }
    async login() { this.ready?.() }
    async setActivity(activity) { say(activity) }
    async request(_cmd, args) { say(args.activity ?? null) }
    async clearActivity() { say(null) }
    async destroy() {}
}
const load = Module._load
Module._load = function (name, ...rest) { return name === 'discord-rpc-patch' ? { Client } : load.call(this, name, ...rest) }
