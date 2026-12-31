const $ = (id) => document.getElementById(id)
const time = (at) =>
  new Date(at).toLocaleString('zh-CN', {
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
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
function element(tag, text) {
  const node = document.createElement(tag)
  node.textContent = text
  return node
}

export function mountMemory(api, { roots, current, compact, show, openRoot }) {
  let data,
    layer,
    scope,
    editing,
    confirm,
    busy = false,
    seq = 0
  const buttons = [...document.querySelectorAll('[data-layer]')]
  const area = $('memories')
  const drafts = new Map()
  const draftKey = () => (scope || '') + ':' + layer
  const detachedName = (id) => '已移除的项目 · ' + id.slice(-8)

  function summary() {
    const count = data.notes.filter((entry) => !entry.rootId).length
    $('memoryInfo').textContent = data.error || count + ' 条'
    $('memoryInfo').classList.toggle('warn', !!data.error)
    // 只在接入页保留已撤销目录的清理入口，避免将旧目录记忆混入通用偏好
    const active = new Set(roots().map((r) => r.id))
    const detached = new Set()
    for (const entry of [...data.summaries, ...data.notes])
      if (entry.rootId && !active.has(entry.rootId)) detached.add(entry.rootId)
    $('retired').hidden = !detached.size
    $('retiredList').replaceChildren()
    for (const id of detached) {
      const button = element('button', detachedName(id))
      button.className = 'row jump compact'
      button.onclick = () => open(id)
      $('retiredList').append(button)
    }
    return count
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
    const generalCount = summary()
    if ($('memory').hidden) return
    const notes = layer === 'notes'
    const attached = roots().some((r) => r.id === scope)
    for (const button of buttons)
      button.setAttribute('aria-pressed', button.dataset.layer === layer)
    const rows = data[layer].filter((v) => v.rootId === scope).reverse()
    $('memoryRule').textContent = !scope
      ? '最多 50 条。问候与搭话最多参考 4 条，通用偏好也可用于已授权项目。'
      : !attached
        ? '原目录已移除，记录仅在本机保留，不会发往模型服务。'
        : notes
          ? '只在这个项目中使用，最多 50 条。可以把希望共享的偏好标为通用。'
          : '保留本项目最近 30 次总结，后续请求只参考最近 3 次可用记录。撤权或换服务后不再引用。'
    $('memoryError').textContent = data.error
    $('reloadMemory').hidden = !data.invalid
    $('addMemory').hidden = !notes || !!scope || data.invalid
    $('addMemory').disabled = rows.length >= 50
    $('forgetLayer').hidden = !rows.length || data.invalid
    area.replaceChildren()
    if (!rows.length) area.append(element('p', '这里还没有记忆。'))
    for (const row of rows) {
      const item = document.createElement('article')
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
        ['promote', '标为通用'],
        ['delete', '忘记'],
      ]) {
        if (op === 'promote' && (!attached || row.kind !== 'preference' || generalCount >= 50))
          continue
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
    $('layers').inert = busy || !!confirm
    $('memoryReturn').disabled = busy
    for (const node of [$('forgetLayer'), $('addMemory'), area])
      node.inert = busy || !!editing || !!confirm || !data || data.invalid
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
        op === 'promote'
          ? '让日常和其他已授权项目也能参考这条偏好？原有正文许可仍然有效。'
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
  async function refresh() {
    const ticket = ++seq
    try {
      const next = await api.memory()
      if (ticket !== seq || busy) return
      data = next
      render()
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
      data = next
      drafts.delete(draftKey())
      reset()
      render()
      status('记忆已更新')
    } catch {
      status('保存失败，请重试。', true)
    } finally {
      busy = false
      lock()
    }
  }
  function choose(kind) {
    if (!leave()) return
    layer = kind
    render()
    const draft = drafts.get(draftKey())
    if (draft) edit(draft.input, draft.value)
  }
  function open(id) {
    if (!show(id ? 'roots' : 'profile', 'memory')) return
    scope = id
    const project = roots().find((p) => p.id === scope)
    $('memory').dataset.rootId = id || ''
    $('memoryName').textContent = project ? '项目记忆' : id ? detachedName(id) : '长期记忆'
    $('memoryReturn').textContent = project ? compact(project) : id ? '全部工作目录' : '人设与记忆'
    $('memoryReturn').onclick = () => (id ? openRoot(id) : show('profile'))
    $('layers').hidden = !id
    choose(id ? 'summaries' : 'notes')
    refresh()
  }
  for (const b of buttons) b.onclick = () => choose(b.dataset.layer)
  $('openMemory').onclick = () => open()
  $('projectMemory').onclick = () => open(current()?.id)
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
  return { leave, refresh }
}
