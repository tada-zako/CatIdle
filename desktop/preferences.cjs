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
  let invalid = false
  try {
    if (fs.existsSync(file)) {
      const value = JSON.parse(fs.readFileSync(file, 'utf8'))
      const p = value.project
      if (
        value.version !== 1 ||
        !Object.hasOwn(styles, value.style) ||
        typeof value.predict !== 'boolean' ||
        !combinations.includes(value.keys) ||
        typeof value.url !== 'string' ||
        (value.url && endpoint(value.url) !== value.url) ||
        typeof value.model !== 'string' ||
        typeof value.cipher !== 'string' ||
        (p !== null &&
          (!path.isAbsolute(p.path) ||
            !/^[a-f0-9-]{36}$/.test(p.id) ||
            typeof p.enabled !== 'boolean' ||
            typeof p.share !== 'boolean' ||
            (p.share && (!value.url || !value.model))))
      )
        throw Error('Invalid settings')
      state = value
    }
  } catch {
    // Preserve the file (including hook ownership) and keep offline play available.
    invalid = true
  }
  function save(next) {
    if (invalid) throw Error('Unavailable')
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
      invalid,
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
    if (invalid || state.project) throw Error('Detach first')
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
