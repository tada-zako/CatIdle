import { mountHistory } from './history.mjs'
import { mountMemory } from './memory.mjs'

const $ = (id) => document.getElementById(id)
const api = window.preferences,
  output = $('state'),
  main = document.querySelector('main'),
  tabs = [...document.querySelectorAll('nav button')]
$('minimize').onclick = () => api.minimize()
$('dismiss').onclick = () => window.close()
function show(name, page = name) {
  if (!$('memory').hidden && !memories.leave()) return false
  for (const panel of main.children) panel.hidden = panel.id !== page
  for (const tab of tabs) {
    const active = name === tab.dataset.panel
    tab.setAttribute('aria-selected', active)
    tab.setAttribute('aria-controls', active ? page : tab.dataset.panel)
    tab.tabIndex = active ? 0 : -1
  }
  $(page).setAttribute('aria-labelledby', name + 'Menu')
  main.scrollTop = 0
  if (document.activeElement.closest('[hidden]')) $(name + 'Menu').focus()
  return true
}
for (const b of document.querySelectorAll('[data-panel]')) b.onclick = () => show(b.dataset.panel)
document.querySelector('nav').onkeydown = (event) => {
  const i = tabs.indexOf(event.target)
  const n = tabs.length
  const position = { ArrowRight: i + 1, ArrowLeft: i + n - 1, Home: 0, End: n - 1 }[event.key]
  if (position === undefined) return
  event.preventDefault()
  tabs[position % n].focus()
  tabs[position % n].click()
}
document.addEventListener('keydown', (event) => {
  if (event.key !== 'Escape' || event.isComposing || $('decision').open || busy) return
  const back = main.querySelector('section:not([hidden]) .return')
  if (!back) return
  event.preventDefault()
  if (!$('verifyMemory').hidden) $('cancelMemory').click()
  else back.click()
})
for (const details of document.querySelectorAll('details'))
  details.ontoggle = () => {
    if (details.open) details.scrollIntoView({ block: 'nearest' })
  }
function decide(title, info, accept, action) {
  const modal = $('decision')
  $('decisionText').textContent = title
  $('decisionInfo').textContent = info
  $('proceed').textContent = accept
  modal.returnValue = ''
  modal.onclose = () => {
    modal.onclose = null
    if (modal.returnValue === 'ok') action()
  }
  modal.showModal()
}
$('cancelDecision').onclick = () => $('decision').close()
$('proceed').onclick = () => $('decision').close('ok')

const labels = {
  stale: '安装位置已变',
  missing: '命令缺失',
  invalid: '配置不可读',
  unavailable: '目录不可用',
}
const trustNames = { unknown: '未核实', pending: '待审核', disabled: '已禁用', trusted: '已信任' }
const genNames = {
  idle: '空闲',
  running: '生成中',
  quiet: '已静默',
  local: '仅本地通知',
  ready: '摘要已生成',
  failed: '生成失败',
}
let saved,
  roots = [],
  selected,
  busy = false,
  keyMode = 'keep'
const statuses = new Map()
const current = () => roots.find((p) => p.id === selected)
const time = (at) => new Date(at).toLocaleTimeString('zh-CN', { hour12: false })
function service() {
  if (!$('url').value.trim()) return { url: '' }
  try {
    const url = new URL($('url').value)
    const local = ['localhost', '127.0.0.1', '[::1]'].includes(url.hostname)
    if (url.protocol !== 'https:' && !(local && url.protocol === 'http:'))
      return { problem: '请使用 HTTPS 或本机 HTTP' }
    if (url.username || url.password || url.search || url.hash)
      return { problem: '请移除地址中的凭据与参数' }
    return { url: url.href, host: url.host }
  } catch {
    return { problem: '请填写完整的服务地址' }
  }
}
const choice = (id) => $(id).querySelector('[aria-pressed=true]').value
function select(id, value) {
  for (const button of $(id).children) button.setAttribute('aria-pressed', button.value === value)
  if (id === 'frequency') {
    $('frequencyHint').textContent = {
      high: '常来桌角探探头，忙时跳过',
      medium: '有空就聊上两句，忙时跳过',
      low: '隔上好一阵才冒个泡，忙时跳过',
      off: '不主动闲聊，提醒照常',
    }[value]
    return
  }
  $('openKeys').lastElementChild.textContent = value || '关闭'
  $('keyList').replaceChildren()
  for (const [key, text] of [
    ['← / →', '翻页'],
    ['G', '采纳建议'],
    ['C', '复制'],
    ['X', '取消或关闭'],
  ]) {
    const row = document.createElement('div')
    const label = document.createElement('small')
    row.className = 'row'
    label.textContent = value ? value + ' + ' + key : '—'
    row.append(text, label)
    $('keyList').append(row)
  }
}
for (const id of ['frequency', 'keys'])
  for (const button of $(id).children)
    button.onclick = () => {
      select(id, button.value)
      edited()
    }
