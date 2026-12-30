const $ = (id) => document.getElementById(id)
const api = window.preferences,
  output = document.querySelector('output')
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
const address = () => {
  try {
    return new URL($('url').value).href
  } catch {
    return $('url').value
  }
}
const changed = () => address() !== saved.url
const fields = () => ({
  llm: $('llm').checked,
  todoText: $('todoText').checked,
  quota: $('quota').checked,
  frequency: $('frequency').value,
  detail: $('detail').value,
  greet: $('greet').checked,
  persona: $('persona').value,
  predict: $('predict').checked,
  keys: $('keys').value,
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
      'detail',
      'greet',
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
  $('guardHint').textContent = switching
    ? enabled
      ? '保存后停止查询和提醒。'
      : '保存后每 5 分钟读取一次，无需接入项目或调用模型。'
    : enabled
      ? '来自 Codex App Server，每 5 分钟刷新一次。'
      : '保存后只读查询，无需接入项目或调用模型。'
  $('guard').hidden = !enabled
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
  $('guard').classList.toggle('low', valid && remaining <= 30)
  $('meter').hidden = !valid
  $('meter').value = valid ? remaining : 0
  $('quotaReason').textContent = reason
  $('quotaTime').textContent =
    at == null ? '暂无成功读数' : '上次刷新　' + date(at) + (valid ? '' : ' · 当时剩余 ' + value)
  $('quotaReset').textContent = '下次重置　' + (reset == null ? '未知' : date(reset))
  $('quotaWarning').textContent =
    warning || (valid && reset == null ? '缺少重置时间，仅本次连接内去重。' : '')
}
api.onQuota(renderQuota)
$('refreshQuota').onclick = () => api.refreshQuota()
function sync() {
  renderQuota(quotaState)
  const configured = saved.url && saved.model && !changed()
  $('frequencyHint').textContent = {
    high: '每 8～15 分钟有 65% 机会',
    medium: '每 20～35 分钟有 50% 机会',
    low: '每 40～70 分钟有 40% 机会',
    off: '不主动闲聊，仍可问候和提醒',
  }[$('frequency').value]
  $('serviceHint').textContent = configured
    ? new URL(saved.url).host + ' · ' + saved.model + '，调用可能产生费用'
    : '尚未配置，将使用本地台词'
  $('dailyConfigure').hidden = !!configured
  $('llm').disabled = !!saved.url && changed()
  $('todoText').disabled = !configured
  $('todoTarget').textContent = configured
    ? '仅到期这批，随提醒发往 ' + new URL(saved.url).host
    : '配置并保存模型服务后可选'
  $('scopeHint').textContent = $('llm').checked
    ? '轮盘、搭话、问候和到期提醒会使用人设、近期互动或相关记忆。' +
      ($('todoText').checked ? '提醒会附本批到期正文。' : '提醒只发时间、重要程度和数量。')
    : '日常互动使用本地台词。Codex 由项目单独授权。'
  const n = Array.from($('persona').value).length
  const invalid = !$('persona').value.trim() || n > 2000
  $('persona').setAttribute('aria-invalid', invalid)
  $('personaLength').classList.toggle('warn', invalid)
  $('personaLength').textContent =
    (!$('persona').value.trim() ? '请填写人设' : n > 2000 ? '超过上限 · ' : '') +
    (n ? ' ' + n + ' / 2000' : '')
  $('shortcuts').hidden = !$('keys').value
  $('changed').hidden = !changed() || !saved.url
  $('apply').disabled = busy || saved.invalid || invalid || !dirty()
  const keep = saved.hasKey && !changed() && keyMode === 'keep'
  $('keyActions').hidden = !saved.hasKey || changed()
  $('key').hidden = keep || keyMode === 'clear'
  $('replace').textContent = keyMode === 'replace' ? '取消替换' : '替换密钥'
  $('forget').textContent = keyMode === 'clear' ? '取消清除' : '清除密钥'
  $('keyState').textContent =
    keyMode === 'clear'
      ? '保存后清除'
      : keep
        ? '已加密保存'
        : $('key').value
          ? '保存后加密'
          : '未设置新密钥'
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
  return s.lastEvent ? time(s.lastEvent.at) : trustNames[s.trust]
}
function list() {
  const p = current()
  memories.summary()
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
  $('root').hidden = !p
  if (
    $('list').childElementCount !== roots.length ||
    roots.some((r, i) => $('list').children[i]?.dataset.id !== r.id)
  ) {
    $('list').replaceChildren(
      ...roots.map((r) => {
        const b = document.createElement('button')
        b.dataset.id = r.id
        b.append(...['strong', 'small', 'small'].map((tag) => document.createElement(tag)))
        b.onclick = () => {
          selected = r.id
          list()
        }
        return b
      }),
    )
  }
  roots.forEach((r, i) => {
    const b = $('list').children[i],
      s = statuses.get(r.id)
    b.setAttribute('aria-pressed', r.id === selected)
    b.children[0].textContent = compact(r)
    b.children[1].textContent = r.share ? '允许外发' : '仅本地'
    b.children[2].textContent = summary(r, s)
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
  const host = saved.url && saved.model && !changed() ? new URL(saved.url).host : ''
  $('share').checked = p.share
  $('prompt').checked = !!p.prompt
  $('prompt').disabled = !host || !p.enabled || !p.share
  $('promptTarget').textContent = host
    ? '随回复发给 ' + host + '，最多前 4000 字符，可能体现在保存的总结中。'
    : '需先启用接收并允许发送最终回复。'
  $('share').disabled = !host
  $('configure').hidden = !!host
  $('configure').textContent = changed() ? '请先保存模型服务 ›' : '配置模型服务 ›'
  $('destination').textContent = host ? '允许发送回复给 ' + host : '允许发送回复'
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
  quotaState = value.quotaState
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
    for (const k of ['url', 'keys', 'model', 'detail', 'frequency']) $(k).value = value[k]
    for (const k of ['auto', 'predict', 'greet', 'llm', 'todoText', 'quota'])
      $(k).checked = value[k]
    $('persona').value = value.persona
    keyMode = 'keep'
    $('key').value = ''
  }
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
  document.querySelector('main').inert = true
  try {
    const value = await api[op](data)
    if (value.canceled) return
    if (value.error) {
      hint(value.error, true)
      return
    }
    load(value, !['get', 'apply'].includes(op))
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
    document.querySelector('main').inert = false
    if (saved) {
      sync()
      list()
    }
  }
}
for (const b of document.querySelectorAll('[data-panel]'))
  b.onclick = () => {
    for (const panel of document.querySelectorAll('main > section'))
      panel.hidden = panel.id !== b.dataset.panel
    for (const tab of document.querySelectorAll('nav button'))
      tab.setAttribute('aria-pressed', tab.dataset.panel === b.dataset.panel)
    document.querySelector('main').scrollTop = 0
  }
for (const b of document.querySelectorAll('[data-sample]'))
  b.onclick = async () => {
    const mode = await api.replay(b.dataset.sample, $('predict').checked, $('detail').value)
    $('replayed').textContent = mode === 'quiet' ? '这句会安静跳过' : '演示将在猫猫身边显示'
    $('replayed').scrollIntoView({ block: 'nearest' })
  }
for (const key of ['install', 'batch', 'uninstall', 'switchMode'])
  $(key).onclick = () => run(key, selected)
$('attach').onclick = () => run('attach')
for (const op of ['repair', 'detach', 'check']) $(op).onclick = () => run(op, selected)
$('apply').onclick = () => run('apply', fields())
function edited() {
  sync()
  list()
  hint(dirty() ? '有未保存的更改' : '')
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
  if (e.target === $('url')) {
    if (changed()) for (const p of roots) p.share = p.prompt = false
    if (changed() && saved.url) $('llm').checked = false
    if (changed()) $('todoText').checked = false
    keyMode = 'keep'
    $('key').value = ''
  }
  if (['enabled', 'share', 'prompt'].includes(e.target.id)) {
    current()[e.target.id] = e.target.checked
    if (!current().enabled || !current().share) current().prompt = false
  }
  edited()
}
import { mountHistory } from './history.mjs'
import { mountMemory } from './memory.mjs'
const memories = mountMemory(api, () => roots, current, compact)
const logs = mountHistory(
  api,
  () => roots,
  statuses,
  () => selected,
  hint,
)
await run('get')
if (saved) {
  const ctx = $('cat').getContext('2d')
  const pixels = ctx.createImageData(16, 16)
  pixels.data.set(saved.icon)
  ctx.putImageData(pixels, 0, 0)
}
