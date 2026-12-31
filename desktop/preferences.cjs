const fs = require('node:fs')
const path = require('node:path')
const { randomUUID } = require('node:crypto')
const { endpoint } = require('./generate.cjs')
const { retiredKeys } = require('./privacy.cjs')
const legacy = {
  sweet: '你在意对方，留心他能松口气的细节，也替他惦记没做完的事。轻声说，别泛泛鼓励。',
  imp: '你是爱发现反差的小恶魔。可以打趣菜单或自己的小脾气，别拿人的失误开玩笑。',
  lazy: '像趴在桌角等下班的搭档。挑最省心的收尾办法，语气松弛，不把没做完说成可以收工。',
}
const { atomic, updateHooks, keyFor, checkedDir } = require('./hooks.cjs')
const defaults = {
  version: 2,
  projects: [],
  persona:
    '你是住在我桌角的猫猫。叫我老板，偶尔嘴硬，夸我时具体一点。记得先告诉我最重要的事，不用每句都带喵。',
  llm: false,
  todoText: false,
  quota: false,
  quotaThreshold: 30,
  frequency: 'low',
  predict: true,
  keys: '',
  auto: true,
  detail: 'auto',
  greet: true,
  greeted: '',
  logging: true,
  url: '',
  serviceId: 'initial',
  model: '',
  cipher: '',
}
function checkBase(v) {
  if (
    typeof v.persona !== 'string' ||
    !v.persona.trim() ||
    Array.from(v.persona).length > 2000 ||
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
  const persona = Object.hasOwn(value, 'persona')
    ? value.persona
    : Object.hasOwn(legacy, style)
      ? legacy[style]
      : undefined
  if (![1, 2].includes(version) || typeof cipher !== 'string' || (cipher && !url))
    throw Error('Invalid version or key')
  const auto = version === 1 ? true : value.auto
  const projects = version === 2 ? value.projects : value.project === null ? [] : [value.project]
  const { detail = 'auto', greet = defaults.greet, greeted = '', logging = true } = value
  const {
    llm = false,
    todoText = false,
    quota = false,
    frequency = 'low',
    quotaThreshold = defaults.quotaThreshold,
  } = value
  const serviceId = value.serviceId ?? (url ? 'legacy' : 'initial')
  if (typeof serviceId !== 'string' || !/^(initial|legacy|[a-f0-9-]{36})$/.test(serviceId))
    throw Error('Invalid service')
  if (
    ![llm, todoText, quota].every((v) => typeof v === 'boolean') ||
    !Number.isInteger(quotaThreshold) ||
    quotaThreshold < 5 ||
    quotaThreshold > 95 ||
    quotaThreshold % 5 !== 0 ||
    !['off', 'low', 'medium', 'high'].includes(frequency) ||
    !['auto', 'brief'].includes(detail) ||
    typeof greet !== 'boolean' ||
    typeof logging !== 'boolean' ||
    typeof greeted !== 'string'
  )
    throw Error('Invalid preferences')
  const base = {
    serviceId,
    persona,
    predict,
    keys,
    auto,
    url,
    model,
    detail,
    greet,
    greeted,
    logging,
    llm,
    todoText,
    quota,
    quotaThreshold,
    frequency,
  }
  checkBase(base)
  if (!Array.isArray(projects)) throw Error('Invalid projects')
  const ids = new Set(),
    paths = new Set()
  const global = value.global
  if (global) {
    if (
      !/^[a-f0-9-]{36}$/.test(global.id) ||
      !path.isAbsolute(global.path) ||
      !path.isAbsolute(global.node) ||
      path.basename(global.node).toLowerCase() !== 'node.exe'
    )
      throw Error('Invalid global installation')
    base.global = { id: global.id, path: global.path, node: global.node }
  }
  const roots = projects.map(({ id, path: folder, enabled, share, prompt = false, unified }) => {
    if (unified && (!global || unified !== true)) throw Error('Invalid root mode')
    const canonical = keyFor(folder)
    if (
      typeof id !== 'string' ||
      !/^[a-f0-9-]{36}$/.test(id) ||
      ids.has(id) ||
      paths.has(canonical) ||
      typeof enabled !== 'boolean' ||
      typeof share !== 'boolean' ||
      typeof prompt !== 'boolean' ||
      (share && (!url || !model.trim()))
    )
      throw Error('Invalid root')
    ids.add(id)
    paths.add(canonical)
    return {
      id,
      path: folder,
      enabled,
      share,
      prompt: enabled && share && prompt,
      ...(unified ? { unified: true } : {}),
    }
  })
  return { version: 2, ...base, cipher, projects: roots }
}
function preferences(data, storage, write = atomic) {
  const retired = retiredKeys()
  async function secret() {
    return state.cipher
      ? (await storage.decryptStringAsync(Buffer.from(state.cipher, 'base64'))).result
      : ''
  }
  secret.hide = retired.hide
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
    const { persona = state.persona, predict, keys, auto, key, forget, projects } = input
    const url = input.url.trim() ? endpoint(input.url.trim()) : ''
    const model = input.model.trim()
    checkBase({ persona, predict, keys, auto, url, model })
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
        (p.prompt !== undefined && typeof p.prompt !== 'boolean') ||
        Object.hasOwn(p, 'path')
      )
        throw Error('Invalid root update')
      return {
        ...root,
        enabled: p.enabled,
        share: p.share,
        prompt: p.prompt ?? root.prompt,
      }
    })
    // 改地址保留原密文，只有用户明确替换或清除时才退役旧密钥
    const replace = forget || !!key.trim()
    let previous
    if (state.cipher && (replace || persona !== state.persona)) {
      try {
        previous = await secret()
      } catch {
        // 即使系统无法解密，也允许用户清除或替换失效的密钥
        if (!replace) throw Error('Cannot check credentials')
      }
    }
    const safePersona = retired.hide(persona, previous, key.trim())
    let cipher = forget ? '' : state.cipher
    if (key.trim()) {
      if (!(await storage.isAsyncEncryptionAvailable())) throw Error('No encryption')
      cipher = (await storage.encryptStringAsync(key.trim())).toString('base64')
    }
    save({
      ...state,
      detail: input.detail ?? state.detail,
      greet: input.greet ?? state.greet,
      llm: input.llm ?? state.llm,
      todoText: !!url && (input.todoText ?? state.todoText),
      quota: input.quota ?? state.quota,
      quotaThreshold: input.quotaThreshold ?? state.quotaThreshold,
      frequency: input.frequency ?? state.frequency,
      projects: roots,
      serviceId: changed && state.url ? randomUUID() : state.serviceId,
      persona: safePersona,
      predict,
      keys,
      auto,
      url,
      model,
      cipher,
    })
    if (replace && previous && previous !== key.trim()) retired.retire(previous)
  }
  function change(project, projects, enable, global = state.global) {
    if (invalid) throw Error('Unavailable')
    const undo = updateHooks(project.path, project.id, enable, project.node)
    try {
      save({ ...state, projects, global })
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
    install(home, runtime) {
      checkedDir(home)
      if (state.global && keyFor(home) !== keyFor(state.global.path)) throw Error('Different home')
      const node = fs.realpathSync.native(runtime)
      if (!fs.statSync(node).isFile()) throw Error('Missing runtime')
      const entry = { id: state.global?.id ?? randomUUID(), path: home, node }
      change(entry, state.projects, true, entry)
    },
    uninstall() {
      if (!state.global || state.projects.some((p) => p.unified)) throw Error('Still in use')
      change(state.global, state.projects, false, null)
    },
    addUnified(folders) {
      if (!state.global || !folders.length) throw Error('Not installed')
      const keys = new Set(state.projects.map((p) => keyFor(p.path)))
      const added = []
      for (const folder of folders) {
        const key = checkedDir(folder)
        if (keys.has(key)) throw Object.assign(Error('Duplicate'), { duplicate: true })
        keys.add(key)
        added.push({ id: randomUUID(), path: folder, enabled: true, share: false, unified: true })
      }
      save({ ...state, projects: [...state.projects, ...added] })
      return added[0].id
    },
    switchMode(id) {
      const root = known(id)
      if (!state.global) throw Error('Missing installation')
      const next = state.projects.map((p) => (p === root ? { ...p, unified: !p.unified } : p))
      change(root, next, !!root.unified)
    },
    detach(id) {
      if (known(id).unified)
        return save({ ...state, projects: state.projects.filter((p) => p.id !== id) })
      change(
        known(id),
        state.projects.filter((p) => p.id !== id),
        false,
      )
    },
    repair(id) {
      change(known(id).unified ? state.global : known(id), state.projects, true)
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
    secret,
  }
}
module.exports = { preferences }