$('openKeys').onclick = () => show('pet', 'keysPage')
const fields = () => ({
  llm: $('llm').checked,
  todoText: $('todoText').checked,
  quota: $('quota').checked,
  quotaThreshold: $('quotaThreshold').valueAsNumber,
  frequency: choice('frequency'),
  persona: $('persona').value,
  predict: $('predict').checked,
  keys: choice('keys'),
  auto: $('auto').checked,
  model: $('model').value,
  url: $('url').value,
  key: $('key').value,
  forget: keyMode === 'clear',
  projects: roots.map(({ id, enabled, share, prompt }) => ({ id, enabled, share, prompt })),
})
function dirty() {
  const v = fields()
  return (
    v.key ||
    v.todoText !== saved.todoText ||
    v.forget ||
    [
      'frequency',
      'quota',
      'llm',
      'quotaThreshold',
      'persona',
      'predict',
      'keys',
      'auto',
      'model',
      'url',
    ].some((k) => v[k] !== saved[k]) ||
    roots.some(
      (p, i) =>
        p.enabled !== saved.projects[i].enabled ||
        p.share !== saved.projects[i].share ||
        p.prompt !== saved.projects[i].prompt,
    )
  )
}
function hint(message, error = false) {
  output.textContent = message
  output.classList.toggle('warn', error)
}
let quotaState
function renderQuota(state) {
  quotaState = state
  if (!saved || !state) return
  const { enabled, busy: reading, remaining, valid, reason, at, reset, warning } = state
  const switching = $('quota').checked !== enabled
  const threshold = $('quotaThreshold')
  threshold.disabled = !$('quota').checked
  threshold.style.setProperty(
    '--progress',
    ((threshold.value - threshold.min) / (threshold.max - threshold.min)) * 100 + '%',
  )
  $('limit').textContent = threshold.value + '%'
  threshold.setAttribute('aria-valuetext', '剩余 ' + threshold.value + '% 时提醒')
  $('guardHint').textContent = switching
    ? enabled
      ? '保存后停止查询和提醒。'
      : '保存后每 5 分钟读取一次，无需接入项目或调用模型。'
    : enabled
      ? '每 5 分钟只读查询一次，同一周只提醒一次'
      : '保存后只读查询，无需接入项目或调用模型。'
  $('guard').hidden = !enabled
  $('remaining').hidden = !enabled
  $('refreshQuota').disabled = switching || !enabled || reading
  $('refreshQuota').textContent = reading ? '刷新中…' : '刷新'
  if (!enabled) return
  const value = Number.isFinite(remaining) ? Number(remaining.toFixed(2)) + '%' : ''
  const date = (t) => new Date(t).toLocaleString('zh-CN', { hour12: false })
  $('remaining').textContent = valid
    ? '本周剩余 ' + value
    : !reason && reading
      ? '正在读取周额度…'
      : '周额度暂不可用'
  $('remaining').classList.toggle('low', valid && remaining <= threshold.valueAsNumber)
  $('quotaReason').textContent = reason
  $('quotaTime').textContent =
    at == null ? '暂无成功读数' : '上次刷新　' + date(at) + (valid ? '' : ' · 当时剩余 ' + value)
  $('quotaReset').textContent = '下次重置　' + (reset == null ? '未知' : date(reset))
  $('quotaWarning').textContent =
    warning || (valid && reset == null ? '缺少重置时间，仅本次连接内去重。' : '')
}
api.onQuota(renderQuota)
$('refreshQuota').onclick = () => api.refreshQuota()
// 只在保存时授权切换目标，输入地址的过程中不撤销权限或丢弃密钥草稿
function movingNotice(destination) {
  if (saved.url === destination.url || !destination.url) return ''
  const items = []
  if (saved.hasKey && keyMode === 'keep') items.push('已保存的 API 密钥')
  if ($('llm').checked) items.push('陪伴 LLM 模式')
  if ($('todoText').checked) items.push('到期便签正文')
  const shared = roots.filter((r) => r.share)
  const prompts = shared.filter((r) => r.prompt)
  if (shared.length) items.push(shared.length + ' 个项目的最终回复')
  if (prompts.length) items.push(prompts.length + ' 个项目的本轮提问')
  if (!items.length) return ''
  return '保存后将沿用' + items.join('、') + '。后续获准的请求将发往\n' + destination.url
}
function serviceProblem({ url, problem }) {
  if (problem) return problem
  if (keyMode === 'replace' && !$('key').value.trim()) return '请输入新密钥，或取消替换'
  if (!url) {
    if ($('key').value || (saved.hasKey && keyMode !== 'clear')) return '请填写地址，或先清除密钥'
    if (saved.url && ($('llm').checked || $('todoText').checked || roots.some((r) => r.share)))
      return '清空地址前，请先关闭陪伴 LLM、便签正文和各项目外发'
    if ($('model').value.trim()) return '请填写地址，或一并清空模型名称'
  } else if (!$('model').value.trim()) return '请填写模型名称'
  return ''
}
function sync() {
  const destination = service()
  const host = destination.host && $('model').value.trim() ? destination.host : ''
  const llm = $('llm').checked
  $('serviceHint').textContent =
    host && llm
      ? '问候、搭话、轮盘和提醒使用 ' + host + '，调用可能产生费用'
      : '问候、搭话、轮盘和提醒使用本地台词'
  $('dailyConfigure').hidden = !!host
  $('llm').disabled = !host && !llm
  $('todoText').disabled = (!host || !llm) && !$('todoText').checked
  $('todoTarget').textContent =
    host && llm ? '只把当次到期的内容发给 ' + host : '启用陪伴 LLM 模式后生效'
  const n = Array.from($('persona').value).length
  const invalid = !$('persona').value.trim() || n > 2000
  $('persona').setAttribute('aria-invalid', invalid)
  $('personaLength').classList.toggle('warn', invalid)
  $('personaLength').textContent =
    (!$('persona').value.trim() ? '请填写人设' : n > 2000 ? '超过上限 · ' : '') +
    (n ? ' ' + n + ' / 2000' : '')
  const problem = serviceProblem(destination)
  $('changed').textContent = problem || movingNotice(destination)
  $('changed').hidden = !$('changed').textContent
  $('apply').disabled = busy || saved.invalid || invalid || !!problem || !dirty()
  const keep = saved.hasKey && keyMode === 'keep'
  $('keyActions').hidden = !saved.hasKey
  $('key').hidden = keep || keyMode === 'clear'
  $('replace').textContent = keyMode === 'replace' ? '取消替换' : '替换'
  $('forget').textContent = keyMode === 'clear' ? '取消清除' : '清除'
  $('keyState').textContent =
    keyMode === 'clear'
      ? '保存后清除'
      : keep
        ? '已加密保存'
        : $('key').value
          ? '保存后加密'
          : '未设置 · 可选'
  return invalid ? '请检查猫猫人设' : problem
}
function compact(p) {
  const parts = p.path.split(/[\\/]/).filter(Boolean)
  const same = roots.filter((r) => r.path.split(/[\\/]/).filter(Boolean).at(-1) === parts.at(-1))
  return parts.slice(same.length > 1 ? -2 : -1).join(' / ')
}
function summary(p, s) {
  if (labels[s.install]) return '⚠ ' + labels[s.install]
  if (!p.enabled) return '已暂停'
  if (['pending', 'disabled'].includes(s.trust)) return trustNames[s.trust]
  if (s.generation === 'failed') return '⚠ 生成失败'
  if (!s.lastEvent && s.trust === 'unknown') return '未核实'
  return '接收中'
}
function openRoot(id) {
  if (!roots.some((r) => r.id === id)) return show('roots')
  if (!show('roots', 'root')) return
  selected = id
  $('diagnostics').open = false
  list()
}
function list() {
  const p = current()
  const unified = !!saved.global
  $('home').textContent = (saved.global?.path || saved.home) + '/hooks.json'
  $('globalState').textContent = unified
    ? labels[saved.globalStatus.install] || '已配置，请在 Codex 审核两条命令。'
    : '保留逐项目添加，统一接入需另行安装。'
  $('install').textContent = unified ? '重新选择 node.exe' : '选择 node.exe 并预览'
  $('uninstall').hidden = $('batch').hidden = !unified
  const used = roots.some((r) => r.unified)
  $('uninstall').disabled = used
  $('migration').textContent = unified
    ? '旧项目请先用无敏感内容的新会话验证，收到两种事件才可切换。' +
      (used ? '移除前请切回逐项目或撤销统一目录。' : '')
    : ''
  $('empty').hidden = !!p
  if (
    $('list').childElementCount !== roots.length ||
    roots.some((r, i) => $('list').children[i]?.dataset.id !== r.id)
  ) {
    $('list').replaceChildren(
      ...roots.map((r) => {
        const b = document.createElement('button')
        b.dataset.id = r.id
        b.className = 'row jump folder'
        const title = document.createElement('span')
        const path = document.createElement('small')
        path.textContent = r.path
        title.append(compact(r), path)
        const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg')
        const use = document.createElementNS(svg.namespaceURI, 'use')
        svg.setAttribute('viewBox', '0 0 24 24')
        use.setAttribute('href', '#folder')
        svg.append(use)
        b.append(svg, title, document.createElement('span'))
        b.onclick = () => openRoot(r.id)
        return b
      }),
    )
  }
  roots.forEach((r, i) => {
    const b = $('list').children[i],
      s = statuses.get(r.id)
    const status = b.lastElementChild
    const sharing = r.enabled && r.share
    status.className = sharing ? 'access shared' : 'access'
    const scope = document.createElement('small')
    scope.textContent = sharing ? (r.prompt ? '提问与回复' : '仅最终回复') : '不外发'
    status.replaceChildren(summary(r, s), scope)
  })
  if (!p) return
  const s = statuses.get(p.id)
  $('name').textContent = compact(p) + (p.unified ? ' · 统一接入' : '')
  $('switchMode').hidden = !unified
  $('switchMode').textContent = p.unified
    ? '切回逐项目'
    : s.verified
      ? '切到统一接入'
      : '等待统一入口验证'
  $('switchMode').disabled = !p.unified && !s.verified
  $('path').textContent = p.path
  $('enabled').checked = p.enabled
  const host = $('model').value.trim() && service().host
  $('share').checked = p.share
  $('prompt').checked = !!p.prompt
  $('prompt').disabled = !host || !p.enabled || !p.share
  $('promptTarget').textContent =
    host && p.enabled && p.share
      ? '随回复发给 ' + host + ' · 前 4000 字，可能出现在总结中'
      : '需先启用接收并允许发送最终回复。'
  $('share').disabled = (!host || !p.enabled) && !p.share
  $('configure').hidden = !!host
  $('destination').textContent = !host
    ? '请先配置模型服务'
    : !p.enabled
      ? '暂停期间不外发，保留已有的回复授权'
      : '发给 ' + host + ' · 末尾 6000 字，可能含其他目录的隐私'
  $('problem').hidden = !labels[s.install]
  $('issue').textContent = '⚠ ' + (labels[s.install] || '')
  $('repair').hidden = !['stale', 'missing'].includes(s.install)
  $('status').textContent =
    '最近接收　' +
    (s.lastEvent ? s.lastEvent.name + ' · ' + time(s.lastEvent.at) : '本次运行尚未收到事件')
  $('generation').textContent =
    '摘要处理　' + genNames[s.generation] + (s.detail ? ' · ' + s.detail : '')
  $('trust').textContent = '命令审核　' + trustNames[s.trust]
  $('check').disabled = s.install !== 'ok' || busy
  $('commands').textContent = s.commands
    .map((c) => c.name + ' · ' + (labels[c.state] || '已配置') + '\n' + c.command)
    .join('\n\n')
}
function load(value, preserve) {
  const pending = new Map(roots.map((p) => [p.id, p]))
  saved = value
  roots = value.projects.map((p) =>
    preserve && pending.has(p.id)
      ? {
          ...p,
          enabled: pending.get(p.id).enabled,
          share: pending.get(p.id).share,
          prompt: pending.get(p.id).prompt,
        }
      : { ...p },
  )
  selected = value.selected || current()?.id || roots[0]?.id
  statuses.clear()
  for (const s of value.statuses) statuses.set(s.rootId, s)
  if (!preserve) {
    for (const k of ['url', 'model', 'quotaThreshold']) $(k).value = value[k]
    for (const k of ['keys', 'frequency']) select(k, value[k])
    for (const k of ['auto', 'predict', 'llm', 'todoText', 'quota']) $(k).checked = value[k]
    $('persona').value = value.persona
    keyMode = 'keep'
    $('key').value = ''
  }
  renderQuota(value.quotaState)
  list()
  sync()
  logs.refresh()
  memories.refresh()
}
api.onStatus((s) => {
  if (!statuses.has(s.rootId)) return
  Object.assign(statuses.get(s.rootId), s)
  logs.render()
  list()
})
async function run(op, data) {
  if (busy || saved?.invalid) return
  busy = true
  if (saved) {
    sync()
    list()
  }
  main.inert = true
  document.querySelector('nav').inert = true
  try {
    const value = await api[op](data)
    if (value.canceled) return
    if (value.error) {
      hint(value.error, true)
      return
    }
    load(value, !['get', 'apply'].includes(op))
    if (op === 'detach') show('roots')
    if (op === 'attach' || op === 'batch') openRoot(selected)
    if (value.invalid) hint('配置不可读，已离线。请恢复 companion.json。', true)
    else if (value.failed) hint('监听失败，请检查本机权限。', true)
    else
      hint(
        {
          get: '',
          install: '统一命令已写入，请审核后新建会话。',
          uninstall: '已移除统一命令。',
          batch: '已批量添加，默认仅本地。',
          switchMode: '已切换，请核对审核与接收情况。',
          attach: '已添加，请在 Codex 中审核两条命令。',
          repair: '接入已修复，请在 Codex 重新审核。',
          detach: '已撤销该目录。',
          apply: '设置已保存。',
          check: '已核对静态配置，实际接收见最近事件。',
        }[op],
      )
  } catch {
    hint('操作失败，请重试。', true)
  } finally {
    busy = false
    main.inert = !saved
    document.querySelector('nav').inert = !saved
    if (saved) {
      sync()
      list()
    }
  }
}
for (const key of ['install', 'batch', 'switchMode', 'check', 'repair'])
  $(key).onclick = () => run(key, selected)
