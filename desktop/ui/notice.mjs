export function mountNotice(show) {
  const box = document.querySelector('#notice')
  const get = (s) => box.querySelector(s)
  const actions = get('footer')
  let page
  function act(action) {
    if (page) window.desktop.send('notice', { action, rev: page.rev, id: page.id })
  }
  box.onpointerenter = () => act('enter')
  box.onpointerleave = () => act('leave')
  box.onclick = (e) => {
    const action = e.target.closest('button')?.dataset.action
    if (action && e.detail < 2) act(action)
  }
  window.addEventListener('keydown', (e) => {
    if (!page || !document.hasFocus() || e.ctrlKey || e.altKey || e.shiftKey || e.metaKey) return
    let action = {
      ArrowRight: 'next',
      ArrowLeft: 'back',
      Escape: page.stage === 'saved' ? 'cancel' : 'close',
    }[e.key]
    if (page.expanded && e.key === 'Escape') action = 'source'
    if (!page.expanded && e.key === 'Tab' && page.kind === 'choice' && !page.stage) action = 'adopt'
    if (!action) return
    e.preventDefault()
    if (!e.repeat) act(action)
  })
  function add(action, label, primary = false) {
    const b = document.createElement('button')
    b.dataset.action = action
    b.textContent = label
    if (primary) b.className = 'primary'
    actions.append(b)
  }
  window.desktop.on('notice', (next) => {
    page = next
    box.hidden = !page
    if (!page) return
    requestAnimationFrame(() => {
      if (page === next) act('shown')
    })
    show(page.playCue ? page.cue : null)
    if (box.matches(':hover')) act('enter')

    const { kind, text, target, fullTarget, stage, demo, multi, copied, hasChoice, expanded } = page
    const choice = kind === 'choice'
    const casual = ['idle', 'greeting', 'interaction'].includes(page.origin)
    const advance = page.more && !choice && !expanded && page.origin !== 'reminder'
    box.classList.toggle('casual', casual)
    box.classList.toggle('more', advance)
    get('header').hidden = !demo && !multi && !choice
    get('b').hidden = !demo
    get('b').textContent = '演示'
    const source = get('header button')
    source.hidden = !choice && !multi
    source.textContent = expanded ? '‹ 返回' : target
    source.title = '查看来源'
    source.setAttribute('aria-expanded', !!expanded)
    get('.target').textContent = expanded ? fullTarget : ''
    const message = get('.message')
    // 口述可点正文翻页，只有闲聊类气泡允许点末句收起，提醒与建议保留显式操作
    const line = advance || casual ? document.createElement('button') : message
    if (line !== message) {
      line.dataset.action = advance ? 'next' : 'close'
      line.setAttribute('aria-description', advance ? '下一句' : '收起气泡')
      message.replaceChildren(line)
    }
    line.textContent = text
    // 短句优先在标点后折行，不改动原文
    if (!choice && Array.from(text).length <= 22) {
      const index = text.search(/[，？！；]/u) + 1
      if (index > 0 && Array.from(text.slice(index)).length <= 13) {
        const clause = document.createElement('span')
        clause.textContent = text.slice(index)
        const start = document.createElement('span')
        start.textContent = text.slice(0, index)
        line.replaceChildren(start, clause)
      }
    }
    message.hidden = !!expanded
    message.scrollTop = 0
    message.classList.remove('dense')
    if (message.offsetHeight > 61) message.classList.add('dense')
    get('.state').textContent = [
      { saved: '已暂存，未发送', expired: '新一轮已开始，建议已失效' }[stage],
      copied,
    ]
      .filter(Boolean)
      .join(' · ')
    actions.replaceChildren()
    if (expanded) {
      position()
      return
    }
    if (page.origin === 'reminder') {
      if (page.canBack) add('back', '‹')
      if (page.more) add('next', '▼')
      add('list', '清单')
      if (page.single) add('complete', '完成')
      add('close', '知道了', true)
      position()
      return
    }
    if (!choice) {
      if (page.canBack) add('back', '‹ 返回')
      if (page.canSkip) add('last', '末段')
      if (page.more && hasChoice) {
        add('jump', '✦')
        actions.lastChild.title = '直接看建议'
        actions.lastChild.setAttribute('aria-label', '直接看建议')
      }
      if (!page.more && hasChoice) add('next', '看建议 ›')
    }
    if (choice && !stage) add('back', '‹ 返回')
    if (stage === 'saved') add('cancel', '取消')
    if (choice && stage !== 'expired') add('copy', '复制', stage === 'saved')
    if (choice && !stage) add('adopt', '采纳', true)
    position()
  })
  let above = 0,
    below = 0
  function position() {
    if (!page) return
    const space = below || above + 86
    box.classList.toggle('snug', space < 160)
    const gap = Math.min(10, Math.max(0, space - box.offsetHeight - 4))
    const top = below ? innerHeight - below + gap : space - box.offsetHeight - gap
    box.style.top = Math.max(4, Math.min(top, innerHeight - box.offsetHeight - 4)) + 'px'
  }
  function applyLayout(top, bottom) {
    above = top
    below = bottom
    box.style.maxHeight = (below || above + 86) - 8 + 'px'
    box.classList.toggle('below', !!below)
    position()
  }
  new ResizeObserver(position).observe(box)
  window.addEventListener('resize', position)
  window.desktop.on('conflicts', (keys) => {
    get('small').hidden = !keys.length
    get('small').textContent = keys.length ? '快捷键冲突，请点击操作' : ''
  })
  const badges = document.getElementById('markers')
  window.desktop.on('markers', (items) => {
    badges.replaceChildren()
    for (const { kind, id } of items) {
      const button = document.createElement(kind === 'reminder' ? 'button' : 'span')
      button.textContent = kind === 'reminder' ? '便签到期' : '周额度'
      if (kind === 'reminder') button.onclick = () => window.desktop.send('marker', id)
      badges.append(button)
    }
  })
  return {
    position: applyLayout,
    visible: () => !!page,
    hit: (x, y) => {
      const target = document.elementFromPoint(x, y)
      return (
        (!!page && box.contains(target)) ||
        (target?.parentElement === badges && target.tagName === 'BUTTON')
      )
    },
  }
}
