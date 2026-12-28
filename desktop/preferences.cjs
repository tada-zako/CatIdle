const fs = require('node:fs')
const path = require('node:path')
const { randomUUID } = require('node:crypto')
const { endpoint, styles } = require('./generate.cjs')
const { atomic, updateHooks } = require('./hooks.cjs')

const defaults = {
  version: 1,
  style: 'sweet',
  predict: true,
  keys: '',
  url: '',
  model: '',
  cipher: '',
  project: null,
}
const combinations = ['', 'Ctrl+Alt', 'Ctrl+Shift', 'Alt+Shift']

function preferences(data, storage) {
  const file = path.join(data, 'companion.json')
  let state = { ...defaults }
  if (fs.existsSync(file)) {
    const value = JSON.parse(fs.readFileSync(file, 'utf8'))
    if (value.version !== 1) throw Error('Unsupported settings')
    state = { ...state, ...value }
  }
  function save(next) {
    atomic(file, next)
    state = next
  }
  function view() {
    const { style, predict, keys, url, model, cipher, project } = state
    return {
      style,
      predict,
      keys,
      url,
      model,
      hasKey: !!cipher,
      project: project && {
        path: project.path,
        enabled: project.enabled,
        share: project.share,
      },
    }
  }
  async function apply(input) {
    const { style, predict, keys, model, key, forget, share, enabled } = input
    if (
      !Object.hasOwn(styles, style) ||
      !combinations.includes(keys) ||
      typeof predict !== 'boolean' ||
      typeof model !== 'string' ||
      model.length > 150 ||
      typeof key !== 'string' ||
      key.length > 4096 ||
      typeof input.url !== 'string' ||
      /[\r\n]/.test(key)
    )
      throw Error('Invalid settings')
    const url = input.url.trim() ? endpoint(input.url.trim()) : ''
    if ((share && (!state.project || !model.trim())) || ((share || key) && !url))
      throw Error('Incomplete')
    // Never reuse a stored bearer token for another endpoint.
    let cipher = forget || url !== state.url ? '' : state.cipher
    if (key && !forget) {
      if (!(await storage.isAsyncEncryptionAvailable())) throw Error('No encryption')
      cipher = (await storage.encryptStringAsync(key.trim())).toString('base64')
    }
    const project = state.project && {
      ...state.project,
      enabled: enabled === true,
      share: share === true,
    }
    save({ ...state, style, predict, keys, url, model: model.trim(), cipher, project })
  }
  function attach(folder) {
    if (state.project) throw Error('Detach first')
    const project = { path: folder, id: randomUUID(), enabled: true, share: false }
    updateHooks(folder, project.id, true)
    try {
      save({ ...state, project })
    } catch (err) {
      updateHooks(folder, project.id, false)
      throw err
    }
  }
  function detach() {
    if (!state.project) return
    updateHooks(state.project.path, state.project.id, false)
    save({ ...state, project: null })
  }
  return {
    view,
    apply,
    attach,
    detach,
    get: () => state,
    secret: async () =>
      state.cipher
        ? (await storage.decryptStringAsync(Buffer.from(state.cipher, 'base64'))).result
        : '',
  }
}
module.exports = { preferences }