$('attach').onclick = () => run('attach')
$('uninstall').onclick = () =>
  decide('移除统一接入？', '将移除用户级的两条 CatIdle 命令。逐项目接入不受影响。', '移除', () =>
    run('uninstall'),
  )
$('detach').onclick = () => {
  const project = current()
  decide(
    '撤销此目录接入？',
    project.path + '\n停止接收轮次并撤销外发授权。已有记忆仅保留在本机。',
    '撤销接入',
    () => run('detach', project.id),
  )
}
$('apply').onclick = () => {
  if (sync() || $('apply').disabled) return
  const input = fields()
  const message = movingNotice(service())
  if (message) decide('确认模型服务的接收方', message, '确认并保存', () => run('apply', input))
  else run('apply', input)
}
function edited() {
  const problem = sync()
  hint(problem || (dirty() ? '有未保存的更改' : ''), !!problem)
}
for (const [id, mode] of [
  ['replace', 'replace'],
  ['forget', 'clear'],
])
  $(id).onclick = () => {
    keyMode = keyMode === mode ? 'keep' : mode
    $('key').value = ''
    edited()
    if (keyMode === 'replace') $('key').focus()
  }
document.oninput = (e) => {
  if (e.target.closest('#history,#memory')) return
  if (e.target === $('quota') || e.target === $('quotaThreshold')) renderQuota(quotaState)
  if (['enabled', 'share', 'prompt'].includes(e.target.id)) {
    current()[e.target.id] = e.target.checked
    if (!current().enabled || !current().share) current().prompt = false
    list()
  }
  if (e.target === $('url') || e.target === $('model')) list()
  edited()
}
const navigation = { roots: () => roots, current, compact, show, openRoot }
const memories = mountMemory(api, navigation)
const logs = mountHistory(api, navigation, statuses, hint, decide)
await run('get')
