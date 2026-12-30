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
export function mountHistory(api, roots, statuses, selected, hint) {
  let data,
    seq = 0
  const project = $('projectFilter'),
    filter = $('phaseFilter'),
    records = $('records')
  function render() {
    if (!data) return
    const { enabled, rows, cleared } = data
    $('logging').checked = enabled
    $('clearLog').disabled = !rows.length
    const prev = project.value
    project.replaceChildren(
      new Option('所有项目', ''),
      ...roots().map((r) => new Option(r.path.split(/[\\/]/).filter(Boolean).at(-1), r.id)),
    )
    if (roots().some((r) => r.id === prev)) project.value = prev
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
    $('recent').textContent = !enabled
      ? '已关闭记录'
      : recent
        ? time(recent.at) + ' · ' + source(recent) + ' · ' + summary(recent)
        : cleared
          ? '清空后暂无记录'
          : event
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
      label.append(
        node(
          'small',
          time(r.at) + '　' + source(r) + ' · ' + (r.eventTag ?? r.sessionTag + ' / ' + r.turnTag),
        ),
        node('span', summary(r)),
      )
      if (r.outcome === 'failed') label.lastChild.className = 'warn'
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
    }
  }
  async function refresh() {
    const ticket = ++seq
    const next = await api.history()
    if (ticket === seq) {
      data = next
      render()
    }
  }
  function show(id) {
    document.querySelector('nav [data-panel=service]').click()
    $('service').hidden = true
    $('history').hidden = false
    filter.value = 'all'
    $('sourceFilter').value = ''
    project.value = id
    render()
    refresh()
  }
  $('openLog').onclick = () => show('')
  $('projectLog').onclick = () => show(selected())
  project.onchange = filter.onchange = $('sourceFilter').onchange = render
  $('logging').onchange = async (e) => {
    const value = await api.logging(e.target.checked)
    if (value.error) hint(value.error, true)
    await refresh()
  }
  $('clearLog').onclick = () => api.clearHistory().then(refresh)
  api.onHistory(refresh)
  return { refresh, render }
}
