const fs = require('node:fs')
const path = require('node:path')
const { randomUUID } = require('node:crypto')
const { endpoint, styles } = require('./generate.cjs')
const { atomic, updateHooks, keyFor, checkedDir } = require('./hooks.cjs')
const defaults = {
  version: 2,
  projects: [],
  style: 'sweet',
  predict: true,
  keys: '',
  auto: true,
  detail: 'auto',
  greet: false,
  greeted: '',
  logging: true,
  url: '',
  model: '',
  cipher: '',
}
function checkBase(v) {
  if (
    typeof v.style !== 'string' ||
    !Object.hasOwn(styles, v.style) ||
    !['', 'Ctrl+Alt', 'Ctrl+Shift', 'Alt+Shift'].includes(v.keys) ||
    typeof v.predict !== 'boolean' ||
    typeof v.auto !== 'boolean' ||
    typeof v.model !== 'string' ||
    v.model.length > 150 ||
    typeof v.url !== 'string' ||
    (v.url && endpoint(v.url) !== v.url)
  )
    throw Error('Invalid preferences')
}
function decode(value) {
  const { version, style, predict, keys, url, model, cipher } = value
  if (![1, 2].includes(version) || typeof cipher !== 'string' || (cipher && !url))
    throw Error('Invalid version or key')
  const auto = version === 1 ? true : value.auto
  const projects = version === 2 ? value.projects : value.project === null ? [] : [value.project]
  const { detail = 'auto', greet = false, greeted = '', logging = true } = value
  if (
    !['auto', 'brief'].includes(detail) ||
    typeof greet !== 'boolean' ||
    typeof logging !== 'boolean' ||
    typeof greeted !== 'string'
  )
    throw Error('Invalid preferences')
  const base = { style, predict, keys, auto, url, model, detail, greet, greeted, logging }
  checkBase(base)
  if (!Array.isArray(projects)) throw Error('Invalid projects')
  const ids = new Set(),
    paths = new Set()
  const roots = projects.map(({ id, path: folder, enabled, share }) => {
    const canonical = keyFor(folder)
    if (
      typeof id !== 'string' ||
      !/^[a-f0-9-]{36}$/.test(id) ||
      ids.has(id) ||
      paths.has(canonical) ||
      typeof enabled !== 'boolean' ||
      typeof share !== 'boolean' ||
      (share && (!url || !model.trim()))
    )
      throw Error('Invalid root')
    ids.add(id)
    paths.add(canonical)
    return { id, path: folder, enabled, share }
  })
  return { version: 2, ...base, cipher, projects: roots }
}
function preferences(data, storage, write = atomic) {
  const file = path.join(data, 'companion.json')
  let state = defaults,
    invalid = false
  try {
    if (fs.existsSync(file)) state = decode(JSON.parse(fs.readFileSync(file, 'utf8')))
  } catch {
    invalid = true
  }
  function save(next) {
    if (invalid) throw Error('Invalid file')
    const checked = decode(next)
    write(file, checked)
    state = checked
  }
  function view() {
    const { cipher, ...publicData } = state
    return { ...structuredClone(publicData), hasKey: !!cipher, invalid }
  }
  async function apply(input) {
    const { style, predict, keys, auto, key, forget, projects } = input
    const url = input.url.trim() ? endpoint(input.url.trim()) : ''
    const model = input.model.trim()
    checkBase({ style, predict, keys, auto, url, model })
    if (
      typeof key !== 'string' ||
      key.length > 4096 ||
      /[\r\n]/.test(key) ||
      (key && (!url || forget)) ||
      !Array.isArray(projects) ||
      projects.length !== state.projects.length
    )
      throw Error('Invalid settings')
    const updates = new Map(projects.map((p) => [p.id, p]))
    const changed = url !== state.url
    const roots = state.projects.map((root) => {
      const p = updates.get(root.id)
      if (
        typeof p?.enabled !== 'boolean' ||
        typeof p.share !== 'boolean' ||
        Object.hasOwn(p, 'path')
      )
        throw Error('Invalid root update')
      return { ...root, enabled: p.enabled, share: !changed && p.share }
    })
    let cipher = changed || forget ? '' : state.cipher
    if (key.trim()) {
      if (!(await storage.isAsyncEncryptionAvailable())) throw Error('No encryption')
      cipher = (await storage.encryptStringAsync(key.trim())).toString('base64')
    }
    save({
      ...state,
      detail: input.detail ?? state.detail,
      greet: input.greet ?? state.greet,
      projects: roots,
      style,
      predict,
      keys,
      auto,
      url,
      model,
      cipher,
    })
  }
  function change(project, projects, enable) {
    if (invalid) throw Error('Unavailable')
    const undo = updateHooks(project.path, project.id, enable)
    try {
      save({ ...state, projects })
    } catch (error) {
      try {
        undo()
      } catch {
        throw Object.assign(Error('Concurrent edit'), { recovery: true })
      }
      throw error
    }
  }
  function known(id) {
    const p = state.projects.find((p) => p.id === id)
    if (!p) throw Error('Unknown root')
    return p
  }
  function attach(folder) {
    const dir = checkedDir(folder)
    if (state.projects.some((p) => keyFor(p.path) === dir))
      throw Object.assign(Error('Duplicate'), { duplicate: true })
    const project = { path: folder, id: randomUUID(), enabled: true, share: false }
    change(project, [...state.projects, project], true)
    return project.id
  }
  return {
    view,
    apply,
    attach,
    detach(id) {
      change(
        known(id),
        state.projects.filter((p) => p.id !== id),
        false,
      )
    },
    repair(id) {
      change(known(id), state.projects, true)
    },
    logging(value) {
      if (typeof value !== 'boolean') throw Error('Invalid switch')
      save({ ...state, logging: value })
    },
    greetOnce(date) {
      if (!state.greet || state.greeted === date || invalid) return false
      save({ ...state, greeted: date })
      return true
    },
    get: () => state,
    secret: async () =>
      state.cipher
        ? (await storage.decryptStringAsync(Buffer.from(state.cipher, 'base64'))).result
        : '',
  }
}
module.exports = { preferences }
