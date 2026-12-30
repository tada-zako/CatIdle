// Only the test process may launch this command with an inherited IPC channel.
// Never listen on an address, accept paths or read a user's settings.
const { cues } = require('../desktop/generate.cjs')
function gate(play) {
  let enabled = false,
    last = -Infinity
  return {
    enable() {
      enabled = true
    },
    async call(input) {
      if (
        !enabled ||
        !input ||
        Object.keys(input).length !== 1 ||
        !cues.includes(input.name) ||
        input.name === 'none'
      )
        return 'unavailable'
      if (performance.now() - last < 1500) return 'busy'
      last = performance.now()
      return (await play(input.name)) ? 'played' : 'busy'
    },
  }
}
if (require.main === module) {
  if (!process.send) process.stdout.write('unavailable')
  else {
    process.once('message', (result) => {
      process.stdout.write(['played', 'busy'].includes(result) ? result : 'unavailable')
      process.disconnect()
    })
    process.send({ name: 'wink' })
  }
}
async function probeCue(run) {
  const assert = require('node:assert/strict')
  const { fork } = require('node:child_process')
  const request = gate((name) => run('testPet.cue(' + JSON.stringify(name) + ')'))
  assert.equal(await request.call({ name: 'wink' }), 'unavailable')
  request.enable()
  assert.equal(await request.call({ name: 'wink', command: 'bad' }), 'unavailable')
  assert.equal(await request.call({ name: 'other' }), 'unavailable')
  const child = fork(__filename, [], {
    silent: true,
    timeout: 4000,
    env: { ...process.env, ELECTRON_RUN_AS_NODE: '1' },
  })
  let output = ''
  child.stdout.on('data', (b) => (output += b))
  child.once('message', async (data) => child.send(await request.call(data)))
  await require('node:events').once(child, 'close')
  assert.equal(output, 'played')
  assert.equal(await request.call({ name: 'wink' }), 'busy')
  assert.equal(await run('testPet.pet.action.kind'), 'wink')
  console.log('S1 wink played, repeated call busy')
}
module.exports = { gate, probeCue }
