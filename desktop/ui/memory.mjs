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
const rules = {
  recent: '本次运行最近 12 次互动。退出即清空，不保存便签内容。',
  summaries: '每个项目最多保存 30 份总结原文，后续请求只用本项目最近 3 份可用记录。',
  notes: '每个范围最多 50 条。搭话和问候最多用 4 条通用记录。手工修正后不会被自动改写。',
}
function element(tag, text) {
  const node = document.createElement(tag)
  node.textContent = text
  return node
}
export function mountMemory(api, roots, current, compact) {
  let data,
    layer = 'recent',
    scope,
    editing,
    confirm,
    busy = false,
    seq = 0
  const buttons = [...document.querySelectorAll('[data-layer]')]
  const area = $('memories')
  const scopes = $('memoryScope')
  function summary() {
    if (!data) return
    const last = data.summaries.findLast((v) => v.rootId === current()?.id)
    $('lastSummary').textContent = last ? last.summary : '还没有可用的项目总结。'
    $('memoryInfo').textContent =
      data.error ||
      '本次互动 ' +
        data.recent.length +
        ' · 总结 ' +
        data.summaries.length +
        ' · 长期 ' +
        data.notes.length
    $('memoryInfo').classList.toggle('warn', !!data.error)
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
  function render() {
    if (!data) return
    summary()
    if ($('memory').hidden) return
    const recent = layer === 'recent',
      notes = layer === 'notes'
    for (const button of buttons)
      button.setAttribute('aria-pressed', button.dataset.layer === layer)
    const projects = roots().map((p) => new Option(compact(p), p.id))
    const ids = new Set(projects.map((p) => p.value))
    for (const v of [...data.summaries, ...data.notes]) {
      if (!v.rootId || ids.has(v.rootId)) continue
      ids.add(v.rootId)
      projects.push(new Option('已移除的项目 · ' + v.rootId.slice(-8), v.rootId))
    }
    if (notes) projects.unshift(new Option('通用 · 日常陪伴', ''))
    scopes.replaceChildren(...projects)
    scopes.hidden = recent || !projects.length
    if (scope && ids.has(scope)) scopes.value = scope
    scope = recent ? undefined : scopes.value || undefined
    const rows = data[layer].filter((v) => v.rootId === scope).reverse()
    $('memoryRule').textContent = rules[layer]
    $('memoryError').textContent = data.error
    $('reloadMemory').hidden = !data.invalid
    $('addMemory').hidden = !notes || !!scope || data.invalid
    $('forgetLayer').disabled = !rows.length
    $('forgetLayer').textContent = recent ? '清空互动' : notes ? '清空此范围' : '清空此项目'
    area.replaceChildren()
    if (!rows.length)
      area.append(element('p', recent ? '摸摸头，或从轮盘和我打个招呼吧。' : '这里还没有记录。'))
    for (const row of rows) {
      const item = document.createElement('article')
      if (recent) {
        item.className = 'moment'
        item.append(
          element('small', time(row.at)),
          element('p', row.event + (row.count > 1 ? ' · 第 ' + row.count + ' 次' : '')),
        )
      } else {
        const tags = [
          time(row.at),
          names[row.source],
          row.kind === 'preference' ? '偏好' : row.kind === 'milestone' ? '重要节点' : '总结',
          row.edited ? '已手改' : '',
          row.usedPrompt ? '参考过提问' : '',
          row.usedTodoText ? '参考过便签正文' : '',
          row.active ? '' : '仅本地留存',
        ]
        item.append(
          element('small', tags.filter(Boolean).join(' · ')),
          element('p', row.summary ?? row.text),
        )
        for (const [op, name] of [
          ['edit', '修正'],
          ['promote', '标为通用'],
          ['delete', '删除'],
        ]) {
          if (op === 'promote' && (!scope || row.kind !== 'preference')) continue
          const button = element('button', name)
          button.dataset.memory = op
          if (op === 'delete') button.className = 'danger'
          button.onclick = () => begin(op, row)
          item.append(button)
        }
      }
      area.append(item)
    }
    lock()
  }
  function lock() {
    const locked = !!editing || !!confirm || busy
    for (const node of [...buttons, scopes, $('forgetLayer'), $('addMemory'), area])
      node.inert = locked
  }
  function begin(op, row) {
    if (editing || confirm || busy) return
    const input = { op, layer, rootId: scope, id: row?.id, version: data.revision }
    if (op === 'edit' || op === 'add') {
      editing = input
      $('memoryLabel').textContent =
        op === 'add'
          ? '通用偏好 · 日常与已授权项目可用'
          : layer === 'summaries'
            ? '修正项目总结'
            : '修正记忆'
      $('memoryEdit').hidden = false
      $('memoryText').value = row?.summary ?? row?.text ?? ''
      $('memoryText').focus()
    } else {
      confirm = input
      $('verifyMemory').hidden = false
      $('memoryQuestion').textContent =
        op === 'promote'
          ? '让日常和其他已授权项目也能参考这条偏好？原有正文许可仍然有效。'
          : op === 'delete'
            ? '删除这条记忆？此操作无法撤销。'
            : '清空当前范围内的全部记录？其他层、便签和请求记录将保留。'
    }
    status('')
    lock()
    $(editing ? 'memoryEdit' : 'verifyMemory').scrollIntoView({ block: 'nearest' })
  }
  async function refresh() {
    const ticket = ++seq
    const next = await api.memory()
    if (ticket !== seq || busy) return
    if ((editing || confirm) && next.revision !== data.revision) {
      status('记忆已有变化，输入仍保留。请取消并重新查看。', true)
      return
    }
    data = next
    render()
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
  async function open(id) {
    document.querySelector('nav [data-panel=pet]').click()
    $('pet').hidden = true
    $('memory').hidden = false
    $('memoryReturn').textContent = id ? '‹ 项目' : '‹ 陪伴'
    $('memoryReturn').dataset.panel = id ? 'roots' : 'pet'
    if (!editing && !confirm) {
      layer = id ? 'summaries' : 'recent'
      scope = id
      reset()
    }
    await refresh()
  }
  for (const b of buttons)
    b.onclick = () => {
      layer = b.dataset.layer
      scope = undefined
      reset()
      render()
    }
  scopes.onchange = () => {
    scope = scopes.value || undefined
    reset()
    render()
  }
  $('openMemory').onclick = () => open()
  $('projectMemory').onclick = () => open(current()?.id)
  $('forgetLayer').onclick = () => begin('clear')
  $('addMemory').onclick = () => begin('add')
  $('saveMemory').onclick = () => save({ ...editing, text: $('memoryText').value })
  $('confirmMemory').onclick = () => save(confirm)
  $('reloadMemory').onclick = () => save({ op: 'reload' })
  $('cancelEdit').onclick = $('cancelMemory').onclick = () => {
    if (!busy) {
      reset()
      refresh()
    }
  }
  api.onMemory(() => {
    if (!busy) refresh()
  })
  api.onRecent((recent) => {
    if (!data) return
    data.recent = recent
    if (layer === 'recent' && !editing && !confirm && !busy) render()
    else summary()
  })
  return { summary, refresh }
}
