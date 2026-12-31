const $ = (id) => document.getElementById(id)
const time = (at, seconds = false) =>
  new Date(at).toLocaleString('zh-CN', {
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: seconds ? '2-digit' : undefined,
    hour12: false,
  })
const names = {
  codex: 'Codex',
  manual: '手写',
  wheel: '轮盘',
  idle: '搭话',
  greeting: '问候',
  reminder: '便签提醒',
}
const layers = { recent: '短期记忆', summaries: '项目记忆', notes: '长期记忆' }
function element(tag, text) {
  const node = document.createElement(tag)
  node.textContent = text
  return node
}

export function mountMemory(api, { roots, current, compact, show, openRoot }) {
  let data,
    layer,
    scope,
    browse,
    editing,
    confirm,
    busy = false,
    seq = 0
  const area = $('memories')
  const picker = $('memoryScope')
  const drafts = new Map()
  const draftKey = () => (scope || '') + ':' + layer
  const detachedName = (id) => '已移除的项目 · ' + id.slice(-8)

  function summary() {
    $('recentInfo').textContent = data.recent.length + ' 条'
    $('summariesInfo').textContent = data.summaries.length + ' 份'
    $('memoryInfo').textContent = data.error || data.notes.length + ' 条'
    $('memoryInfo').classList.toggle('warn', !!data.error)
    // 已移除目录只能由仍在本机的项目总结进入，不能从其他记录推断目录
    const projects = new Map(
      roots().map((p) => [p.id, { name: compact(p), path: p.path, count: 0 }]),
    )
    for (const { rootId } of data.summaries) {
      if (!projects.has(rootId)) projects.set(rootId, { name: detachedName(rootId), count: 0 })
      projects.get(rootId).count++
    }
    $('retiredList').replaceChildren()
    for (const [id, project] of projects) {
      if (project.path) continue
      const button = element('button', project.name)
      button.className = 'row jump compact'
      button.onclick = () => open('summaries', id)
      $('retiredList').append(button)
    }
    $('retired').hidden = !$('retiredList').childElementCount
    return projects
  }
  function directories(projects) {
    // 清空已移除项目后留在当前范围，防止下一次操作误落到别的目录
    if (scope && !projects.has(scope)) projects.set(scope, { name: detachedName(scope), count: 0 })
    const choices = []
    const names = new Set()
    const duplicates = new Set()
    for (const { name } of projects.values()) {
      if (names.has(name)) duplicates.add(name)
      names.add(name)
    }
    for (const [id, project] of projects) {
      const name = duplicates.has(project.name) && project.path ? project.path : project.name
      const option = new Option(name + ' · ' + project.count + ' 份', id)
      option.title = project.path || project.name
      choices.push(option)
      if (!scope && project.count) scope = id
    }
    scope ??= choices[0]?.value
    picker.replaceChildren(...choices)
    picker.hidden = !choices.length
    picker.value = scope || ''
    picker.title = projects.get(scope)?.path || ''
  }
  function rule(project) {
    if (layer === 'recent') return '只保留最近 12 次互动的时间与动作，不含便签正文。退出后清空。'
    if (layer === 'notes')
      return '最多 50 条。问候与搭话最多参考 4 条，通用偏好也可用于已授权项目。'
    if (!scope) return '在「Codex 接入」中添加工作目录后，可在这里查看项目总结。'
    if (!project?.path) return '原目录已移除，项目总结仅在本机保留，不会发往模型服务。'
    return '保留本项目最近 30 次总结，后续请求只参考最近 3 次可用记录。撤权或换服务后不再引用。'
  }
  function status(text, error = false) {
    $('memoryStatus').textContent = text
    $('memoryStatus').classList.toggle('warn', error)
  }
  function reset() {
    editing = confirm = null
    $('memoryEdit').hidden = $('verifyMemory').hidden = true
    $('memoryText').value = ''
    status('')
  }
  function leave() {
    if (busy) return false
    if (editing) drafts.set(draftKey(), { input: editing, value: $('memoryText').value })
    reset()
    return true
  }
  function render() {
    if (!data) return
    const projects = summary()
    if ($('memory').hidden) return
    if (browse) directories(projects)
    $('memory').dataset.rootId = scope || ''
    const notes = layer === 'notes'
    const recent = layer === 'recent'
    const rows =
      layer === 'summaries'
        ? data.summaries.filter((v) => v.rootId === scope).reverse()
        : data[layer].slice().reverse()
    $('memoryRule').textContent = rule(projects.get(scope))
    $('memoryError').textContent = recent ? '' : data.error
    $('reloadMemory').hidden = recent || !data.invalid
    $('addMemory').hidden = !notes || data.invalid
    $('addMemory').disabled = rows.length >= 50
    $('forgetLayer').hidden = !rows.length || (!recent && data.invalid)
    area.replaceChildren()
    if (!rows.length) area.append(element('p', '这里还没有记忆。'))
    for (const row of rows) {
      const item = document.createElement('article')
      if (recent) {
        item.className = 'pair'
        item.append(
          element('span', row.event + (row.count > 1 ? ' · 第 ' + row.count + ' 次' : '')),
          element('small', time(row.at, true)),
        )
        area.append(item)
        continue
      }
      const tags = [
        time(row.at),
        names[row.source],
        row.kind === 'preference' ? '偏好' : row.kind === 'milestone' ? '重要节点' : '总结',
        row.edited ? '已手改' : '',
        row.usedPrompt ? '参考过提问' : '',
        row.usedTodoText ? '参考过便签正文' : '',
        row.active ? '' : '仅本地留存',
      ]
      const actions = document.createElement('div')
      actions.className = 'actions'
      item.append(
        element('small', tags.filter(Boolean).join(' · ')),
        element('p', row.summary ?? row.text),
        actions,
      )
      for (const [op, name] of [
        ['edit', '修正'],
        ['delete', '忘记'],
      ]) {
        const button = element('button', name)
        button.dataset.memory = op
        if (op === 'delete') button.className = 'danger'
        button.onclick = () => begin(op, row)
        actions.append(button)
      }
      area.append(item)
    }
    lock()
  }
  function lock() {
    const stale = !!data && !!(editing || confirm) && (editing || confirm).version !== data.revision
    if (stale) status('记忆已有变化，输入仍保留。请取消并重新查看。', true)
    $('saveMemory').disabled = busy || stale || !$('memoryText').value.trim()
    $('confirmMemory').disabled = busy || stale
    picker.disabled = busy || !!confirm
    $('memoryReturn').disabled = busy
    for (const node of [$('forgetLayer'), $('addMemory'), area])
      node.inert = busy || !!editing || !!confirm || !data || (layer !== 'recent' && data.invalid)
  }
  function edit(input, value) {
    editing = input
    $('memoryLabel').textContent =
      input.op === 'add'
        ? '通用偏好 · 一行，最多 120 字'
        : layer === 'summaries'
          ? '修正项目总结 · 最多 325 字'
          : '修正记忆 · 一行，最多 120 字'
    $('memoryEdit').hidden = false
    $('memoryText').value = value
    $('memoryText').focus()
    lock()
  }
  function begin(op, row) {
    if (!data || editing || confirm || busy) return
    const input = { op, layer, rootId: scope, id: row?.id, version: data.revision }
    status('')
    if (op === 'edit' || op === 'add') {
      edit(input, row?.summary ?? row?.text ?? '')
    } else {
      confirm = input
      $('verifyMemory').hidden = false
      $('memoryQuestion').textContent =
        layer === 'recent'
          ? '清空本次运行的短期记忆？如果刚说过「拜拜」，安静时段也会结束。其他记忆和便签将保留。'
          : op === 'delete'
            ? '忘记这条记忆？此操作无法撤销。'
            : '清空当前范围内的' +
              (layer === 'notes' ? '长期记忆' : '项目总结') +
              '？其他记忆、便签和请求记录将保留。'
      $('cancelMemory').focus()
      lock()
    }
    $(editing ? 'memoryEdit' : 'verifyMemory').scrollIntoView({ block: 'nearest' })
  }
  function receive(next) {
    // 在渲染入口排除旧的项目长期记录，通用长期记忆与目录总结始终分开
    data = { ...next, notes: next.notes.filter((entry) => !entry.rootId) }
    render()
  }
  async function refresh() {
    const ticket = ++seq
    try {
      const next = await api.memory()
      if (ticket !== seq || busy) return
      receive(next)
    } catch {
      if (ticket === seq) {
        $('memoryInfo').textContent = '无法读取'
        status('无法读取记忆，请重新打开。', true)
      }
    }
  }
  async function save(input) {
    if (!input || busy) return
    ++seq
    busy = true
    lock()
    try {
      const next = await api.manageMemory(input)
      if (next.problem) {
        status(next.problem, true)
        return
      }
      drafts.delete(draftKey())
      reset()
      receive(next)
      status('记忆已更新')
    } catch {
      status('保存失败，请重试。', true)
    } finally {
      busy = false
      lock()
    }
  }
  function choose(id) {
    if (!leave()) return
    scope = id
    render()
    const draft = drafts.get(draftKey())
    if (draft) edit(draft.input, draft.value)
  }
  function open(kind, id) {
    if (!show(id ? 'roots' : 'profile', 'memory')) return
    layer = kind
    browse = kind === 'summaries' && !id
    const project = roots().find((p) => p.id === id)
    $('memory').dataset.layer = kind
    $('memoryName').textContent = id && !project ? detachedName(id) : layers[kind]
    $('memoryReturn').textContent = project ? compact(project) : id ? '全部工作目录' : '人设与记忆'
    $('memoryReturn').onclick = () => (id ? openRoot(id) : show('profile'))
    picker.hidden = true
    picker.replaceChildren()
    choose(id)
    refresh()
  }
  for (const button of document.querySelectorAll('#profile [data-layer]'))
    button.onclick = () => open(button.dataset.layer)
  $('projectMemory').onclick = () => {
    if (current()) open('summaries', current().id)
  }
  picker.onchange = () => {
    if (browse && picker.value) choose(picker.value)
  }
  $('forgetLayer').onclick = () => begin('clear')
  $('addMemory').onclick = () => begin('add')
  $('memoryText').oninput = lock
  $('saveMemory').onclick = () => save({ ...editing, text: $('memoryText').value })
  $('confirmMemory').onclick = () => save(confirm)
  $('reloadMemory').onclick = () => save({ op: 'reload' })
  $('cancelEdit').onclick = $('cancelMemory').onclick = () => {
    if (!busy) {
      drafts.delete(draftKey())
      reset()
      render()
      refresh()
    }
  }
  api.onMemory(() => {
    if (!busy) refresh()
  })
  api.onRecent((recent) => {
    if (!data) return
    data.recent = recent
    $('recentInfo').textContent = recent.length + ' 条'
    if (layer === 'recent' && !$('memory').hidden && !busy) render()
  })
  return { leave, refresh }
}
