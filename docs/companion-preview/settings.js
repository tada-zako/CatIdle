// 只操作本页的虚构数据，不连接桌面端、文件系统或外部服务
;(() => {
  const view = $('settings')
  const options = view.querySelector('.options')
  const menus = [...view.querySelectorAll('.menus button')]
  const home = (name) => name + 'Home'
  function show(name, page = home(name)) {
    for (const menu of menus) {
      const id = menu.getAttribute('aria-controls')
      const active = name === id
      menu.setAttribute('aria-selected', active)
      menu.tabIndex = active ? 0 : -1
      $(id).hidden = !active
      if (active) for (const child of $(id).children) child.hidden = child.id !== page
    }
    options.scrollTop = 0
    if (document.activeElement.closest('[hidden]')) $(name + 'Menu').focus({ preventScroll: true })
  }
  for (const menu of menus) menu.onclick = () => show(menu.getAttribute('aria-controls'))
  view.querySelector('.menus').onkeydown = (event) => {
    const i = menus.indexOf(event.target)
    const n = menus.length
    const position = { ArrowRight: i + 1, ArrowLeft: i + n - 1, Home: 0, End: n - 1 }[event.key]
    if (position === undefined) return
    event.preventDefault()
    menus[position % n].focus()
    menus[position % n].click()
  }
  for (const b of view.querySelectorAll('[data-back]')) b.onclick = () => show(b.dataset.back)
  view.addEventListener('keydown', (event) => {
    if (event.key !== 'Escape' || event.isComposing) return
    const back = options.querySelector('[role=tabpanel]:not([hidden]) > div:not([hidden]) .return')
    if (!back) return
    event.preventDefault()
    back.click()
  })
  for (const details of view.querySelectorAll('details')) {
    details.ontoggle = () => {
      if (details.open)
        details.scrollIntoView({ block: 'nearest', behavior: still() ? 'instant' : 'smooth' })
    }
  }
  function decide(title, info, accept, action) {
    const modal = $('decision')
    $('decisionText').textContent = title
    $('decisionInfo').textContent = info
    $('proceed').textContent = accept
    modal.returnValue = ''
    modal.onclose = () => {
      if (modal.returnValue === 'ok') action()
    }
    modal.showModal()
  }
  const el = (tag, text, className) => {
    const node = document.createElement(tag)
    if (text) node.textContent = text
    if (className) node.className = className
    return node
  }
  function button(label, fn, type) {
    const b = el('button', label, type)
    b.onclick = fn
    return b
  }
  function select(group, active) {
    for (const b of group.children) pressed(b, b === active)
  }

  // 同一服务的模型名可单独改，地址变更时在保存前提示重新授权
  let address = $('endpoint').value
  let host = new URL(address).host
  let configured = true
  const endpoint = () => $('endpoint').value.trim()
  function invalid() {
    if (!$('voice').value.trim()) return '请在人设与记忆中填写人设'
    if (!endpoint() && !$('modelId').value.trim()) return ''
    if (!$('modelId').value.trim()) return '请填写模型名称'
    let url
    try {
      url = new URL(endpoint())
    } catch {
      return '请填写完整的服务地址'
    }
    const loopback = ['localhost', '127.0.0.1', '[::1]'].includes(url.hostname)
    if (url.protocol !== 'https:' && !(url.protocol === 'http:' && loopback))
      return '请使用 HTTPS 或本机 HTTP'
    if (url.username || url.password || url.search || url.hash) return '请移除地址中的凭据与参数'
    if (url.pathname === '/') return '请填写完整的接口路径'
    return ''
  }
  function changed() {
    const issue = invalid()
    const moving = endpoint() !== address
    $('apply').disabled = !!issue
    $('state').textContent = issue || '有改动 · 仅本次预览'
    $('serviceNotice').hidden = !moving
    $('serviceNotice').textContent =
      '更换地址并保存后会清除旧密钥，关闭陪伴 LLM 模式、便签正文和所有项目外发。'
    $('replaceKey').disabled = moving
  }
  function keyState(text, exists) {
    $('keyState').textContent = text
    $('clearKey').hidden = !exists
    $('replaceKey').textContent = exists ? '替换' : '添加'
  }
  $('clearKey').onclick = () =>
    decide('清除示例密钥？', '只会移除本页显示的密钥状态。', '清除', () => {
      keyState('未设置 · 可选', false)
      changed()
    })
  $('replaceKey').onclick = () => {
    keyState($('clearKey').hidden ? '已添加示例密钥' : '已替换示例密钥', true)
    changed()
  }
  function apply() {
    if (invalid()) return changed()
    if (address !== endpoint()) {
      address = endpoint()
      configured = !!address
      host = configured ? new URL(address).host : ''
      keyState('未设置 · 可选', false)
      $('llm').checked = $('todoText').checked = false
      for (const p of projects) p.share = p.prompt = false
      $('serviceNotice').hidden = true
      $('replaceKey').disabled = false
      drawProjects()
      if (current) fillProject()
      daily()
    }
    $('state').textContent = '已保存到本次预览'
    $('apply').disabled = true
    previewAutoRead($('autoRead').checked)
  }
  $('apply').onclick = () => {
    if (endpoint() === address) apply()
    else decide('更换模型服务？', $('serviceNotice').textContent, '更换并保存', apply)
  }
  for (const id of ['modelId', 'endpoint', 'voice', 'threshold', 'suggest', 'autoRead', 'unified'])
    $(id).addEventListener('input', changed)

  // 陪伴与项目外发分别授权
  function daily() {
    $('llm').disabled = !configured
    $('goService').hidden = configured
    $('dailyHint').textContent = $('llm').checked
      ? '问候、搭话、轮盘和提醒使用 ' + host
      : '问候、搭话、轮盘和提醒使用本地台词'
    $('todoText').disabled = !$('llm').checked
    if (!$('llm').checked) $('todoText').checked = false
    $('todoHint').textContent = $('llm').checked
      ? '只把当次到期的内容发给 ' + host
      : '需先开启陪伴 LLM 模式'
  }
  $('goService').onclick = () => show('service')
  $('llm').onchange = $('todoText').onchange = () => {
    daily()
    changed()
  }
  const rhythms = [
    '不主动闲聊，问候和提醒照常',
    '隔上好一阵才冒个泡，忙时跳过',
    '有空就聊上两句，忙时跳过',
    '常来桌角探探头，忙时跳过',
  ]
  $('pace').textContent = rhythms[1]
  for (const [i, b] of [...$('freq').children].entries())
    b.onclick = () => {
      select($('freq'), b)
      $('pace').textContent = rhythms[i]
      changed()
    }
  $('openKeys').onclick = () => show('daily', 'keysPage')
  function renderKeys(prefix) {
    $('openKeys').querySelector('span').textContent = prefix
    $('keyList').replaceChildren()
    for (const [key, text] of [
      ['← / →', '翻页'],
      ['G', '采纳建议'],
      ['C', '复制'],
      ['X', '取消或关闭'],
    ]) {
      const row = el('div', text, 'row')
      row.append(el('small', prefix === '关闭' ? '—' : prefix + ' + ' + key))
      $('keyList').append(row)
    }
  }
  for (const b of $('keys').children)
    b.onclick = () => {
      select($('keys'), b)
      renderKeys(b.textContent)
      changed()
    }
  daily()
  renderKeys('关闭')

  // 额度只展示百分比和交互，调节阈值不会访问真实账号
  function quota() {
    const range = $('threshold')
    range.disabled = !$('guard').checked
    range.style.setProperty(
      '--progress',
      ((range.value - range.min) / (range.max - range.min)) * 100 + '%',
    )
    $('limit').textContent = range.value + '%'
    range.setAttribute('aria-valuetext', '剩余 ' + range.value + '% 时提醒')
  }
  $('guard').onchange = () => {
    quota()
    changed()
  }
  $('threshold').oninput = quota
  quota()

  const projects = [
    {
      name: 'Moonlight',
      receive: true,
      share: false,
      prompt: false,
      summary: ['月相日历已支持按月翻看。', '把夜间阅读的背景调暗了一点。'],
      long: ['月相和时间统一按本地时区显示。'],
    },
    {
      name: 'Sketchbook',
      receive: true,
      share: true,
      prompt: false,
      summary: ['画册里新增了两张水彩习作。'],
      long: [],
    },
    { name: 'Daydream', receive: false, share: false, prompt: false, summary: [], long: [] },
  ]
  const directory = (p) => 'D:\\Demo\\' + p.name
  let current
  function syncAccess() {
    const active = projects.filter((p) => !p.removed)
    const count = active.filter((p) => p.global).length
    $('unified').disabled = !active.length
    $('unified').checked = count > 0 && count === active.length
    $('unified').indeterminate = count > 0 && count < active.length
    $('unifiedHint').textContent =
      '已统一接入 ' + count + ' / ' + active.length + ' 个目录，不改变外发授权'
  }
  function drawProjects() {
    syncAccess()
    $('roots').replaceChildren()
    for (const p of projects.filter((p) => !p.removed)) {
      const jump = button('', () => openProject(p), 'row jump folder')
      const title = el('span', p.name)
      title.append(el('small', directory(p)))
      const sharing = p.receive && p.share
      const status = el('span', p.receive ? '接收中' : '已暂停', sharing ? 'access shared' : 'access')
      status.append(el('small', !sharing ? '不外发' : p.prompt ? '提问与回复' : '仅最终回复'))
      jump.append(icon('folder'), title, status)
      $('roots').append(jump)
    }
    $('emptyRoots').hidden = !!$('roots').childElementCount
  }
  function openProject(p) {
    current = p
    $('diagnostics').open = false
    fillProject()
    show('codex', 'projectPage')
  }
  function fillProject() {
    const p = current
    $('rootName').textContent = p.name
    $('rootPath').textContent = directory(p)
    $('receive').checked = p.receive
    $('share').checked = p.share
    $('share').disabled = !p.receive || !configured
    $('includePrompt').checked = p.prompt
    $('includePrompt').disabled = !p.receive || !p.share
    $('target').textContent = !configured
      ? '请先在模型服务中配置接收方'
      : !p.receive
        ? '暂停期间不外发，保留原有的回复授权'
        : '发给 ' + host + ' · 末尾 6000 字，可能含敏感内容'
    $('promptHint').textContent =
      p.share && p.receive ? '向 ' + host + ' 发送提问的前 4000 字' : '需先允许发送最终回复'
    $('diagnosis').textContent = p.global
      ? '使用统一接入，仅匹配这个工作目录'
      : '当前目录独立接入，接收一轮结束的通知'
    $('changeAccess').textContent = p.global ? '改为独立接入' : '改为统一接入'
  }
  for (const [id, key] of [
    ['receive', 'receive'],
    ['share', 'share'],
    ['includePrompt', 'prompt'],
  ]) {
    $(id).onchange = () => {
      current[key] = $(id).checked
      if (!current.receive || !current.share) current.prompt = false
      fillProject()
      drawProjects()
      changed()
    }
  }
  $('addProject').onclick = () => {
    const p = projects.find((item) => item.removed) || {
      name: 'Starlight' + (projects.length > 3 ? ' ' + (projects.length - 2) : ''),
      summary: [],
      long: [],
    }
    decide(
      '添加示例目录？',
      directory(p) + ' · 开始接收轮次，默认不向模型发送内容。预览不会访问磁盘。',
      '添加',
      () => {
        if (!p.removed) projects.push(p)
        Object.assign(p, {
          receive: true,
          share: false,
          prompt: false,
          removed: false,
          global: $('unified').checked,
        })
        drawProjects()
        openProject(p)
        changed()
      },
    )
  }
  $('detach').onclick = () =>
    decide(
      '撤销 ' + current.name + ' 的接入？',
      '将停止接收轮次并取消外发。已有示例记忆仍可在「人设与记忆」中查看。',
      '撤销接入',
      () => {
        current.removed = true
        current.share = current.prompt = false
        current = null
        drawProjects()
        show('codex')
        changed()
      },
    )
  $('changeAccess').onclick = () => {
    current.global = !current.global
    syncAccess()
    fillProject()
    changed()
  }
  $('unified').onchange = () => {
    for (const p of projects) if (!p.removed) p.global = $('unified').checked
    syncAccess()
    if (current) fillProject()
  }
  drawProjects()

  // 从项目打开记忆时沿用目录，返回时保留原来的授权状态
  const general = {
    name: '通用',
    long: ['忙的时候，尽量用一句话说清结果。', '喜欢把新月当作一个月的小小起点。'],
  }
  const recent = ['摸了摸猫猫的头。', '一起看了会儿窗外的月亮。']
  const memoryNames = { recent: '近期互动', summary: '项目总结', long: '长期记忆' }
  // 用各目录自己的记忆列表暂存草稿，切换目录不串用内容
  const drafts = new WeakMap()
  let layer, scope, entries, editing, memoryOrigin
  function letters() {
    $('letters').textContent = $('voice').value.length + ' / 2000'
  }
  $('voice').oninput = letters
  letters()
  function counts() {
    for (const b of view.querySelectorAll('[data-memory]')) {
      const kind = b.dataset.memory
      const count =
        kind === 'recent'
          ? recent.length
          : projects.reduce((sum, p) => sum + p[kind].length, kind === 'long' ? general.long.length : 0)
      b.lastElementChild.textContent = count + ' 条'
    }
  }
  counts()
  function openMemory(kind, from) {
    layer = kind
    memoryOrigin = from
    $('memoryName').textContent = memoryNames[kind]
    $('leaveMemory').textContent = from ? from.name : '人设与记忆'
    $('scope').hidden = kind === 'recent'
    const scopes = kind === 'long' ? [general, ...projects] : projects
    scope = from || scopes[0]
    $('scope').replaceChildren()
    if (kind !== 'recent')
      for (const p of scopes) {
        const b = button(p.name, () => {
          scope = p
          select($('scope'), b)
          drawMemory()
        })
        pressed(b, p === scope)
        $('scope').append(b)
      }
    show('persona', 'memoryPage')
    drawMemory()
    $('scope')
      .querySelector('[aria-pressed=true]')
      ?.scrollIntoView({ inline: 'nearest', block: 'nearest' })
  }
  for (const b of view.querySelectorAll('[data-memory]')) b.onclick = () => openMemory(b.dataset.memory)
  $('projectMemory').onclick = () => openMemory('summary', current)
  $('leaveMemory').onclick = () => (memoryOrigin ? openProject(memoryOrigin) : show('persona'))

  function drawMemory() {
    counts()
    entries = layer === 'recent' ? recent : scope[layer]
    $('editMemory').hidden = true
    $('clearLong').hidden = layer !== 'long' || !entries.length
    $('memoryAction').textContent = layer === 'long' ? '添加记忆' : '清空'
    $('memoryAction').disabled = layer === 'long' ? entries.length >= 50 : !entries.length
    $('memoryHint').textContent = {
      recent: '本次运行最近 12 条，重启后清空',
      summary: '每个项目最多 30 条，授权后可引用最近 3 条',
      long: '每个范围最多 50 条，项目偏好仅在该项目使用',
    }[layer]
    $('memoryRows').replaceChildren()
    entries.forEach((entry, i) => {
      const line = el('div')
      line.append(el('p', entry))
      if (layer !== 'recent') {
        const actions = el('div', '', 'actions')
        actions.append(button('编辑', () => edit(i)))
        if (layer === 'long' && scope !== general && general.long.length < 50)
          actions.append(
            button('转为通用', () =>
              decide('将偏好转为通用？', '其他项目和日常陪伴也能使用这条记忆。', '转为通用', () => {
                general.long.push(...entries.splice(i, 1))
                openMemory('long')
              }),
            ),
          )
        actions.append(
          button('忘记', () =>
            decide('忘记这条记忆？', '仅移除当前范围中的这一条。', '忘记', () => {
              entries.splice(i, 1)
              drawMemory()
            }),
          ),
        )
        line.append(actions)
      }
      $('memoryRows').append(line)
    })
    if (!entries.length) $('memoryRows').append(el('div', '这里还没有记忆。'))
    const draft = drafts.get(entries)
    if (draft) edit(draft.index, draft.value)
  }
  function edit(i, draft) {
    editing = i
    $('memoryText').value = draft ?? entries[i] ?? ''
    $('editMemory').hidden = false
    options.scrollTop = 0
    $('saveMemory').disabled = !$('memoryText').value.trim()
    if (draft === undefined) $('memoryText').focus()
  }
  $('memoryAction').onclick = () => (layer === 'long' ? edit(-1) : clearMemory())
  $('clearLong').onclick = clearMemory
  function clearMemory() {
    decide(
      '清空' + memoryNames[layer] + '？',
      layer === 'recent'
        ? '不会影响项目总结、长期记忆和便签。'
        : '仅清空「' + scope.name + '」的' + memoryNames[layer] + '，其他范围不受影响。',
      '清空',
      () => {
        entries.length = 0
        drawMemory()
      },
    )
  }
  $('memoryText').oninput = () => {
    drafts.set(entries, { index: editing, value: $('memoryText').value })
    $('saveMemory').disabled = !$('memoryText').value.trim()
  }
  $('cancelMemory').onclick = () => {
    drafts.delete(entries)
    $('editMemory').hidden = true
  }
  $('saveMemory').onclick = () => {
    const value = $('memoryText').value.trim()
    if (!value) return
    drafts.delete(entries)
    if (editing < 0) entries.unshift(value)
    else entries[editing] = value
    drawMemory()
    options.scrollTop = 0
  }

  // 历史记录只有来源和状态等示例元数据，不包含正文
  const events = [
    ['22:16', 'Codex', 'Sketchbook', '已发起', '完成 · 1.2 秒'],
    ['21:30', '轮盘互动', '', '已发起', '完成 · 0.8 秒'],
    ['20:48', 'Codex', 'Moonlight', '未调用', '仅本机接收'],
    ['20:15', '便签到期', '', '已发起', '完成 · 0.9 秒'],
    ['17:06', '主动搭话', '', '异常', '超时 · 已用本地台词'],
    ['09:30', '每日问候', '', '已发起', '完成 · 1.1 秒'],
  ]
  function displayLog(container, records) {
    container.replaceChildren()
    for (const [time, source, project, status, result] of records) {
      const box = el('div', '', 'event')
      const head = el('div', '', 'pair')
      head.append(el('span', [source, project].filter(Boolean).join(' · ')), el('span', time))
      box.append(head, el('small', status + ' · ' + result))
      container.append(box)
    }
    if (!records.length)
      container.append(el('small', $('logging').checked ? '没有匹配的请求记录' : '记录已关闭'))
  }
  const filters = [$('byProject'), $('bySource'), $('byStatus')]
  function drawLogs() {
    const matched = events.filter(([, source, project, status]) =>
      [project, source, status].every((value, i) => !filters[i].value || filters[i].value === value),
    )
    displayLog($('logRows'), matched)
    displayLog($('recentLog'), events.slice(0, 1))
    $('openLog').textContent = '查看全部 · ' + events.length
  }
  function filterOptions(target, label, names) {
    target.replaceChildren(new Option(label, ''))
    for (const name of new Set(names)) target.add(new Option(name, name))
    target.onchange = drawLogs
  }
  function logs(from) {
    filterOptions(
      $('byProject'),
      '全部项目',
      projects.map((p) => p.name),
    )
    filterOptions(
      $('bySource'),
      '全部来源',
      events.map((e) => e[1]),
    )
    filterOptions($('byStatus'), '全部状态', ['已发起', '未调用', '异常'])
    if (from) $('byProject').value = from.name
    $('leaveLog').textContent = from ? from.name : '模型服务'
    $('leaveLog').onclick = () => (from ? openProject(from) : show('service'))
    drawLogs()
    show('service', 'logPage')
  }
  $('projectLog').onclick = () => logs(current)
  $('openLog').onclick = () => logs()
  $('logging').onchange = () => {
    if ($('logging').checked || !events.length) return drawLogs()
    $('logging').checked = true
    decide('关闭并清空记录？', '本次预览中的所有示例请求记录会一起清空。', '关闭并清空', () => {
      $('logging').checked = false
      events.length = 0
      drawLogs()
    })
  }
  drawLogs()
})()
