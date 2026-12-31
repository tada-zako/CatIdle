const $ = (id) => document.getElementById(id)
const time = (at) => new Date(at).toLocaleTimeString('zh-CN', { hour12: false })
const names = {
  codex: 'Codex',
  idle: '主动搭话',
  wheel: '轮盘互动',
  greeting: '每日问候',
  reminder: '便签到期',
}
const source = (r) => (r.project ? 'Codex · ' + r.project : names[r.source])
const phase = {
  checking: '检查中',
  not_called: '未调用',
  api_started: 'API 已发起',
  cli_started: 'CLI 已启动',
  http_response: '已收到响应',
}
const reasons = {
  local_only: '仅本地',
  empty: '没有正文',
  greeting: '本地过滤了问候',
  model_quiet: '模型判断无需搭话',
  config: '配置或密钥不可用',
  invalid_reply: '回复格式无效',
  timeout: '超时',
  network: '请求失败',
  cli_error: 'CLI 调用失败',
  http_error: '服务返回错误',
  superseded: '已取消',
}
const result = (r) =>
  r.outcome === 'ready'
    ? r.beats + ' 段 · ' + r.suggestions + ' 条建议'
    : r.status === 429
      ? '服务限流'
      : reasons[r.reason] || '处理中'
const summary = (r) =>
  [
    phase[r.phase],
    r.status,
    result(r),
    r.outcome === 'failed' ? '本地回退' : r.corrected ? '已用原文校正' : '',
    { displayed: '已展示', expired: '已过期' }[r.display],
    r.elapsedMs == null ? '' : r.elapsedMs + ' ms',
  ]
    .filter(Boolean)
    .join(' · ')
const node = (tag, text) => {
  const el = document.createElement(tag)
  el.textContent = text
  return el
}
function describe(row) {
  const title = node('div', source(row))
  title.className = 'pair'
  title.append(node('small', time(row.at)))
  const result = node('small', summary(row))
  if (row.outcome === 'failed') result.className = 'warn'
  return [title, result]
}
export function mountHistory(api, navigation, statuses, hint, decide) {
  const { roots, current, compact, show, openRoot } = navigation
  let data,
    seq = 0
  const project = $('projectFilter'),
    filter = $('phaseFilter'),
    records = $('records')
  function syncProjects() {
    if (
      project.length !== roots().length + 1 ||
      roots().some((r, i) => project.options[i + 1].value !== r.id)
    ) {
      const prev = project.value
      project.replaceChildren(
        new Option('所有项目', ''),
        ...roots().map((r) => new Option(compact(r), r.id)),
      )
      if (roots().some((r) => r.id === prev)) project.value = prev
    }
  }
  function render() {
    if (!data) return
    const { enabled, rows, cleared } = data
    $('logging').checked = enabled
    $('clearLog').disabled = !rows.length
    syncProjects()
    const id = project.value
    const latest = [...statuses.values()]
      .filter((s) => !id || s.rootId === id)
      .map((s) => s.lastEvent)
      .filter(Boolean)
      .sort((a, b) => b.at - a.at)[0]
    const event = latest
      ? time(latest.at) + ' · ' + (latest.name === 'Stop' ? '收到结束事件' : '尚未收到本轮结束事件')
      : '暂无可见事件'
    $('lastEvent').textContent = event
    $('checkRoot').hidden = !!latest && latest.name === 'Stop'
    const recent = rows[0]
    $('openLog').textContent = '查看全部 · ' + rows.length
    if (enabled && recent) {
      $('recent').replaceChildren(...describe(recent))
    } else {
      $('recent').replaceChildren(
        node('small', !enabled ? '已关闭记录' : cleared ? '清空后暂无记录' : event),
      )
    }
    const found = rows.filter(
      (r) =>
        (!id || r.rootId === id) &&
        (!$('sourceFilter').value || $('sourceFilter').value === r.source) &&
        {
          all: true,
          local: r.phase === 'not_called',
          started: ['api_started', 'http_response', 'cli_started'].includes(r.phase),
          error: ['failed', 'cancelled'].includes(r.outcome),
        }[filter.value],
    )
    const focus = document.activeElement.closest('#records details')?.dataset.id
    const open = new Set([...records.querySelectorAll('details[open]')].map((el) => el.dataset.id))
    records.replaceChildren()
    if (!found.length) {
      records.append(
        node(
          'p',
          !enabled
            ? '记录已关闭，接入诊断仍可用。'
            : rows.length
              ? '没有符合筛选条件的记录。'
              : cleared
                ? '清空后暂无记录。'
                : '尚无触发记录。',
        ),
      )
      return
    }
    for (const r of found) {
      const d = document.createElement('details')
      d.dataset.id = r.id
      d.open = open.has(r.id)
      const label = document.createElement('summary')
      label.append(...describe(r))
      const info = [
        r.eventTag ? '事件 ' + r.eventTag : '会话 ' + r.sessionTag + '　轮次 ' + r.turnTag,
        '记忆 ' +
          (r.memories ?? 0) +
          ' 条' +
          (r.question ? ' · 含本轮提问' : '') +
          (r.todoText ? ' · 含到期正文' : ''),
        r.provider.toUpperCase() + ' · ' + (r.host || '—') + ' · ' + (r.model || '—'),
        '输入 Token ' + (r.inputTokens ?? '未提供') + '　输出 ' + (r.outputTokens ?? '未提供'),
      ]
      d.append(label, node('p', info.join('\n')))
      records.append(d)
      if (focus === r.id) label.focus({ preventScroll: true })
    }
  }
  async function refresh() {
    const ticket = ++seq
    try {
      const next = await api.history()
      if (ticket === seq) {
        data = next
        render()
      }
    } catch {
      if (ticket === seq) hint('无法读取请求记录。', true)
    }
  }
  function open(origin) {
    if (!show('service', 'history')) return
    // 来路与筛选条件分开保存，切换筛选后仍可回到原目录
    $('historyReturn').textContent = origin ? compact(origin) : '模型服务'
    $('historyReturn').onclick = () => (origin ? openRoot(origin.id) : show('service'))
    filter.value = 'all'
    $('sourceFilter').value = ''
    syncProjects()
    project.value = origin?.id || ''
    render()
    refresh()
  }
  $('openLog').onclick = () => open()
  $('projectLog').onclick = () => open(current())
  $('checkRoot').onclick = () => openRoot(project.value)
  project.onchange = filter.onchange = $('sourceFilter').onchange = render
  async function update(op, enabled) {
    $('logging').disabled = true
    try {
      const value = await api[op](enabled)
      if (value.error) hint(value.error, true)
    } catch {
      hint('请求记录修改失败，请重试。', true)
    } finally {
      await refresh()
      $('logging').disabled = false
    }
  }
  $('logging').onchange = () => {
    const enabled = $('logging').checked
    if (enabled || !data?.rows.length) return update('logging', enabled)
    $('logging').checked = true
    decide(
      '关闭并清空记录？',
      '本次运行的全部请求记录会一起清空，包括其他项目。',
      '关闭并清空',
      () => update('logging', false),
    )
  }
  $('clearLog').onclick = () =>
    decide(
      '清空全部请求记录？',
      '这会清空所有来源和项目的请求记录，记忆和便签不受影响。',
      '清空',
      () => update('clearHistory'),
    )
  api.onHistory(refresh)
  return { refresh, render }
}
